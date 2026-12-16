-- =====================================================================
-- Virtual Event Platform – schema, security (RLS), realtime, storage
-- Each content table stores the app object in `data` (jsonb) so the
-- admin can evolve fields without migrations. Columns used by security
-- rules are generated from `data`.
-- =====================================================================

-- ---------- profiles ----------
create table if not exists public.ve_profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'attendee' check (role in ('superadmin','moderator','exhibitor','speaker','attendee')),
  status text not null default 'pending' check (status in ('pending','approved','blocked')),
  booth_id text,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- helper functions (security definer so policies can use them) ----------
create or replace function public.ve_role() returns text
language sql stable security definer set search_path = public as
$$ select role from ve_profiles where id = auth.uid() $$;

create or replace function public.ve_booth() returns text
language sql stable security definer set search_path = public as
$$ select booth_id from ve_profiles where id = auth.uid() $$;

create or replace function public.ve_approved() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select status = 'approved' from ve_profiles where id = auth.uid()), false) $$;

create or replace function public.ve_is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role = 'superadmin' and status = 'approved' from ve_profiles where id = auth.uid()), false) $$;

create or replace function public.ve_is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role in ('superadmin','moderator') and status = 'approved' from ve_profiles where id = auth.uid()), false) $$;

-- ---------- generic content tables ----------
do $$
declare t text;
begin
  foreach t in array array['settings','invites','media','scenes','booths','sessions','leads','chat',
                           'questions','polls','poll_votes','events','attendance','notices','commands']
  loop
    execute format($f$
      create table if not exists public.ve_%1$s (
        id text primary key,
        data jsonb not null default '{}',
        created_by uuid default auth.uid(),
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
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

create index if not exists ve_chat_room_idx on public.ve_chat (room, created_at);
create index if not exists ve_events_user_idx on public.ve_events (user_id, created_at);
create index if not exists ve_leads_booth_idx on public.ve_leads (booth_id);
create index if not exists ve_commands_target_idx on public.ve_commands (target, created_at);

-- ---------- policies ----------
-- settings: everybody can read (login page needs name/branding), only admin writes
create policy ve_settings_read on public.ve_settings for select using (true);
create policy ve_settings_write on public.ve_settings for all to authenticated using (ve_is_admin()) with check (ve_is_admin());

create policy ve_invites_admin on public.ve_invites for all to authenticated using (ve_is_admin()) with check (ve_is_admin());

-- content readable by approved users
create policy ve_media_read on public.ve_media for select to authenticated using (ve_approved());
create policy ve_media_write on public.ve_media for insert to authenticated with check (ve_is_admin() or ve_role() = 'exhibitor');
create policy ve_media_update on public.ve_media for update to authenticated using (ve_is_admin() or created_by = auth.uid());
create policy ve_media_delete on public.ve_media for delete to authenticated using (ve_is_admin() or created_by = auth.uid());

create policy ve_scenes_read on public.ve_scenes for select to authenticated using (ve_approved());
create policy ve_scenes_write on public.ve_scenes for all to authenticated using (ve_is_admin()) with check (ve_is_admin());

create policy ve_booths_read on public.ve_booths for select to authenticated using (ve_approved());
create policy ve_booths_admin on public.ve_booths for all to authenticated using (ve_is_admin()) with check (ve_is_admin());
create policy ve_booths_exhibitor on public.ve_booths for update to authenticated
  using (ve_role() = 'exhibitor' and id = ve_booth()) with check (ve_role() = 'exhibitor' and id = ve_booth());

create policy ve_sessions_read on public.ve_sessions for select to authenticated using (ve_approved());
create policy ve_sessions_write on public.ve_sessions for all to authenticated using (ve_is_staff()) with check (ve_is_staff());

create policy ve_leads_insert on public.ve_leads for insert to authenticated with check (ve_approved() and user_id = auth.uid()::text);
create policy ve_leads_read on public.ve_leads for select to authenticated
  using (ve_is_staff() or user_id = auth.uid()::text or (ve_role() = 'exhibitor' and booth_id = ve_booth()));

create policy ve_chat_insert on public.ve_chat for insert to authenticated with check (ve_approved() and user_id = auth.uid()::text);
create policy ve_chat_read on public.ve_chat for select to authenticated using (
  ve_approved() and (
    room = 'lounge' or room like 'session:%' or ve_is_staff()
    or room = 'helpdesk:' || auth.uid()::text
    or room like 'booth:%:' || auth.uid()::text
    or (ve_role() = 'exhibitor' and room like 'booth:' || ve_booth() || ':%')
  ));

create policy ve_questions_insert on public.ve_questions for insert to authenticated with check (ve_approved() and user_id = auth.uid()::text);
create policy ve_questions_read on public.ve_questions for select to authenticated using (ve_approved() and (data->>'status' <> 'hidden' or ve_is_staff()));
create policy ve_questions_mod on public.ve_questions for update to authenticated using (ve_is_staff() or ve_role() = 'speaker');
create policy ve_questions_del on public.ve_questions for delete to authenticated using (ve_is_staff());

create policy ve_polls_read on public.ve_polls for select to authenticated using (ve_approved());
create policy ve_polls_write on public.ve_polls for all to authenticated using (ve_is_staff() or ve_role() = 'speaker') with check (ve_is_staff() or ve_role() = 'speaker');

create policy ve_votes_read on public.ve_poll_votes for select to authenticated using (ve_approved());
create policy ve_votes_insert on public.ve_poll_votes for insert to authenticated with check (ve_approved() and user_id = auth.uid()::text);
create policy ve_votes_update on public.ve_poll_votes for update to authenticated using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

create policy ve_events_insert on public.ve_events for insert to authenticated with check (user_id = auth.uid()::text);
create policy ve_events_read on public.ve_events for select to authenticated using (ve_is_staff() or user_id = auth.uid()::text);

create policy ve_att_insert on public.ve_attendance for insert to authenticated with check (user_id = auth.uid()::text);
create policy ve_att_update on public.ve_attendance for update to authenticated using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);
create policy ve_att_read on public.ve_attendance for select to authenticated using (ve_is_staff() or user_id = auth.uid()::text);

create policy ve_notices_read on public.ve_notices for select to authenticated using (ve_approved());
create policy ve_notices_write on public.ve_notices for all to authenticated using (ve_is_staff()) with check (ve_is_staff());

-- commands (goto / ping / kick / mic): only staff can issue; speakers may grant mic / lower hands
create policy ve_cmd_insert on public.ve_commands for insert to authenticated with check (
  ve_is_staff() or (ve_role() = 'speaker' and ctype in ('mic','lower_hand')));
create policy ve_cmd_read on public.ve_commands for select to authenticated using (target = 'all' or target = auth.uid()::text or ve_is_staff());

-- profiles: own row + staff; exhibitors/speakers only see themselves
create policy ve_profiles_read on public.ve_profiles for select to authenticated using (id = auth.uid() or ve_is_staff());
create policy ve_profiles_self_update on public.ve_profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- prevent non-admins from changing role/status/booth on their own row
create or replace function public.ve_guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not ve_is_admin() and (new.role is distinct from old.role or new.status is distinct from old.status or new.booth_id is distinct from old.booth_id) then
    if not (ve_is_staff() and new.role is not distinct from old.role and new.booth_id is not distinct from old.booth_id) then
      raise exception 'not allowed to change access fields';
    end if;
  end if;
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists ve_guard_profile on public.ve_profiles;
create trigger ve_guard_profile before update on public.ve_profiles for each row execute function ve_guard_profile();

-- create profile automatically on sign-up (role/status from invite list or settings)
create or replace function public.ve_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv jsonb; need_approval boolean; is_first boolean;
begin
  select data into inv from ve_invites where id = lower(new.email);
  select coalesce((data->>'requireApproval')::boolean, false) into need_approval from ve_settings where id = 'main';
  select not exists(select 1 from ve_profiles) into is_first;
  insert into ve_profiles (id, role, status, booth_id, data) values (
    new.id,
    case when is_first then 'superadmin' else coalesce(inv->>'role', 'attendee') end,
    case when is_first or inv is not null or not coalesce(need_approval, false) then 'approved' else 'pending' end,
    inv->>'boothId',
    jsonb_build_object(
      'name', coalesce(new.raw_user_meta_data->>'name', inv->>'name', split_part(new.email, '@', 1)),
      'email', lower(new.email),
      'company', new.raw_user_meta_data->>'company',
      'designation', new.raw_user_meta_data->>'designation',
      'city', new.raw_user_meta_data->>'city',
      'phone', new.raw_user_meta_data->>'phone',
      'consentAt', now(),
      'createdAt', now()
    ));
  return new;
end $$;
drop trigger if exists ve_on_auth_user_created on auth.users;
create trigger ve_on_auth_user_created after insert on auth.users for each row execute function ve_handle_new_user();

-- ---------- RPCs ----------
create or replace function public.ve_set_access(p_user uuid, p_role text default null, p_status text default null, p_booth text default null, p_clear_booth boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_role is not null or p_booth is not null or p_clear_booth then
    if not ve_is_admin() then raise exception 'admin only'; end if;
  elsif not ve_is_staff() then raise exception 'staff only';
  end if;
  update ve_profiles set
    role = coalesce(p_role, role),
    status = coalesce(p_status, status),
    booth_id = case when p_clear_booth then null else coalesce(p_booth, booth_id) end
  where id = p_user;
end $$;

create or replace function public.ve_toggle_vote(p_question text)
returns void language plpgsql security definer set search_path = public as $$
declare me text := auth.uid()::text;
begin
  if not ve_approved() then raise exception 'not allowed'; end if;
  update ve_questions set data = jsonb_set(data, '{upvotes}',
    case when data->'upvotes' ? me
      then (select coalesce(jsonb_agg(v), '[]'::jsonb) from jsonb_array_elements_text(data->'upvotes') v where v <> me)
      else coalesce(data->'upvotes', '[]'::jsonb) || to_jsonb(me) end)
  where id = p_question;
end $$;

create or replace function public.ve_leaderboard()
returns table(user_id text, name text, company text, points int)
language sql stable security definer set search_path = public as $$
  with e as (
    select data->>'userId' uid, data->>'type' t, coalesce(data->>'sceneId','') s, coalesce(data->>'targetId','') tg from ve_events
  ), p as (
    select uid, t, s, tg, case t when 'scene_enter' then 2 when 'open_media' then 2 when 'open_booth' then 3
      when 'lead_submit' then 10 when 'stage_join' then 5 when 'question' then 5 when 'poll_vote' then 3
      when 'chat' then 1 when 'ping_answered' then 1 else 0 end pts from e
  ), d as (
    select uid, pts from p where t in ('scene_enter','open_media','open_booth','stage_join') group by uid, t, s, tg, pts
    union all
    select uid, pts from p where t not in ('scene_enter','open_media','open_booth','stage_join')
  )
  select d.uid, pr.data->>'name', pr.data->>'company', sum(d.pts)::int
  from d join ve_profiles pr on pr.id::text = d.uid
  where pr.role = 'attendee' and ve_approved()
  group by 1, 2, 3 having sum(d.pts) > 0 order by 4 desc limit 100;
$$;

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

-- Private realtime channels: room (presence + reactions) for approved users;
-- caption channels can only be written by speakers / staff.
create policy ve_rt_read on realtime.messages for select to authenticated using (
  public.ve_approved() and (realtime.topic() = 've-room' or realtime.topic() like 've-captions-%'));
create policy ve_rt_write on realtime.messages for insert to authenticated with check (
  public.ve_approved() and (
    realtime.topic() = 've-room'
    or (realtime.topic() like 've-captions-%' and (public.ve_is_staff() or public.ve_role() = 'speaker'))));

-- ---------- storage ----------
insert into storage.buckets (id, name, public) values ('ve-media', 've-media', true) on conflict (id) do nothing;
create policy ve_storage_read on storage.objects for select using (bucket_id = 've-media');
create policy ve_storage_write on storage.objects for insert to authenticated with check (
  bucket_id = 've-media' and (public.ve_is_admin() or public.ve_role() = 'exhibitor'));
create policy ve_storage_update on storage.objects for update to authenticated using (bucket_id = 've-media' and public.ve_is_admin());
create policy ve_storage_delete on storage.objects for delete to authenticated using (bucket_id = 've-media' and public.ve_is_admin());

-- ---------- default settings row ----------
insert into public.ve_settings (id, data) values ('main', jsonb_build_object(
  'id','main','name','My Virtual Event','tagline','Welcome','brandColor','#be185d',
  'requireApproval', true, 'allowSelfRegister', true, 'leaderboardEnabled', true,
  'privacyNotice','We record your attendance and activity during this event for reports and certificates.',
  'translationLanguages', jsonb_build_array('en','hi'),
  'attention', jsonb_build_object('enabled',true,'idleMinMinutes',4,'idleMaxMinutes',7,'responseSeconds',45,'maxPings',3,'strictLogout',false),
  'certificate', jsonb_build_object('enabled',true,'minPercent',60,'title','Certificate of Participation',
     'body','This is to certify that {name} attended "{session}" at {event} for {minutes} minutes.')
)) on conflict (id) do nothing;
