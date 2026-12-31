begin;
create schema action_private;
revoke all on schema action_private from public, anon, authenticated;
create table action_private.orgs(
 id uuid primary key default gen_random_uuid(),
 name text not null check(trim(name)<>''),
 owner_id uuid unique not null references auth.users(id),
 plan text not null default 'free'
);
create table action_private.facilities(
 org uuid references action_private.orgs not null,
 id uuid default gen_random_uuid(), name text not null,
 primary key(org,id), unique(id), unique(org,name)
);
create table action_private.members(
 org uuid references action_private.orgs, person uuid references auth.users,
 profile_name text not null, access_level text not null check(access_level in ('owner','manager','staff')),
 facility uuid, primary key(org,person),
 foreign key(org,facility) references action_private.facilities,
 check((access_level='owner')=(facility is null))
);
create table action_private.invites(
 token uuid primary key default gen_random_uuid(),
 org uuid not null, facility uuid not null,
 email text not null, profile_name text not null,
 access_level text not null check(access_level in ('manager','staff')),
 expires timestamptz not null default now()+interval '72 hours',
 revoked_at timestamptz, accepted_by uuid references auth.users,
 foreign key(org,facility) references action_private.facilities
);
create function action_private.verified_email() returns text language sql stable set search_path='' as $$
 select lower(email) from auth.users where id=auth.uid() and email_confirmed_at is not null
$$;

-- Call only from independent onboarding, never on an invitation callback.
create function public.start_free_workspace(title text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if action_private.verified_email() is null then raise exception 'Verify email first'; end if;
 if length(trim(title)) not between 1 and 90 then raise exception 'Check organization name';end if;
 insert into action_private.orgs(name,owner_id) values(trim(title),auth.uid())
 on conflict(owner_id) do nothing returning id into result;
 if result is null then
  select id into result from action_private.orgs where owner_id=auth.uid();
 else
  insert into action_private.members values(result,auth.uid(),action_private.verified_email(),'owner',null);
 end if;
 return result;
end $$;

create function public.invite_staff(target uuid,site uuid,address text,employee text,job text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not exists(select from action_private.orgs where id=target and owner_id=auth.uid())
 then raise exception 'Owner required'; end if;
 if employee is null or length(trim(employee)) not between 1 and 100 or address !~ '^[^ @]+@[^ @]+$' then raise exception 'Check employee details'; end if;
 perform 1 from action_private.orgs where id=target for update;
 if (select count(*) from action_private.invites where org=target and expires>now()+interval '71 hours')>=30 then raise exception 'Invitation limit reached'; end if;
 update action_private.invites set revoked_at=now() where org=target and email=lower(trim(address)) and accepted_by is null;
 if exists(select from action_private.members m join auth.users u on u.id=m.person where m.org=target and lower(u.email)=lower(trim(address))) then raise exception 'Already a member';end if;
 insert into action_private.invites(org,facility,email,profile_name,access_level)
 values(target,site,lower(trim(address)),employee,job) returning token into result;
 return result;
end $$;

create function public.accept_staff_invite(code uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare invitation action_private.invites;
begin
 update action_private.invites set accepted_by=auth.uid()
 where token=code and accepted_by is null and revoked_at is null
 and expires>clock_timestamp() and email=action_private.verified_email()
 returning * into invitation;
 if not found then raise exception 'Invitation unavailable'; end if;
 insert into action_private.members values(invitation.org,auth.uid(),invitation.profile_name,
 invitation.access_level,invitation.facility);
 return invitation.org;
end $$;

create function public.my_workspaces() returns table(
 org_id uuid,organization text,employee text,job text,site_id uuid,site text)
language sql stable security definer set search_path='' as $$
 select o.id,o.name,m.profile_name,m.access_level,f.id,f.name
 from action_private.members m join action_private.orgs o on o.id=m.org
 left join action_private.facilities f on f.org=m.org and (m.facility is null or f.id=m.facility)
 where m.person=auth.uid()
$$;
revoke all on all tables in schema action_private from public,anon,authenticated;
revoke execute on function public.start_free_workspace(text),public.invite_staff(uuid,uuid,text,text,text),
 public.accept_staff_invite(uuid),public.my_workspaces() from public,anon;
grant execute on function public.start_free_workspace(text),public.invite_staff(uuid,uuid,text,text,text),
 public.accept_staff_invite(uuid),public.my_workspaces() to authenticated;
 
create function public.workspace_admin(target uuid, operation text, value text)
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
 when 'list' then
  return jsonb_build_object('pending',(select coalesce(jsonb_agg(i),'[]') from action_private.invites i
   where org=target and revoked_at is null and accepted_by is null and expires>now()),
   'staff',(select coalesce(jsonb_agg(m),'[]') from action_private.members m where org=target and access_level<>'owner'));
 else raise exception 'Unknown operation';
 end case;
 return 'true';
end $$;
-- Only a matching private link and address reveal a preview. Never grant membership here.
create index invite_email_idx on action_private.invites(email) where accepted_by is null and revoked_at is null;
create function public.begin_workspace_login(address text, link_id uuid default null)
returns table(agency text,facility text,job text)
language sql stable security definer set search_path='' as $$
 select o.name,f.name,i.access_level from action_private.invites i
 join action_private.orgs o on o.id=i.org join action_private.facilities f on f.id=i.facility
 where i.token=link_id and i.email=lower(trim(address)) and i.accepted_by is null
 and i.revoked_at is null and i.expires>now()
$$;
revoke execute on function public.begin_workspace_login(text,uuid) from public;
grant execute on function public.begin_workspace_login(text,uuid) to anon,authenticated;
create function public.pending_workspaces() returns table(code uuid, agency text, facility text, job text)
language sql stable security definer set search_path='' as $$
 select i.token,o.name,f.name,i.access_level from action_private.invites i
 join action_private.orgs o on o.id=i.org join action_private.facilities f on f.id=i.facility
 where i.email=action_private.verified_email() and i.accepted_by is null and i.revoked_at is null and i.expires>now()
 order by i.expires
$$;
revoke all on function public.pending_workspaces(),public.workspace_admin(uuid,text,text) from public,anon;
grant execute on function public.pending_workspaces(),public.workspace_admin(uuid,text,text) to authenticated;

-- Stop instead of assigning existing inventory to the first person who signs up.
lock table inventory.rooms,inventory.items,inventory.batches in access exclusive mode;
do $$ begin
 if exists(select from inventory.rooms) or exists(select from inventory.items) or exists(select from inventory.batches)
 or exists(select from storage.objects where bucket_id='supplies') then raise exception 'Map existing data to verified facility before migration'; end if;
end $$;
alter table inventory.rooms drop constraint rooms_name_key, add column site uuid not null references action_private.facilities(id), add unique(site,name);
alter table inventory.items drop constraint items_name_key, add column site uuid not null references action_private.facilities(id), add unique(site,name);
alter table inventory.batches add column site uuid not null references action_private.facilities(id);
drop function public.inventory(text,jsonb);
drop function public.inventory_request(text,text);
drop trigger invited on auth.users;
drop policy upload on storage.objects;
drop policy viewphoto on storage.objects;
create function inventory.photo_allowed(path text,writing boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from action_private.members m join action_private.facilities f on f.org=m.org
 where m.person=auth.uid() and (m.facility is null or m.facility=f.id)
 and split_part(path,'/',1)=f.id::text and (split_part(path,'/',2)=auth.uid()::text or
 (not writing and (m.access_level in ('owner','manager') or exists(select from inventory.items where photo=path and site=f.id)))))
$$;
create policy workspace_upload on storage.objects for insert to authenticated with check(bucket_id='supplies' and inventory.photo_allowed(name,true));
create policy workspace_read on storage.objects for select to authenticated using(bucket_id='supplies' and inventory.photo_allowed(name,false));
create function public.inventory(scope uuid,op text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare a text:=inventory.who(); l text; r uuid; i uuid; b uuid; line jsonb; n int; q int; k text; oldq int; m boolean; begin
select case when mm.access_level='owner' then 'admin' else mm.access_level end into l
 from action_private.members mm join action_private.facilities ff on ff.org=mm.org
 where mm.person=auth.uid() and ff.id=scope and (mm.facility is null or mm.facility=scope) for share of mm;
if a is null or l is null then raise exception 'Facility access denied';end if;
if p->>'photo' is not null and (split_part(p->>'photo','/',1)<>scope::text or not inventory.photo_allowed(p->>'photo',true)) then raise exception 'Invalid photo';end if;
if op in ('post','review','item') and not exists(select from inventory.rooms where id=(p->>'room')::uuid and site=scope) then raise exception 'Invalid room';end if;
if op='review' and not exists(select from inventory.items where id=(p->>'item')::uuid and site=scope) then raise exception 'Invalid item';end if;
m:=l in ('manager','admin');
if op='read' then return jsonb_build_object('role',l,'email',a,
'rooms',coalesce((select jsonb_agg(t order by name) from inventory.rooms t where site=scope),'[]'),
'items',coalesce((select jsonb_agg(t order by name) from inventory.items t where site=scope),'[]'),
'stock',coalesce((select jsonb_agg(t) from inventory.stock t where room in (select id from inventory.rooms where site=scope)),'[]'),
'events',coalesce((select jsonb_agg(t order by id desc) from (select * from inventory.events where (m or actor=a) and room in (select id from inventory.rooms where site=scope) order by id desc limit case when m then 500 else 10 end)t),'[]'),
'reviews',case when m then coalesce((select jsonb_agg(t) from inventory.reviews t where room in (select id from inventory.rooms where site=scope)),'[]') else '[]' end);
elsif op='room' and l='admin' then insert into inventory.rooms(site,name) values(scope,trim(p->>'name'));
elsif op='item' and l='admin' then
if not exists(select from storage.objects where bucket_id='supplies' and name=p->>'photo' and owner_id=auth.uid()::text) then raise exception 'Upload a product photo first';end if;
insert into inventory.items(site,name,unit,category,aliases,photo) values(scope,trim(p->>'name'),p->>'unit',p->>'category',p->>'aliases',p->>'photo') returning id into i;
insert into inventory.stock(room,item,minimum,target) values((p->>'room')::uuid,i,(p->>'minimum')::int,(p->>'target')::int);
elsif op='review' and m and p->>'status' in ('Approved','Denied','Pending') then
insert into inventory.reviews values((p->>'item')::uuid,(p->>'room')::uuid,p->>'status',a,now()) on conflict(item,room) do update set status=excluded.status,actor=a,updated=now();
elsif op='post' then
b:=(p->>'id')::uuid;r:=(p->>'room')::uuid;k:=p->>'kind';
if k is null or not(k in ('Receive','Pull') or (l='admin' and k in ('Count','Opening'))) or coalesce(jsonb_array_length(p->'lines'),0) not between 1 and 100 then raise exception 'Check transaction';end if;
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
