create schema inventory;
revoke all on schema inventory from public,anon,authenticated;
create table inventory.members(email text primary key, level text check(level in ('admin','manager','staff','pending','denied')),name text, created timestamptz default now());
create table inventory.rooms(id uuid primary key default gen_random_uuid(),name text unique not null check(length(trim(name)) between 1 and 90));
create table inventory.items(id uuid primary key default gen_random_uuid(),name text unique not null check(length(trim(name)) between 1 and 100),unit text not null,category text,aliases text,photo text not null);
create table inventory.stock(room uuid references inventory.rooms,item uuid references inventory.items,qty int default 0 check(qty>=0),minimum int default 0 check(minimum>=0),target int default 0, primary key(room,item));
create table inventory.events(id bigint generated always as identity primary key,batch uuid,actor text,posted timestamptz default now(),room uuid,item uuid,kind text,delta int,balance int,note text,photo text,foreign key(room,item) references inventory.stock);
create table inventory.batches(id uuid primary key,actor text,body jsonb);
create table inventory.reviews(item uuid,room uuid,status text,actor text,updated timestamptz default now(),primary key(item,room),foreign key(room,item) references inventory.stock);
create function inventory.who() returns text language sql stable security definer set search_path='' as $$
select lower(email) from auth.users where id=auth.uid() and email_confirmed_at is not null
$$;
create function inventory.level() returns text language sql stable security definer set search_path='' as $$
select level from inventory.members where email=inventory.who()
$$;
create function inventory.invited() returns trigger language plpgsql security definer set search_path='' as $$
begin
if not exists(select from inventory.members where email=lower(new.email) and level in ('staff','admin','manager')) then raise exception 'Invitation required'; end if;
return new;end $$;
create trigger invited before insert on auth.users for each row execute function inventory.invited();
create function public.inventory_request(address text,person text) returns void language plpgsql security definer set search_path='' as $$
begin
if length(address)>254 or address !~ '^[^ @]+@[^ @]+[.][^ @]+$' or length(trim(person)) not between 1 and 120 then raise exception 'Check your contact details';end if;
if (select count(*) from inventory.members where created>now()-interval '1 minute')>25 then raise exception 'Please try again later';end if;
insert into inventory.members(email,name,level) values(lower(trim(address)),trim(person),'pending') on conflict do nothing;
end $$;
create function public.inventory(op text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare a text:=inventory.who(); l text; r uuid; i uuid; b uuid; line jsonb; n int; q int; k text; oldq int; m boolean; begin
select level into l from inventory.members where email=a for share;
if l is null or l not in ('admin','manager','staff') then raise exception 'Active invitation required';end if;
m:=l in ('manager','admin');
if op='read' then return jsonb_build_object('role',l,'email',a,
'rooms',coalesce((select jsonb_agg(t order by name) from inventory.rooms t),'[]'),
'items',coalesce((select jsonb_agg(t order by name) from inventory.items t),'[]'),
'stock',coalesce((select jsonb_agg(t) from inventory.stock t),'[]'),
'events',coalesce((select jsonb_agg(t order by id desc) from (select * from inventory.events where m or actor=a order by id desc limit case when m then 500 else 10 end)t),'[]'),
'members',case when l='admin' then (select jsonb_agg(t order by created desc) from inventory.members t) else '[]' end,
'reviews',case when m then coalesce((select jsonb_agg(t) from inventory.reviews t),'[]') else '[]' end);
elsif op='member' and l='admin' and p->>'level' in ('manager','staff','denied') and lower(trim(p->>'email'))<>a then
insert into inventory.members(email,level) values(lower(trim(p->>'email')),p->>'level') on conflict(email) do update set level=excluded.level where inventory.members.level<>'admin';
elsif op='room' and l='admin' then insert into inventory.rooms(name) values(trim(p->>'name'));
elsif op='item' and l='admin' then
if not exists(select from storage.objects where bucket_id='supplies' and name=p->>'photo' and owner_id=auth.uid()::text) then raise exception 'Upload a product photo first';end if;
insert into inventory.items(name,unit,category,aliases,photo) values(trim(p->>'name'),p->>'unit',p->>'category',p->>'aliases',p->>'photo') returning id into i;
insert into inventory.stock(room,item,minimum,target) values((p->>'room')::uuid,i,(p->>'minimum')::int,(p->>'target')::int);
elsif op='review' and m and p->>'status' in ('Approved','Denied','Pending') then
insert into inventory.reviews values((p->>'item')::uuid,(p->>'room')::uuid,p->>'status',a,now()) on conflict(item,room) do update set status=excluded.status,actor=a,updated=now();
elsif op='post' then
b:=(p->>'id')::uuid;r:=(p->>'room')::uuid;k:=p->>'kind';
if k is null or not(k in ('Receive','Pull') or (l='admin' and k in ('Count','Opening'))) or coalesce(jsonb_array_length(p->'lines'),0) not between 1 and 100 then raise exception 'Check transaction';end if;
insert into inventory.batches values(b,a,p) on conflict do nothing;
if not found then if exists(select from inventory.batches where id=b and actor=a and body=p) then return 'true';end if;raise exception 'Duplicate batch';end if;
for line in select value from jsonb_array_elements(p->'lines') order by value->>'item' loop
i:=(line->>'item')::uuid;n:=(line->>'qty')::int;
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
revoke all on function public.inventory(text,jsonb) from public,anon;
grant execute on function public.inventory(text,jsonb) to authenticated;
grant execute on function public.inventory_request(text,text) to anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('supplies','supplies',false,6000000,array['image/jpeg','image/png','image/webp']);
grant usage on schema inventory to authenticated;
revoke all on all tables in schema inventory from public,anon,authenticated;
create policy upload on storage.objects for insert to authenticated with check(bucket_id='supplies' and inventory.level() in ('admin','manager','staff') and split_part(name,'/',1)=auth.uid()::text);
create function inventory.picture(path text) returns boolean language sql stable security definer set search_path='' as $$
select inventory.level() in ('admin','manager') or (inventory.level()='staff' and (exists(select from inventory.items where photo=path) or split_part(path,'/',1)=auth.uid()::text)) $$;
create policy viewphoto on storage.objects for select to authenticated using(bucket_id='supplies' and inventory.picture(name));
