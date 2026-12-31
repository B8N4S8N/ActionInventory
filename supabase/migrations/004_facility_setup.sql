begin;
alter table action_private.facilities add column profile jsonb not null default '{}';
create function public.facility_setup(target uuid,facility_id uuid,details jsonb,areas text[])
returns uuid language plpgsql security definer set search_path='' as $$
declare site uuid:=facility_id; title text:=trim(details->>'name');
begin
 perform 1 from action_private.orgs where id=target and owner_id=auth.uid() for update;
 if not found then raise exception 'Owner required';end if;
 if title is null or length(title) not between 1 and 90 or jsonb_typeof(details)<>'object'
 or details-array['name','program','service','address','phone','email','hours','shifts','receiving','purchasing','contact']<>'{}'::jsonb
 or exists(select from jsonb_each(details) where jsonb_typeof(value)<>'string' or length(value::text)>1200)
 or cardinality(areas)>100 then raise exception 'Check facility fields';end if;
 if site is null then
  insert into action_private.facilities(org,name,profile) values(target,title,details-'name') returning id into site;
 else
  update action_private.facilities set name=title,profile=details-'name' where org=target and id=site;
  if not found then raise exception 'Facility unavailable';end if;
 end if;
 insert into inventory.rooms(site,name)
 select distinct site,trim(x) from unnest(areas) as area(x) where nullif(trim(x),'') is not null
 on conflict on constraint rooms_site_name_key do nothing;
 insert into action_private.access_log(org,actor,operation,subject) values(target,auth.uid(),'facility',site);
 return site;
end $$;
create function public.facility_details(target uuid,facility_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select f.profile from action_private.facilities f join action_private.orgs o on o.id=f.org
 where o.owner_id=auth.uid() and o.id=target and f.id=facility_id
$$;
revoke all on function public.facility_setup(uuid,uuid,jsonb,text[]), public.facility_details(uuid,uuid) from public,anon;
grant execute on function public.facility_setup(uuid,uuid,jsonb,text[]), public.facility_details(uuid,uuid) to authenticated;
commit;
