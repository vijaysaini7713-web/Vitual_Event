-- =====================================================================
-- Virtual Event Platform – schema, security (RLS), realtime, storage
-- One platform, many events: every row belongs to an event (event_id).
-- Each content table stores the app object in `data` (jsonb) so the
-- admin can evolve fields without migrations. Columns used by security
-- rules are generated from `data`.
-- People enter with their email only if it is on the event's guest list
-- (see supabase/functions/event-login). Platform admins (ve_platform_admins)
-- manage every event; event superadmins manage only their event.
-- =====================================================================

-- ---------- platform ----------
create table if not exists public.ve_platform_events (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ve_platform_admins (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.ve_platform_events enable row level security;
alter table public.ve_platform_admins enable row level security;

create or replace function public.ve_is_platform_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from ve_platform_admins where user_id = auth.uid()) $$;

create policy ve_pe_read on public.ve_platform_events for select using (true);
create policy ve_pe_write on public.ve_platform_events for all to authenticated using (ve_is_platform_admin()) with check (ve_is_platform_admin());
create policy ve_pa_read on public.ve_platform_admins for select to authenticated using (user_id = auth.uid() or ve_is_platform_admin());

insert into public.ve_platform_events (id, data) values ('main', jsonb_build_object('id','main','name','My Virtual Event','status','live','createdAt', now()))
  on conflict (id) do nothing;

-- ---------- profiles (one row per person per event) ----------
create table if not exists public.ve_profiles (
  event_id text not null references public.ve_platform_events on delete cascade,
  id uuid not null references auth.users on delete cascade,
  role text not null default 'attendee' check (role in ('superadmin','moderator','exhibitor','speaker','attendee')),
  status text not null default 'approved' check (status in ('pending','approved','blocked')),
  booth_id text,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, id)
);

-- ---------- helper functions (security definer so policies can use them) ----------
create or replace function public.ve_role(ev text) returns text
language sql stable security definer set search_path = public as
$$ select coalesce((select role from ve_profiles where event_id = ev and id = auth.uid()),
                   case when ve_is_platform_admin() then 'superadmin' end) $$;

create or replace function public.ve_booth(ev text) returns text
language sql stable security definer set search_path = public as
$$ select booth_id from ve_profiles where event_id = ev and id = auth.uid() $$;

create or replace function public.ve_approved(ev text) returns boolean
language sql stable security definer set search_path = public as
$$ select ve_is_platform_admin() or coalesce((select status = 'approved' from ve_profiles where event_id = ev and id = auth.uid()), false) $$;

create or replace function public.ve_is_admin(ev text) returns boolean
language sql stable security definer set search_path = public as
$$ select ve_is_platform_admin() or coalesce((select role = 'superadmin' and status = 'approved' from ve_profiles where event_id = ev and id = auth.uid()), false) $$;

create or replace function public.ve_is_staff(ev text) returns boolean
language sql stable security definer set search_path = public as
$$ select ve_is_platform_admin() or coalesce((select role in ('superadmin','moderator') and status = 'approved' from ve_profiles where event_id = ev and id = auth.uid()), false) $$;

-- ---------- generic content tables ----------
do $$
declare t text;
begin
  foreach t in array array['settings','invites','media','scenes','booths','sessions','leads','chat',
                           'questions','polls','poll_votes','events','attendance','notices','commands']
  loop
    execute format($f$
      create table if not exists public.ve_%1$s (
        event_id text not null references public.ve_platform_events on delete cascade,
        id text not null,
        data jsonb not null default '{}',
        created_by uuid default auth.uid(),
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        primary key (event_id, id)
      );
      alter table public.ve_%1$s enable row level security;
    $f$, t);
  end loop;
end $$;

alter table public.ve_profiles enable row level security;
-- generated columns used by policies / indexes
alter table public.ve_leads      add column if not exists booth_id text generated always as (data->>'boothId') stored;
alter table public.ve_leads      add column if not exists user_id  text generated always as (data->>'userId') stored;
alter table public.ve_chat       add column if not exists room     text generated always as (data->>'room') stored;
alter table public.ve_chat       add column if not exists user_id  text generated always as (data->>'userId') stored;
alter table public.ve_questions  add column if not exists user_id  text generated always as (data->>'userId') stored;
alter table public.ve_poll_votes add column if not exists user_id  text generated always as (data->>'userId') stored;
alter table public.ve_events     add column if not exists user_id  text generated always as (data->>'userId') stored;
alter table public.ve_attendance add column if not exists user_id  text generated always as (data->>'userId') stored;
alter table public.ve_commands   add column if not exists target   text generated always as (data->>'to') stored;
alter table public.ve_commands   add column if not exists ctype    text generated always as (data->>'type') stored;

create index if not exists ve_chat_room_idx on public.ve_chat (event_id, room, created_at);
create index if not exists ve_events_user_idx on public.ve_events (event_id, user_id, created_at);
create index if not exists ve_leads_booth_idx on public.ve_leads (event_id, booth_id);
create index if not exists ve_commands_target_idx on public.ve_commands (event_id, target, created_at);

-- ---------- policies ----------
-- settings: everybody can read (entry page needs name/branding), only that event's admin writes
create policy ve_settings_read on public.ve_settings for select using (true);
create policy ve_settings_write on public.ve_settings for all to authenticated using (ve_is_admin(event_id)) with check (ve_is_admin(event_id));

create policy ve_invites_admin on public.ve_invites for all to authenticated using (ve_is_admin(event_id)) with check (ve_is_admin(event_id));

-- content readable by approved users
create policy ve_media_read on public.ve_media for select to authenticated using (ve_approved(event_id));
create policy ve_media_write on public.ve_media for insert to authenticated with check (ve_is_admin(event_id) or ve_role(event_id) = 'exhibitor');
create policy ve_media_update on public.ve_media for update to authenticated using (ve_is_admin(event_id) or created_by = auth.uid());
create policy ve_media_delete on public.ve_media for delete to authenticated using (ve_is_admin(event_id) or created_by = auth.uid());

create policy ve_scenes_read on public.ve_scenes for select to authenticated using (ve_approved(event_id));
create policy ve_scenes_write on public.ve_scenes for all to authenticated using (ve_is_admin(event_id)) with check (ve_is_admin(event_id));

create policy ve_booths_read on public.ve_booths for select to authenticated using (ve_approved(event_id));
create policy ve_booths_admin on public.ve_booths for all to authenticated using (ve_is_admin(event_id)) with check (ve_is_admin(event_id));
create policy ve_booths_exhibitor on public.ve_booths for update to authenticated
  using (ve_role(event_id) = 'exhibitor' and id = ve_booth(event_id)) with check (ve_role(event_id) = 'exhibitor' and id = ve_booth(event_id));

create policy ve_sessions_read on public.ve_sessions for select to authenticated using (ve_approved(event_id));
create policy ve_sessions_write on public.ve_sessions for all to authenticated using (ve_is_staff(event_id)) with check (ve_is_staff(event_id));

create policy ve_leads_insert on public.ve_leads for insert to authenticated with check (ve_approved(event_id) and user_id = auth.uid()::text);
create policy ve_leads_read on public.ve_leads for select to authenticated
  using (ve_is_staff(event_id) or user_id = auth.uid()::text or (ve_role(event_id) = 'exhibitor' and booth_id = ve_booth(event_id)));

create policy ve_chat_insert on public.ve_chat for insert to authenticated with check (ve_approved(event_id) and user_id = auth.uid()::text);
create policy ve_chat_read on public.ve_chat for select to authenticated using (
  ve_approved(event_id) and (
    room = 'lounge' or room like 'session:%' or ve_is_staff(event_id)
    or room = 'helpdesk:' || auth.uid()::text
    or room like 'booth:%:' || auth.uid()::text
    or (ve_role(event_id) = 'exhibitor' and room like 'booth:' || ve_booth(event_id) || ':%')
  ));

create policy ve_questions_insert on public.ve_questions for insert to authenticated with check (ve_approved(event_id) and user_id = auth.uid()::text);
create policy ve_questions_read on public.ve_questions for select to authenticated using (ve_approved(event_id) and (data->>'status' <> 'hidden' or ve_is_staff(event_id)));
create policy ve_questions_mod on public.ve_questions for update to authenticated using (ve_is_staff(event_id) or ve_role(event_id) = 'speaker');
create policy ve_questions_del on public.ve_questions for delete to authenticated using (ve_is_staff(event_id));

create policy ve_polls_read on public.ve_polls for select to authenticated using (ve_approved(event_id));
create policy ve_polls_write on public.ve_polls for all to authenticated using (ve_is_staff(event_id) or ve_role(event_id) = 'speaker') with check (ve_is_staff(event_id) or ve_role(event_id) = 'speaker');

create policy ve_votes_read on public.ve_poll_votes for select to authenticated using (ve_approved(event_id));
create policy ve_votes_insert on public.ve_poll_votes for insert to authenticated with check (ve_approved(event_id) and user_id = auth.uid()::text);
create policy ve_votes_update on public.ve_poll_votes for update to authenticated using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

create policy ve_events_insert on public.ve_events for insert to authenticated with check (user_id = auth.uid()::text);
create policy ve_events_read on public.ve_events for select to authenticated using (ve_is_staff(event_id) or user_id = auth.uid()::text);

create policy ve_att_insert on public.ve_attendance for insert to authenticated with check (user_id = auth.uid()::text);
create policy ve_att_update on public.ve_attendance for update to authenticated using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);
create policy ve_att_read on public.ve_attendance for select to authenticated using (ve_is_staff(event_id) or user_id = auth.uid()::text);

create policy ve_notices_read on public.ve_notices for select to authenticated using (ve_approved(event_id));
create policy ve_notices_write on public.ve_notices for all to authenticated using (ve_is_staff(event_id)) with check (ve_is_staff(event_id));

-- commands (goto / ping / kick / mic): only staff can issue; speakers may grant mic / lower hands
create policy ve_cmd_insert on public.ve_commands for insert to authenticated with check (
  ve_is_staff(event_id) or (ve_role(event_id) = 'speaker' and ctype in ('mic','lower_hand')));
create policy ve_cmd_read on public.ve_commands for select to authenticated using (target = 'all' or target = auth.uid()::text or ve_is_staff(event_id));

-- profiles: own row + staff; exhibitors/speakers only see themselves
create policy ve_profiles_read on public.ve_profiles for select to authenticated using (id = auth.uid() or ve_is_staff(event_id));
create policy ve_profiles_self_update on public.ve_profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- prevent non-admins from changing role/status/booth on their own row
create or replace function public.ve_guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.event_id is distinct from old.event_id or new.id is distinct from old.id then
    raise exception 'not allowed to move profiles';
  end if;
  if auth.uid() is not null and not ve_is_admin(new.event_id)
     and (new.role is distinct from old.role or new.status is distinct from old.status or new.booth_id is distinct from old.booth_id) then
    if not (ve_is_staff(new.event_id) and new.role is not distinct from old.role and new.booth_id is not distinct from old.booth_id) then
      raise exception 'not allowed to change access fields';
    end if;
  end if;
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists ve_guard_profile on public.ve_profiles;
create trigger ve_guard_profile before update on public.ve_profiles for each row execute function ve_guard_profile();

-- Profiles are created by the `event-login` edge function (service role) when someone on the
-- guest list enters an event for the first time – there is no open self-registration.

-- ---------- RPCs ----------
create or replace function public.ve_set_access(p_event text, p_user uuid, p_role text default null, p_status text default null, p_booth text default null, p_clear_booth boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_role is not null or p_booth is not null or p_clear_booth then
    if not ve_is_admin(p_event) then raise exception 'admin only'; end if;
  elsif not ve_is_staff(p_event) then raise exception 'staff only';
  end if;
  update ve_profiles set
    role = coalesce(p_role, role),
    status = coalesce(p_status, status),
    booth_id = case when p_clear_booth then null else coalesce(p_booth, booth_id) end
  where event_id = p_event and id = p_user;
end $$;

create or replace function public.ve_toggle_vote(p_event text, p_question text)
returns void language plpgsql security definer set search_path = public as $$
declare me text := auth.uid()::text;
begin
  if not ve_approved(p_event) then raise exception 'not allowed'; end if;
  update ve_questions set data = jsonb_set(data, '{upvotes}',
    case when data->'upvotes' ? me
      then (select coalesce(jsonb_agg(v), '[]'::jsonb) from jsonb_array_elements_text(data->'upvotes') v where v <> me)
      else coalesce(data->'upvotes', '[]'::jsonb) || to_jsonb(me) end)
  where event_id = p_event and id = p_question;
end $$;

-- copy venue (settings, scenes, media) and optionally booths / agenda into a new event
create or replace function public.ve_copy_event(p_from text, p_to text, p_booths boolean default false, p_sessions boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not ve_is_platform_admin() then raise exception 'platform admin only'; end if;
  insert into ve_settings (event_id, id, data) select p_to, id, data from ve_settings where event_id = p_from on conflict do nothing;
  insert into ve_scenes   (event_id, id, data) select p_to, id, data from ve_scenes   where event_id = p_from on conflict do nothing;
  insert into ve_media    (event_id, id, data) select p_to, id, data from ve_media    where event_id = p_from on conflict do nothing;
  if p_booths then
    insert into ve_booths (event_id, id, data) select p_to, id, data from ve_booths where event_id = p_from on conflict do nothing;
  end if;
  if p_sessions then
    insert into ve_sessions (event_id, id, data)
      select p_to, id, jsonb_set(data, '{status}', '"scheduled"') from ve_sessions where event_id = p_from on conflict do nothing;
  end if;
end $$;

create or replace function public.ve_delete_event(p_event text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not ve_is_platform_admin() then raise exception 'platform admin only'; end if;
  if p_event = 'main' then raise exception 'the first event cannot be deleted'; end if;
  delete from ve_platform_events where id = p_event; -- every event row is removed by "on delete cascade"
end $$;

-- ---------- realtime ----------
do $$
declare t text;
begin
  foreach t in array array['ve_settings','ve_media','ve_scenes','ve_booths','ve_sessions','ve_leads','ve_chat',
                           've_questions','ve_polls','ve_poll_votes','ve_notices','ve_commands','ve_profiles','ve_attendance']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Private realtime channels, per event:
--   ve-room:<event>                presence + reactions, for approved people of that event
--   ve-captions:<event>:<session>  live captions, written by speakers / staff only
--   ve-platform                    who is online in which event (platform console)
create or replace function public.ve_topic_event() returns text
language sql stable as $$ select split_part(realtime.topic(), ':', 2) $$;

create policy ve_rt_read on realtime.messages for select to authenticated using (
  (realtime.topic() like 've-room:%' or realtime.topic() like 've-captions:%') and public.ve_approved(public.ve_topic_event())
  or (realtime.topic() = 've-platform'));
create policy ve_rt_write on realtime.messages for insert to authenticated with check (
  (realtime.topic() like 've-room:%' and public.ve_approved(public.ve_topic_event()))
  or (realtime.topic() like 've-captions:%' and (public.ve_is_staff(public.ve_topic_event()) or public.ve_role(public.ve_topic_event()) = 'speaker'))
  or (realtime.topic() = 've-platform' and realtime.messages.extension = 'presence'));

-- ---------- storage: files live under <event>/... ----------
insert into storage.buckets (id, name, public) values ('ve-media', 've-media', true) on conflict (id) do nothing;
create policy ve_storage_read on storage.objects for select using (bucket_id = 've-media');
create policy ve_storage_write on storage.objects for insert to authenticated with check (
  bucket_id = 've-media' and (public.ve_is_admin((storage.foldername(name))[1]) or public.ve_role((storage.foldername(name))[1]) = 'exhibitor'));
create policy ve_storage_update on storage.objects for update to authenticated using (bucket_id = 've-media' and public.ve_is_admin((storage.foldername(name))[1]));
create policy ve_storage_delete on storage.objects for delete to authenticated using (bucket_id = 've-media' and public.ve_is_admin((storage.foldername(name))[1]));

-- ---------- default settings row for the first event ----------
insert into public.ve_settings (event_id, id, data) values ('main', 'main', jsonb_build_object(
  'id','main','name','My Virtual Event','tagline','Welcome','brandColor','#be185d',
  'requireApproval', false, 'allowSelfRegister', false, 'leaderboardEnabled', true,
  'privacyNotice','We record your attendance and activity during this event for reports and certificates.',
  'translationLanguages', jsonb_build_array('en','hi'),
  'ai', jsonb_build_object('concierge', true, 'matchmaking', true, 'theme', ''),
  'attention', jsonb_build_object('enabled',true,'idleMinMinutes',4,'idleMaxMinutes',7,'responseSeconds',45,'maxPings',3,'strictLogout',false),
  'certificate', jsonb_build_object('enabled',true,'minPercent',60,'title','Certificate of Participation',
     'body','This is to certify that {name} attended "{session}" at {event} for {minutes} minutes.')
)) on conflict do nothing;
