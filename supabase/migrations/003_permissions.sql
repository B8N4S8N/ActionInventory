begin;
-- Only the organization owner administers permissions. A template is a copyable
-- starting point, never an identity or an authority to edit other users.
create table action_private.profile_templates(
 org uuid references action_private.orgs,
 id uuid default gen_random_uuid(),
 label text not null check(length(trim(label)) between 1 and 80),
 settings jsonb not null, revision integer not null default 1,
 primary key(org,id),unique(org,label)
);
create table action_private.access_log(
 id bigint generated always as identity primary key, org uuid not null,
 actor uuid not null, happened timestamptz not null default now(),
 operation text not null, subject uuid, before_state jsonb, after_state jsonb
);
alter table action_private.members add column settings jsonb;
alter table action_private.invites add column settings jsonb;
revoke all on all tables in schema action_private from public,anon,authenticated;

create function action_private.inventory_keys() returns text[] language sql immutable as $$
 select array['inventory.view','inventory.receive','inventory.pull','inventory.count','inventory.opening',
 'inventory.rooms','inventory.products','inventory.activity','inventory.review']
$$;
create function action_private.previous_access(site uuid,job text) returns jsonb language sql immutable as $$
 select jsonb_build_object('title',job,'sites',jsonb_build_object(site::text,
 case when job='manager' then array['inventory.view','inventory.receive','inventory.pull','inventory.activity','inventory.review']
 else array['inventory.view','inventory.receive','inventory.pull'] end))
$$;
update action_private.members set settings=action_private.previous_access(facility,access_level) where access_level<>'owner';
update action_private.invites set settings=action_private.previous_access(facility,access_level);
create function action_private.validate_settings(target uuid,config jsonb) returns uuid
language plpgsql set search_path='' as $$
declare entry record; first_site uuid;
begin
 if jsonb_typeof(config->'sites') is distinct from 'object' or jsonb_typeof(config->'title') is distinct from 'string'
 or length(trim(config->>'title')) not between 1 and 80 or lower(trim(config->>'title'))='owner'
 or config - 'sites' - 'title' <> '{}'::jsonb then raise exception 'Invalid profile';end if;
 for entry in select * from jsonb_each(config->'sites') loop
  if not exists(select from action_private.facilities where org=target and id::text=entry.key)
   or jsonb_typeof(entry.value)<>'array' or not (entry.value @> '["inventory.view"]'::jsonb)
   or not (entry.value <@ to_jsonb(action_private.inventory_keys())) then raise exception 'Invalid facility or permission';end if;
  first_site:=coalesce(first_site,entry.key::uuid);
 end loop;
 return first_site;
end $$;

create function public.profile_settings(target uuid,operation text,subject uuid default null,
 label text default null,config jsonb default null,version integer default null,address text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare site uuid; result uuid:=subject; prior jsonb; updated jsonb;
begin
 perform 1 from action_private.orgs where id=target and owner_id=auth.uid() for update;
 if not found then raise exception 'Owner required'; end if;
 if operation in ('create','edit','assign','invite') then
  site:=action_private.validate_settings(target,config);
  if label is null or length(trim(label)) not between 1 and 80 then raise exception 'Enter a name'; end if;
 end if;
 case operation
 when 'create' then
  insert into action_private.profile_templates(org,label,settings) values(target,trim(label),config) returning id into result;
 when 'edit','delete' then
  select to_jsonb(t) into prior from action_private.profile_templates t where org=target and id=subject and revision=version;
  if not found then raise exception 'Template changed. Reload before editing.';end if;
  if operation='delete' then
   delete from action_private.profile_templates where org=target and id=subject;
  else
   update action_private.profile_templates t set label=trim(profile_settings.label),settings=config,revision=revision+1 where org=target and id=subject;
  end if;
 when 'assign' then
  select to_jsonb(m) into prior from action_private.members m where org=target and person=subject and access_level<>'owner' for update;
  if not found then raise exception 'Employee required'; end if;
  update action_private.members set settings=config,profile_name=trim(label),facility=coalesce(site,facility),access_level='staff'
   where org=target and person=subject;
 when 'invite' then
  if site is null then raise exception 'Choose at least one facility'; end if;
  result:=public.invite_staff(target,site,address,trim(label),'staff');
  update action_private.invites set settings=config where token=result;
 else raise exception 'Unknown action';
 end case;
 if operation<>'delete' then updated:=jsonb_build_object('name',label,'settings',config);end if;
 insert into action_private.access_log(org,actor,operation,subject,before_state,after_state)
 values(target,auth.uid(),operation,case when operation='invite' then null else result end,prior,updated);
 return result;
end $$;
revoke all on function public.profile_settings(uuid,text,uuid,text,jsonb,integer,text) from public,anon;
grant execute on function public.profile_settings(uuid,text,uuid,text,jsonb,integer,text) to authenticated;
-- Make legacy owner invitations inherit their prior permissions.
create function action_private.default_invite_settings() returns trigger language plpgsql set search_path='' as $$
begin
 new.settings:=action_private.previous_access(new.facility,new.access_level);
 return new;
end $$;
create trigger default_settings before insert on action_private.invites for each row execute function action_private.default_invite_settings();
create or replace function public.accept_staff_invite(code uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare invitation action_private.invites;
begin
 update action_private.invites set accepted_by=auth.uid()
 where token=code and accepted_by is null and revoked_at is null
 and expires>clock_timestamp() and email=action_private.verified_email()
 returning * into invitation;
 if not found then raise exception 'Invitation unavailable'; end if;
 perform action_private.validate_settings(invitation.org,invitation.settings);
 insert into action_private.members(org,person,profile_name,access_level,facility,settings)
 values(invitation.org,auth.uid(),invitation.profile_name,invitation.access_level,invitation.facility,invitation.settings);
 insert into action_private.access_log(org,actor,operation,subject,after_state)
 values(invitation.org,auth.uid(),'accept',auth.uid(),invitation.settings);
 return invitation.org;
end $$;
create or replace function public.my_workspaces() returns table(
 org_id uuid,organization text,employee text,job text,site_id uuid,site text)
language sql stable security definer set search_path='' as $$
 select o.id,o.name,m.profile_name,case when o.owner_id=m.person then 'owner' else m.settings->>'title' end,f.id,f.name
 from action_private.members m join action_private.orgs o on o.id=m.org
 left join action_private.facilities f on f.org=m.org and
 (o.owner_id=m.person or (m.settings->'sites'->f.id::text) ? 'inventory.view')
 where m.person=auth.uid() and (o.owner_id=m.person or f.id is not null)
$$;
create or replace function inventory.photo_allowed(path text,writing boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from action_private.members m join action_private.facilities f on f.org=m.org
 join action_private.orgs o on o.id=f.org
 cross join lateral (select case when m.person=o.owner_id then to_jsonb(action_private.inventory_keys())
 else m.settings->'sites'->f.id::text end as permissions) x
 where m.person=auth.uid() and split_part(path,'/',1)=f.id::text and permissions ? 'inventory.view'
 and (case when writing then split_part(path,'/',2)=auth.uid()::text and
 permissions ?| array['inventory.receive','inventory.pull','inventory.products','inventory.count','inventory.opening']
 else permissions ? 'inventory.activity' or split_part(path,'/',2)=auth.uid()::text or
 exists(select from inventory.items where photo=path and site=f.id) end))
$$;
create or replace function public.workspace_admin(target uuid, operation text, value text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from action_private.orgs where id=target and owner_id=auth.uid())
 then raise exception 'Owner required'; end if;
 case operation
 when 'site' then
  if length(trim(value)) not between 1 and 90 then raise exception 'Check facility name'; end if;
  insert into action_private.facilities(org,name) values(target,trim(value));
 when 'revoke' then
  update action_private.invites set revoked_at=now() where org=target and token=value::uuid and accepted_by is null;
  if not found then raise exception 'Refresh invitations'; end if;
 when 'remove' then
  delete from action_private.members where org=target and person=value::uuid and access_level<>'owner';
  if not found then raise exception 'Employee required';end if;
  insert into action_private.access_log(org,actor,operation,subject) values(target,auth.uid(),'remove',value::uuid);
 when 'list' then
  return jsonb_build_object('keys',action_private.inventory_keys(),
   'templates',(select coalesce(jsonb_agg(t order by t.label),'[]') from action_private.profile_templates t where org=target),
   'history',(select coalesce(jsonb_agg(x),'[]') from (select al.operation,happened,actor,subject from action_private.access_log al where org=target order by id desc limit 50)x),
   'pending',(select coalesce(jsonb_agg(i),'[]') from action_private.invites i
   where org=target and revoked_at is null and accepted_by is null and expires>now()),
   'staff',(select coalesce(jsonb_agg(m),'[]') from action_private.members m where org=target and access_level<>'owner'));
 else raise exception 'Unknown operation';
 end case;
 return 'true';
end $$;
create or replace function public.begin_workspace_login(address text, link_id uuid default null)
returns table(agency text,facility text,job text)
language sql stable security definer set search_path='' as $$
 select o.name,(select string_agg(ff.name,', ' order by ff.name) from action_private.facilities ff where ff.org=i.org and i.settings->'sites' ? ff.id::text),i.settings->>'title'  from action_private.invites i
 join action_private.orgs o on o.id=i.org join action_private.facilities f on f.id=i.facility
 where i.token=link_id and i.email=lower(trim(address)) and i.accepted_by is null
 and i.revoked_at is null and i.expires>now()
$$;
revoke execute on function public.begin_workspace_login(text,uuid) from public;
grant execute on function public.begin_workspace_login(text,uuid) to anon,authenticated;
create or replace function public.pending_workspaces() returns table(code uuid, agency text, facility text, job text)
language sql stable security definer set search_path='' as $$
 select i.token,o.name,(select string_agg(ff.name,', ' order by ff.name) from action_private.facilities ff where ff.org=i.org and i.settings->'sites' ? ff.id::text),i.settings->>'title'  from action_private.invites i
 join action_private.orgs o on o.id=i.org join action_private.facilities f on f.id=i.facility
 where i.email=action_private.verified_email() and i.accepted_by is null and i.revoked_at is null and i.expires>now()
 order by i.expires
$$;
revoke all on function public.pending_workspaces(),public.workspace_admin(uuid,text,text) from public,anon;
grant execute on function public.pending_workspaces(),public.workspace_admin(uuid,text,text) to authenticated;

create or replace function public.inventory(scope uuid,op text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare a text:=inventory.who(); l text; r uuid; i uuid; b uuid; line jsonb; n int; q int; k text; oldq int; m boolean; rights jsonb; begin
select case when o.owner_id=mm.person then 'admin' else mm.settings->>'title' end,
 case when o.owner_id=mm.person then to_jsonb(action_private.inventory_keys()) else mm.settings->'sites'->scope::text end into l,rights
 from action_private.members mm join action_private.facilities ff on ff.org=mm.org
 join action_private.orgs o on o.id=mm.org
 where mm.person=auth.uid() and ff.id=scope for share of mm;
if a is null or not coalesce(rights ? 'inventory.view',false) then raise exception 'Facility access denied';end if;
if p->>'photo' is not null and (split_part(p->>'photo','/',1)<>scope::text or not inventory.photo_allowed(p->>'photo',true)) then raise exception 'Invalid photo';end if;
if op in ('post','review','item') and not exists(select from inventory.rooms where id=(p->>'room')::uuid and site=scope) then raise exception 'Invalid room';end if;
if op='review' and not exists(select from inventory.items where id=(p->>'item')::uuid and site=scope) then raise exception 'Invalid item';end if;
m:=rights ? 'inventory.activity';
if op='read' then return jsonb_build_object('permissions',rights,'role',l,'email',a,
'rooms',coalesce((select jsonb_agg(t order by name) from inventory.rooms t where site=scope),'[]'),
'items',coalesce((select jsonb_agg(t order by name) from inventory.items t where site=scope),'[]'),
'stock',coalesce((select jsonb_agg(t) from inventory.stock t where room in (select id from inventory.rooms where site=scope)),'[]'),
'events',coalesce((select jsonb_agg(t order by id desc) from (select * from inventory.events where (m or actor=a) and room in (select id from inventory.rooms where site=scope) order by id desc limit case when m then 500 else 10 end)t),'[]'),
'reviews',case when rights ? 'inventory.review' then coalesce((select jsonb_agg(t) from inventory.reviews t where room in (select id from inventory.rooms where site=scope)),'[]') else '[]' end);
elsif op='room' and rights ? 'inventory.rooms' then insert into inventory.rooms(site,name) values(scope,trim(p->>'name'));
elsif op='item' and rights ? 'inventory.products' then
if not exists(select from storage.objects where bucket_id='supplies' and name=p->>'photo' and owner_id=auth.uid()::text) then raise exception 'Upload a product photo first';end if;
insert into inventory.items(site,name,unit,category,aliases,photo) values(scope,trim(p->>'name'),p->>'unit',p->>'category',p->>'aliases',p->>'photo') returning id into i;
insert into inventory.stock(room,item,minimum,target) values((p->>'room')::uuid,i,(p->>'minimum')::int,(p->>'target')::int);
elsif op='review' and rights ? 'inventory.review' and p->>'status' in ('Approved','Denied','Pending') then
insert into inventory.reviews values((p->>'item')::uuid,(p->>'room')::uuid,p->>'status',a,now()) on conflict(item,room) do update set status=excluded.status,actor=a,updated=now();
elsif op='post' then
b:=(p->>'id')::uuid;r:=(p->>'room')::uuid;k:=p->>'kind';
if k is null or k not in ('Receive','Pull','Count','Opening') or not (rights ? ('inventory.'||lower(k))) or coalesce(jsonb_array_length(p->'lines'),0) not between 1 and 100 then raise exception 'Check transaction';end if;
insert into inventory.batches values(b,a,p,scope) on conflict do nothing;
if not found then if exists(select from inventory.batches where id=b and site=scope and actor=a and body=p) then return 'true';end if;raise exception 'Duplicate batch';end if;
for line in select value from jsonb_array_elements(p->'lines') order by value->>'item' loop
i:=(line->>'item')::uuid;if not exists(select from inventory.items where id=i and site=scope) then raise exception 'Invalid item';end if; n:=(line->>'qty')::int;
if n is null or n<0 or (n=0 and k<>'Count') then raise exception 'Invalid quantity';end if;
insert into inventory.stock(room,item) values(r,i) on conflict do nothing;
select qty into oldq from inventory.stock where room=r and item=i for update;
if k='Opening' and exists(select from inventory.events where room=r and item=i) then raise exception 'Use Count to reconcile existing stock';end if;
if k='Count' and (nullif(trim(p->>'note'),'') is null or oldq is distinct from (line->>'expected')::int) then raise exception 'Refresh stock and provide a count reason';end if;
q:=case k when 'Count' then n when 'Pull' then oldq-n else oldq+n end;
if q<0 then raise exception 'Not enough stock. Review the balance.';end if;
update inventory.stock set qty=q where room=r and item=i;
delete from inventory.reviews where room=r and item=i;
insert into inventory.events(batch,actor,room,item,kind,delta,balance,note,photo) values(b,a,r,i,k,q-oldq,q,p->>'note',p->>'photo');
end loop;
else raise exception 'Operation unavailable';end if;return 'true';end $$;
revoke all on function public.inventory(uuid,text,jsonb) from public,anon;
grant execute on function public.inventory(uuid,text,jsonb) to authenticated;
commit;
