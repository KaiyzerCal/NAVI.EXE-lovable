-- Rank-up trials, duo streaks, and follow-ups on quests that slipped.

-- 1. Rank-up trials ----------------------------------------------------------
create table public.rank_trials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  rank int not null check (rank between 1 and 6),
  quest_id uuid,
  quest_name text not null,
  status text not null default 'active' check (status in ('active', 'passed', 'failed')),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null default now() + interval '7 days'
);
create unique index rank_trials_one_active on public.rank_trials (user_id) where status = 'active';
alter table public.rank_trials enable row level security;
revoke all on public.rank_trials from public, anon, authenticated;
grant all on public.rank_trials to service_role;

create or replace function public.trial_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_passed int; v_next int; v_level int; t rank_trials%rowtype; v_quests int := 0; v_days int := 0; v_boss boolean := false;
begin
  if me is null then raise exception 'Not signed in'; end if;
  update rank_trials set status = 'failed' where user_id = me and status = 'active' and ends_at < now();
  select coalesce(max(rank), 0) into v_passed from rank_trials where user_id = me and status = 'passed';
  select coalesce(operator_level, 1) into v_level from profiles where id = me;
  v_next := v_passed + 1;
  select * into t from rank_trials where user_id = me and status = 'active';
  if t.id is not null then
    select count(*), count(distinct (p.at at time zone operator_tz(me))::date), coalesce(bool_or(p.quest_id = t.quest_id), false)
      into v_quests, v_days, v_boss
      from quest_paid p join quests q on q.id = p.quest_id where q.user_id = me and p.at >= t.started_at;
  end if;
  return jsonb_build_object('passed', v_passed, 'next', v_next, 'level', v_level, 'level_needed', 5 * v_next,
    'need_quests', least(3 + 2 * v_next, 15), 'need_days', least(3 + v_next, 6), 'reward', 100 * v_next,
    'active', case when t.id is null then null else jsonb_build_object('boss', t.quest_name, 'ends_at', t.ends_at,
      'quests', v_quests, 'days', v_days, 'boss_done', v_boss) end);
end $$;

create or replace function public.start_trial(p_quest uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s jsonb; v_name text;
begin
  s := trial_status();
  if (s ->> 'next')::int > 6 then raise exception 'You already hold the highest rank'; end if;
  if s -> 'active' <> 'null'::jsonb then raise exception 'A trial is already running'; end if;
  if (s ->> 'level')::int < (s ->> 'level_needed')::int then raise exception 'Reach level % first', s ->> 'level_needed'; end if;
  select name into v_name from quests q where q.id = p_quest and q.user_id = me and not coalesce(q.completed, false)
    and not exists (select 1 from quest_paid p where p.quest_id = q.id);
  if v_name is null then raise exception 'Pick an open quest as your trial boss'; end if;
  insert into rank_trials (user_id, rank, quest_id, quest_name) values (me, (s ->> 'next')::int, p_quest, v_name);
end $$;

create or replace function public.claim_trial()
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s jsonb; a jsonb; v_rank int; v_letter text;
begin
  s := trial_status(); a := s -> 'active';
  if a is null or a = 'null'::jsonb then raise exception 'No trial is running'; end if;
  if (a ->> 'quests')::int < (s ->> 'need_quests')::int or (a ->> 'days')::int < (s ->> 'need_days')::int or not (a ->> 'boss_done')::boolean then
    raise exception 'The trial is not finished yet';
  end if;
  update rank_trials set status = 'passed' where user_id = me and status = 'active' returning rank into v_rank;
  if v_rank is null then raise exception 'No trial is running'; end if;
  v_letter := (array['E','D','C','B','A','S'])[v_rank];
  perform set_config('app.bypass_economy_guard', 'on', true);
  update profiles set codex_points = coalesce(codex_points, 0) + 100 * v_rank, custom_title = v_letter || '-Rank Operator' where id = me;
  perform set_config('app.bypass_economy_guard', '', true);
  return v_letter;
end $$;

-- 2. Duo streaks -------------------------------------------------------------
create table public.duos (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references public.profiles(id) on delete cascade,
  b uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'ended')),
  streak int not null default 0,
  -- Kept after a duo ends, so ending and restarting can't pay a milestone twice.
  best int not null default 0,
  last_day date,
  created_at timestamptz not null default now(),
  check (a <> b)
);
create unique index duos_pair on public.duos (least(a, b), greatest(a, b));
alter table public.duos enable row level security;
revoke all on public.duos from public, anon, authenticated;
grant all on public.duos to service_role;

-- Did this person finish a quest or a habit on that day?
create or replace function public.active_on(p_user uuid, p_day date, p_tz text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from quest_paid p join quests q on q.id = p.quest_id where q.user_id = p_user and (p.at at time zone p_tz)::date = p_day)
      or exists (select 1 from habit_checks c where c.user_id = p_user and c.day = p_day and c.done)
$$;

create or replace function public.bump_duos(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare d duos%rowtype; v_day date; v_tz text; v_other uuid; v_streak int; v_codex int;
begin
  for d in select * from duos where status = 'active' and p_user in (a, b) for update loop
    v_other := case when d.a = p_user then d.b else d.a end;
    continue when is_blocked(d.a, d.b);
    v_tz := operator_tz(d.a); v_day := operator_today(d.a);
    continue when d.last_day >= v_day or not active_on(p_user, v_day, v_tz);
    if not active_on(v_other, v_day, v_tz) then
      perform notify_operator(v_other, 'NAVI', operator_name(p_user) || ' did theirs today',
        'Your turn: one quest or habit keeps the duo streak going.', '/quests', 'duo:' || d.id || ':' || v_day);
      continue;
    end if;
    v_streak := case when d.last_day = v_day - 1 then d.streak + 1 else 1 end;
    update duos set streak = v_streak, best = greatest(best, v_streak), last_day = v_day where id = d.id;
    v_codex := case when v_streak > d.best then case v_streak when 3 then 15 when 7 then 40 when 14 then 80 when 30 then 150 when 60 then 300 when 100 then 500 end end;
    if v_codex is not null then
      perform set_config('app.bypass_economy_guard', 'on', true);
      update profiles set codex_points = coalesce(codex_points, 0) + v_codex where id in (d.a, d.b);
      perform set_config('app.bypass_economy_guard', '', true);
      perform notify_operator(d.a, 'STREAK', v_streak || '-day duo streak! +' || v_codex || ' Codex', 'You and ' || operator_name(d.b) || ' kept it going.', '/party', 'duo-pay:' || d.id || ':' || v_streak);
      perform notify_operator(d.b, 'STREAK', v_streak || '-day duo streak! +' || v_codex || ' Codex', 'You and ' || operator_name(d.a) || ' kept it going.', '/party', 'duo-pay:' || d.id || ':' || v_streak);
    end if;
  end loop;
end $$;

create or replace function public.duo_activity()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  begin
    if tg_table_name = 'quest_paid' then
      select user_id into v_user from quests where id = new.quest_id;
    elsif new.done then
      v_user := new.user_id;
    end if;
    if v_user is not null then perform bump_duos(v_user); end if;
  exception when others then
    raise warning 'duo streak failed: %', sqlerrm;
  end;
  return new;
end $$;
create trigger trg_duo_quest after insert on public.quest_paid for each row execute function public.duo_activity();
create trigger trg_duo_habit after insert or update on public.habit_checks for each row execute function public.duo_activity();

create or replace function public.invite_duo(p_friend uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); d duos%rowtype;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_friend = me or p_friend not in (select navi_circle(me)) or is_blocked(me, p_friend) then raise exception 'Add them as a friend first'; end if;
  select * into d from duos where least(a, b) = least(me, p_friend) and greatest(a, b) = greatest(me, p_friend) for update;
  if d.id is null then
    insert into duos (a, b) values (me, p_friend);
  elsif d.status = 'ended' then
    update duos set a = me, b = p_friend, status = 'pending', streak = 0, last_day = null where id = d.id;
  elsif d.status = 'pending' and d.b = me then
    update duos set status = 'active' where id = d.id;
    return;
  else
    return;
  end if;
  perform notify_operator(p_friend, 'NAVI', operator_name(me) || ' wants a duo streak',
    'Do one quest or habit each day, together.', '/party', 'duo-ask:' || me || ':' || current_date);
end $$;

create or replace function public.answer_duo(p_duo uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update duos set status = case when p_accept then 'active' else 'ended' end
    where id = p_duo and b = auth.uid() and status = 'pending';
end $$;

create or replace function public.end_duo(p_duo uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update duos set status = 'ended', streak = 0, last_day = null where id = p_duo and auth.uid() in (a, b);
end $$;

create or replace function public.my_duos()
returns table(id uuid, partner uuid, name text, status text, incoming boolean, streak int, mine boolean, theirs boolean)
language sql stable security definer set search_path = public as $$
  select d.id, o.other, operator_name(o.other), d.status, d.status = 'pending' and d.b = auth.uid(),
    case when d.last_day >= operator_today(d.a) - 1 then d.streak else 0 end,
    active_on(auth.uid(), operator_today(d.a), operator_tz(d.a)),
    d.status = 'active' and active_on(o.other, operator_today(d.a), operator_tz(d.a))
  from duos d cross join lateral (select case when d.a = auth.uid() then d.b else d.a end as other) o
  where auth.uid() in (d.a, d.b) and d.status <> 'ended' and not is_blocked(d.a, d.b)
$$;

-- 3. Follow-ups on what slipped ----------------------------------------------
create table public.quest_followups (
  quest_id uuid primary key references public.quests(id) on delete cascade,
  snoozed_until timestamptz,
  nudged_at timestamptz
);
alter table public.quest_followups enable row level security;
revoke all on public.quest_followups from public, anon, authenticated;
grant all on public.quest_followups to service_role;

-- Open quests you made that have sat too long and aren't already rescheduled.
create or replace function public.slipped_for(p_user uuid)
returns table(id uuid, name text, type text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select q.id, q.name, q.type, q.created_at from quests q left join quest_followups f on f.quest_id = q.id
  where q.user_id = p_user and not coalesce(q.completed, false) and coalesce(q.source, '') in ('', 'capture')
    and q.created_at < now() - case q.type when 'Daily' then interval '1 day' when 'Weekly' then interval '7 days' else interval '14 days' end
    and (f.snoozed_until is null or f.snoozed_until < now())
  order by q.created_at desc
$$;

create or replace function public.slipped_quests()
returns table(id uuid, name text, type text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select * from slipped_for(auth.uid()) limit 3
$$;

create or replace function public.reschedule_quest(p_quest uuid, p_when timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_name text;
begin
  select name into v_name from quests where id = p_quest and user_id = me and not coalesce(completed, false);
  if v_name is null then raise exception 'Quest not found'; end if;
  if p_when <= now() or p_when > now() + interval '60 days' then raise exception 'Pick a time in the next 60 days'; end if;
  perform add_reminder(left('Quest: ' || v_name, 200), to_char(p_when at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
  insert into quest_followups (quest_id, snoozed_until) values (p_quest, p_when)
    on conflict (quest_id) do update set snoozed_until = excluded.snoozed_until, nudged_at = null;
end $$;

-- After 5 PM, Navi mentions newly slipped quests once.
create or replace function public.nudge_slipped()
returns void language plpgsql security definer set search_path = public as $$
declare u record; v_first text; v_count int;
begin
  for u in select distinct user_id from quests where not coalesce(completed, false) and created_at < now() - interval '1 day' loop
    begin
      continue when extract(hour from now() at time zone operator_tz(u.user_id)) not between 17 and 20;
      select (array_agg(s.name))[1], count(*) into v_first, v_count from slipped_for(u.user_id) s
        where not exists (select 1 from quest_followups f where f.quest_id = s.id and f.nudged_at is not null);
      continue when v_count = 0;
      insert into quest_followups (quest_id, nudged_at) select s.id, now() from slipped_for(u.user_id) s
        on conflict (quest_id) do update set nudged_at = now();
      perform notify_operator(u.user_id, 'REMINDER', 'This one slipped: ' || left(v_first, 80),
        case when v_count > 1 then 'And ' || (v_count - 1) || ' more. ' else '' end || 'Want a new time? It takes one tap.', '/', 'slipped:' || operator_today(u.user_id));
    exception when others then
      raise warning 'follow-up failed: %', sqlerrm;
    end;
  end loop;
end $$;

create or replace function public.run_triggers()
returns void language plpgsql security definer set search_path = public as $$
declare t navi_triggers%rowtype; v_tz text; v_now timestamp; v_today date; v_month date; v_spent numeric; v_budget numeric;
  v_title text; v_body text; v_url text; v_left int; v_streak int; v_last date; v_sleep numeric;
begin
  for t in select * from navi_triggers loop
    begin
      v_tz := operator_tz(t.user_id);
      v_now := now() at time zone v_tz;
      v_today := v_now::date;
      v_month := date_trunc('month', v_now)::date;
      v_title := null; v_url := '/life';
      -- A budget warns once a month; the others at most once a day.
      if t.kind = 'budget' then
        continue when t.last_fired is not null and t.last_fired >= v_month;
        select coalesce(sum(monthly), 0) into v_budget from money_budgets where user_id = t.user_id and (t.category is null or category = t.category);
        select coalesce(sum(e.amount), 0) into v_spent from money_entries e where e.user_id = t.user_id and e.day >= v_month
          and e.category in (select category from money_budgets b where b.user_id = t.user_id and (t.category is null or b.category = t.category));
        if v_budget > 0 and v_spent >= v_budget * t.threshold / 100 then
          v_title := 'Budget warning';
          v_body := '$' || round(v_spent) || ' of your $' || round(v_budget) || ' ' || coalesce(t.category, 'monthly') || ' budget is spent.';
        end if;
      else
        continue when t.last_fired = v_today;
        if t.kind = 'low_sleep' then
          select value into v_sleep from health_logs where user_id = t.user_id and kind = 'sleep' and day = v_today order by created_at desc limit 1;
          if v_sleep < t.threshold then
            v_title := 'Short night'; v_body := 'You logged ' || v_sleep || ' hours of sleep. Keep today light where you can.';
          end if;
        elsif extract(hour from v_now) >= t.hour then
          if t.kind = 'habits_left' then
            select count(*) into v_left from habits h where h.user_id = t.user_id and extract(dow from v_today)::int = any(h.days)
              and not exists (select 1 from habit_checks c where c.habit_id = h.id and c.day = v_today and c.done);
            if v_left > 0 then
              v_title := 'Habits still open'; v_body := v_left || case when v_left = 1 then ' habit is' else ' habits are' end || ' left today.';
            end if;
          else
            select current_streak, streak_last_date into v_streak, v_last from profiles where id = t.user_id;
            if coalesce(v_streak, 0) > 0 and v_last = v_today - 1 then
              v_title := 'Streak at risk'; v_body := 'One quest keeps your ' || v_streak || '-day streak.'; v_url := '/quests';
            end if;
          end if;
        end if;
      end if;
      if v_title is not null then
        update navi_triggers set last_fired = v_today where id = t.id;
        perform notify_operator(t.user_id, 'REMINDER', v_title, v_body, v_url, 'trigger:' || t.id || ':' || v_today);
      end if;
    exception when others then
      raise warning 'trigger % failed: %', t.id, sqlerrm;
    end;
  end loop;
  begin
    perform nudge_slipped();
  exception when others then
    raise warning 'follow-ups failed: %', sqlerrm;
  end;
end $$;

-- Server-only helpers, then what signed-in people may call.
revoke all on function public.run_triggers() from public, anon, authenticated;
revoke all on function public.nudge_slipped() from public, anon, authenticated;
revoke all on function public.slipped_for(uuid) from public, anon, authenticated;
revoke all on function public.active_on(uuid, date, text) from public, anon, authenticated;
revoke all on function public.bump_duos(uuid) from public, anon, authenticated;
revoke all on function public.duo_activity() from public, anon, authenticated;
revoke all on function public.trial_status() from public, anon;
grant execute on function public.trial_status() to authenticated, service_role;
revoke all on function public.start_trial(uuid) from public, anon;
grant execute on function public.start_trial(uuid) to authenticated, service_role;
revoke all on function public.claim_trial() from public, anon;
grant execute on function public.claim_trial() to authenticated, service_role;
revoke all on function public.invite_duo(uuid) from public, anon;
grant execute on function public.invite_duo(uuid) to authenticated, service_role;
revoke all on function public.answer_duo(uuid, boolean) from public, anon;
grant execute on function public.answer_duo(uuid, boolean) to authenticated, service_role;
revoke all on function public.end_duo(uuid) from public, anon;
grant execute on function public.end_duo(uuid) to authenticated, service_role;
revoke all on function public.my_duos() from public, anon;
grant execute on function public.my_duos() to authenticated, service_role;
revoke all on function public.slipped_quests() from public, anon;
grant execute on function public.slipped_quests() to authenticated, service_role;
revoke all on function public.reschedule_quest(uuid, timestamptz) from public, anon;
grant execute on function public.reschedule_quest(uuid, timestamptz) to authenticated, service_role;
