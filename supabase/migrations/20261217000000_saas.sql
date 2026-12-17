-- =====================================================================
-- DIY virtual events (SaaS): anyone can register as an organiser, create
-- events, design them and publish them. The platform owner (emails in
-- ve_platform_owner_emails) sees and manages every event.
-- =====================================================================

-- no default event: every event now belongs to an organiser
delete from public.ve_platform_events where id = 'main';

alter table public.ve_platform_events add column if not exists owner_id uuid references auth.users on delete set null;
create index if not exists ve_platform_events_owner on public.ve_platform_events (owner_id);

-- ---------- organiser accounts ----------
create table if not exists public.ve_accounts (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  name text,
  company text,
  phone text,
  plan text not null default 'free',
  created_at timestamptz not null default now()
);
alter table public.ve_accounts enable row level security;

-- platform owner emails (become platform admins when they sign up)
create table if not exists public.ve_platform_owner_emails (email text primary key);
alter table public.ve_platform_owner_emails enable row level security; -- no policies: server only
insert into public.ve_platform_owner_emails values ('vijaysaini7713@gmail.com') on conflict do nothing;

create or replace function public.ve_on_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into ve_accounts (id, email, name, company, phone)
  values (new.id, lower(new.email), new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'company', new.raw_user_meta_data->>'phone')
  on conflict (id) do nothing;
  if exists (select 1 from ve_platform_owner_emails where email = lower(new.email)) then
    insert into ve_platform_admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists ve_on_signup on auth.users;
create trigger ve_on_signup after insert on auth.users for each row execute function ve_on_signup();

-- ---------- helpers: the event owner is its super admin ----------
create or replace function public.ve_is_event_owner(ev text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from ve_platform_events where id = ev and owner_id = auth.uid()) $$;

create or replace function public.ve_role(ev text) returns text
language sql stable security definer set search_path = public as
$$ select coalesce((select role from ve_profiles where event_id = ev and id = auth.uid()),
                   case when ve_is_platform_admin() or ve_is_event_owner(ev) then 'superadmin' end) $$;

create or replace function public.ve_approved(ev text) returns boolean
language sql stable security definer set search_path = public as
$$ select ve_is_platform_admin() or ve_is_event_owner(ev)
       or coalesce((select status = 'approved' from ve_profiles where event_id = ev and id = auth.uid()), false) $$;

create or replace function public.ve_is_admin(ev text) returns boolean
language sql stable security definer set search_path = public as
$$ select ve_is_platform_admin() or ve_is_event_owner(ev)
       or coalesce((select role = 'superadmin' and status = 'approved' from ve_profiles where event_id = ev and id = auth.uid()), false) $$;

create or replace function public.ve_is_staff(ev text) returns boolean
language sql stable security definer set search_path = public as
$$ select ve_is_platform_admin() or ve_is_event_owner(ev)
       or coalesce((select role in ('superadmin','moderator') and status = 'approved' from ve_profiles where event_id = ev and id = auth.uid()), false) $$;

-- ---------- policies ----------
drop policy if exists ve_pe_write on public.ve_platform_events;
create policy ve_pe_admin on public.ve_platform_events for all to authenticated using (ve_is_platform_admin()) with check (ve_is_platform_admin());
create policy ve_pe_owner_update on public.ve_platform_events for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy ve_acc_read on public.ve_accounts for select to authenticated using (id = auth.uid() or ve_is_platform_admin());
create policy ve_acc_update on public.ve_accounts for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- organisers cannot change who owns an event, or suspend/unsuspend themselves
create or replace function public.ve_guard_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not ve_is_platform_admin() then
    if new.owner_id is distinct from old.owner_id or new.id is distinct from old.id then
      raise exception 'not allowed';
    end if;
    if (old.data->>'suspended') is distinct from (new.data->>'suspended') then
      raise exception 'only the platform owner can suspend events';
    end if;
  end if;
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists ve_guard_event on public.ve_platform_events;
create trigger ve_guard_event before update on public.ve_platform_events for each row execute function ve_guard_event();

-- ---------- RPCs ----------
-- create an event: the caller becomes its owner and super admin
create or replace function public.ve_create_event(p_id text, p_data jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare u auth.users%rowtype;
begin
  select * into u from auth.users where id = auth.uid();
  if u.id is null then raise exception 'Please sign in first'; end if;
  if p_id !~ '^[a-z0-9][a-z0-9-]{2,39}$' then raise exception 'The event link may use a-z, 0-9 and dashes (3-40 characters)'; end if;
  if p_id = any (array['admin','account','owner','login','signup','api','e','www','app','event','events','stage','help']) then
    raise exception 'This event link is reserved, please choose another';
  end if;
  if exists (select 1 from ve_platform_events where id = p_id) then raise exception 'This event link is already taken'; end if;
  if not ve_is_platform_admin() and (select count(*) from ve_platform_events where owner_id = u.id) >= 20 then
    raise exception 'You have reached the limit of 20 events';
  end if;
  insert into ve_platform_events (id, data, owner_id)
  values (p_id, coalesce(p_data, '{}') || jsonb_build_object('id', p_id, 'status', 'draft', 'ownerId', u.id, 'createdAt', now()), u.id);
  insert into ve_profiles (event_id, id, role, status, data)
  values (p_id, u.id, 'superadmin', 'approved', jsonb_build_object(
    'name', coalesce(u.raw_user_meta_data->>'name', split_part(u.email, '@', 1)),
    'email', lower(u.email), 'company', u.raw_user_meta_data->>'company', 'createdAt', now()))
  on conflict do nothing;
  return p_id;
end $$;

create or replace function public.ve_delete_event(p_event text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (ve_is_platform_admin() or ve_is_event_owner(p_event)) then raise exception 'not allowed'; end if;
  delete from ve_platform_events where id = p_event;
end $$;

-- copy venue between events: your own events, or an event marked as a template
create or replace function public.ve_copy_event(p_from text, p_to text, p_booths boolean default false, p_sessions boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (ve_is_platform_admin() or (ve_is_event_owner(p_to) and (ve_is_event_owner(p_from)
          or exists (select 1 from ve_platform_events where id = p_from and data->>'template' = 'true')))) then
    raise exception 'not allowed';
  end if;
  insert into ve_settings (event_id, id, data) select p_to, id, data from ve_settings where event_id = p_from
    on conflict (event_id, id) do update set data = excluded.data;
  insert into ve_scenes (event_id, id, data) select p_to, id, data from ve_scenes where event_id = p_from on conflict do nothing;
  insert into ve_media  (event_id, id, data) select p_to, id, data from ve_media  where event_id = p_from on conflict do nothing;
  if p_booths then
    insert into ve_booths (event_id, id, data) select p_to, id, data from ve_booths where event_id = p_from on conflict do nothing;
  end if;
  if p_sessions then
    insert into ve_sessions (event_id, id, data)
      select p_to, id, jsonb_set(data, '{status}', '"scheduled"') from ve_sessions where event_id = p_from on conflict do nothing;
  end if;
end $$;

-- owner console: every event with its organiser and numbers
create or replace function public.ve_platform_stats()
returns table(event_id text, name text, status text, suspended boolean, owner_email text, created_at timestamptz, people int, booths int, sessions int)
language sql stable security definer set search_path = public as $$
  select e.id, e.data->>'name', coalesce(e.data->>'status','draft'), coalesce((e.data->>'suspended')::boolean, false),
         a.email, e.created_at,
         (select count(*)::int from ve_profiles p where p.event_id = e.id),
         (select count(*)::int from ve_booths b where b.event_id = e.id),
         (select count(*)::int from ve_sessions s where s.event_id = e.id)
  from ve_platform_events e left join ve_accounts a on a.id = e.owner_id
  where ve_is_platform_admin()
  order by e.created_at desc;
$$;
