-- Isolated draft. Leave the legacy signup trigger and inventory permissions intact.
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
 primary key(org,id)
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
 select o.id,o.name,m.profile_name,m.access_level,m.facility,f.name
 from action_private.members m join action_private.orgs o on o.id=m.org
 left join action_private.facilities f on f.org=m.org and f.id=m.facility
 where m.person=auth.uid()
$$;
revoke all on all tables in schema action_private from public,anon,authenticated;
revoke execute on function public.start_free_workspace(text),public.invite_staff(uuid,uuid,text,text,text),
 public.accept_staff_invite(uuid),public.my_workspaces() from public,anon;
grant execute on function public.start_free_workspace(text),public.invite_staff(uuid,uuid,text,text,text),
 public.accept_staff_invite(uuid),public.my_workspaces() to authenticated;
commit;
