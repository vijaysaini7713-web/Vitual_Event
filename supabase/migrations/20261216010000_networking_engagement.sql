-- =====================================================================
-- Networking & engagement: business cards, connections, meetings,
-- briefcase / my agenda, quizzes & feedback, e-poster votes, DMs
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['cards','connections','meetings','saved','quizzes','quiz_responses','poster_votes']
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

alter table public.ve_connections    add column if not exists from_id text generated always as (data->>'from') stored;
alter table public.ve_connections    add column if not exists to_id   text generated always as (data->>'to') stored;
alter table public.ve_meetings       add column if not exists requester text generated always as (data->>'requesterId') stored;
alter table public.ve_meetings       add column if not exists booth_id  text generated always as (data->>'boothId') stored;
alter table public.ve_meetings       add column if not exists with_user text generated always as (data->>'withUserId') stored;
alter table public.ve_saved          add column if not exists user_id text generated always as (data->>'userId') stored;
alter table public.ve_quiz_responses add column if not exists user_id text generated always as (data->>'userId') stored;
alter table public.ve_poster_votes   add column if not exists user_id text generated always as (data->>'userId') stored;

-- public business cards: everyone approved can read visible cards; you write your own
create policy ve_cards_read on public.ve_cards for select to authenticated using (ve_approved(event_id) and ((data->>'visible')::boolean is not false or id = auth.uid()::text or ve_is_staff(event_id)));
create policy ve_cards_write on public.ve_cards for insert to authenticated with check (id = auth.uid()::text);
create policy ve_cards_update on public.ve_cards for update to authenticated using (id = auth.uid()::text) with check (id = auth.uid()::text);

-- connections: only the two people involved (and staff) can see; sender creates, receiver answers
create policy ve_conn_read on public.ve_connections for select to authenticated using (from_id = auth.uid()::text or to_id = auth.uid()::text or ve_is_staff(event_id));
create policy ve_conn_insert on public.ve_connections for insert to authenticated with check (ve_approved(event_id) and from_id = auth.uid()::text);
create policy ve_conn_update on public.ve_connections for update to authenticated using (from_id = auth.uid()::text or to_id = auth.uid()::text);

-- meetings: requester, the person/booth asked, staff
create policy ve_meet_read on public.ve_meetings for select to authenticated using (
  requester = auth.uid()::text or with_user = auth.uid()::text or ve_is_staff(event_id) or (ve_role(event_id) = 'exhibitor' and booth_id = ve_booth(event_id)));
create policy ve_meet_insert on public.ve_meetings for insert to authenticated with check (ve_approved(event_id) and requester = auth.uid()::text);
create policy ve_meet_update on public.ve_meetings for update to authenticated using (
  requester = auth.uid()::text or with_user = auth.uid()::text or ve_is_staff(event_id) or (ve_role(event_id) = 'exhibitor' and booth_id = ve_booth(event_id)));

-- briefcase / my agenda: private
create policy ve_saved_all on public.ve_saved for all to authenticated using (user_id = auth.uid()::text) with check (user_id = auth.uid()::text);

-- quizzes & feedback forms: staff/speakers manage, approved users read; responses private (+ staff)
create policy ve_quiz_read on public.ve_quizzes for select to authenticated using (ve_approved(event_id));
create policy ve_quiz_write on public.ve_quizzes for all to authenticated using (ve_is_staff(event_id) or ve_role(event_id) = 'speaker') with check (ve_is_staff(event_id) or ve_role(event_id) = 'speaker');
create policy ve_qr_insert on public.ve_quiz_responses for insert to authenticated with check (ve_approved(event_id) and user_id = auth.uid()::text);
create policy ve_qr_read on public.ve_quiz_responses for select to authenticated using (user_id = auth.uid()::text or ve_is_staff(event_id) or ve_role(event_id) = 'speaker');

-- e-poster votes: one per person per poster, counts are public
create policy ve_pv_read on public.ve_poster_votes for select to authenticated using (ve_approved(event_id));
create policy ve_pv_insert on public.ve_poster_votes for insert to authenticated with check (ve_approved(event_id) and user_id = auth.uid()::text);
create policy ve_pv_delete on public.ve_poster_votes for delete to authenticated using (user_id = auth.uid()::text);

-- direct messages + networking table chats
drop policy if exists ve_chat_read on public.ve_chat;
create policy ve_chat_read on public.ve_chat for select to authenticated using (
  ve_approved(event_id) and (
    room = 'lounge' or room like 'session:%' or room like 'table:%' or ve_is_staff(event_id)
    or room = 'helpdesk:' || auth.uid()::text
    or room like 'booth:%:' || auth.uid()::text
    or (ve_role(event_id) = 'exhibitor' and room like 'booth:' || ve_booth(event_id) || ':%')
    or (room like 'dm:%' and position(auth.uid()::text in room) > 0)
  ));

-- leaderboard per event (quiz score adds 1 point per correct answer)
create or replace function public.ve_leaderboard(p_event text)
returns table(user_id text, name text, company text, points int)
language sql stable security definer set search_path = public as $$
  with e as (
    select data->>'userId' uid, data->>'type' t, coalesce(data->>'sceneId','') s, coalesce(data->>'targetId','') tg,
           coalesce((data->'meta'->>'score')::int, 0) sc from ve_events where event_id = p_event
  ), p as (
    select uid, t, s, tg, case t when 'scene_enter' then 2 when 'open_media' then 2 when 'open_booth' then 3
      when 'lead_submit' then 10 when 'stage_join' then 5 when 'question' then 5 when 'poll_vote' then 3
      when 'chat' then 1 when 'ping_answered' then 1 when 'quiz_submit' then 5 + sc when 'feedback_submit' then 5
      when 'poster_vote' then 2 when 'connect' then 3 when 'meeting_request' then 5 when 'table_join' then 3 else 0 end pts from e
  ), d as (
    select uid, max(pts) pts from p
      where t in ('scene_enter','open_media','open_booth','stage_join','quiz_submit','feedback_submit','poster_vote','table_join')
      group by uid, t, s, tg
    union all
    select uid, pts from p where t not in ('scene_enter','open_media','open_booth','stage_join','quiz_submit','feedback_submit','poster_vote','table_join')
  )
  select d.uid, pr.data->>'name', pr.data->>'company', sum(d.pts)::int
  from d join ve_profiles pr on pr.event_id = p_event and pr.id::text = d.uid
  where pr.role = 'attendee' and ve_approved(p_event)
  group by 1, 2, 3 having sum(d.pts) > 0 order by 4 desc limit 100;
$$;

do $$
declare t text;
begin
  foreach t in array array['ve_cards','ve_connections','ve_meetings','ve_quizzes','ve_quiz_responses','ve_poster_votes','ve_events','ve_saved']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
