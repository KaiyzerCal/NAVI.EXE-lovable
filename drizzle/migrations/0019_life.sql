-- Habits, health and money. Private to each person; nothing here is posted to the feed.
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  days smallint[] not null default '{0,1,2,3,4,5,6}',
  created_at timestamptz not null default now()
);
create unique index if not exists habits_name on public.habits (user_id, lower(name));
create table if not exists public.habit_checks (
  habit_id uuid not null references public.habits(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  done boolean not null default true,
  paid boolean not null default false,
  primary key (habit_id, day)
);
create table if not exists public.health_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('sleep', 'water', 'weight', 'mood')),
  value numeric not null,
  day date not null,
  created_at timestamptz not null default now()
);
create index if not exists health_logs_user on public.health_logs (user_id, day);
create table if not exists public.health_goals (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('sleep', 'water', 'weight', 'steps')),
  target numeric not null check (target > 0 and target < 200000),
  primary key (user_id, kind)
);
create table if not exists public.money_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0 and amount < 10000000),
  category text not null,
  note text,
  day date not null,
  created_at timestamptz not null default now()
);
create index if not exists money_entries_user on public.money_entries (user_id, day);
create table if not exists public.money_budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  monthly numeric(12,2) not null check (monthly > 0),
  primary key (user_id, category)
);
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  target numeric(12,2) not null check (target > 0),
  saved numeric(12,2) not null default 0,
  rewarded boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists savings_name on public.savings_goals (user_id, lower(name));

-- Each person reads and deletes their own; writes go through the functions below.
do $$ declare t text; begin
  foreach t in array array['habits','habit_checks','health_logs','health_goals','money_entries','money_budgets','savings_goals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Own read" on public.%I', t);
    execute format('create policy "Own read" on public.%I for select to authenticated using (auth.uid() = user_id)', t);
    execute format('drop policy if exists "Own delete" on public.%I', t);
    execute format('create policy "Own delete" on public.%I for delete to authenticated using (auth.uid() = user_id)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
-- A check keeps its "XP already paid" mark, so it can't be deleted and checked again for more.
revoke delete on public.habit_checks from authenticated;

create or replace function public.add_habit(p_name text, p_days smallint[] default '{0,1,2,3,4,5,6}')
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); d smallint[];
begin
  if me is null then raise exception 'Not signed in'; end if;
  select array_agg(distinct x order by x) into d from unnest(p_days) x where x between 0 and 6;
  if d is null then raise exception 'Pick at least one day'; end if;
  if coalesce(btrim(p_name), '') = '' then raise exception 'Name the habit'; end if;
  if (select count(*) from habits where user_id = me) >= 20 then raise exception 'You can track 20 habits'; end if;
  insert into habits (user_id, name, days) values (me, left(btrim(p_name), 80), d);
exception when unique_violation then raise exception 'You already track that habit';
end $$;

-- Check off (or undo) today. 5 XP the first time each habit is done that day, up to 8 a day.
create or replace function public.check_habit(p_name text, p_done boolean default true)
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h habits%rowtype; d date; c habit_checks%rowtype; xp int := 0;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select * into h from habits where user_id = me and lower(name) = lower(btrim(p_name));
  if h.id is null then
    select * into h from habits where user_id = me and position(lower(btrim(p_name)) in lower(name)) > 0
      and (select count(*) from habits where user_id = me and position(lower(btrim(p_name)) in lower(name)) > 0) = 1;
  end if;
  if h.id is null then raise exception 'I don''t see one habit called "%"', btrim(p_name); end if;
  d := operator_today(me);
  perform pg_advisory_xact_lock(hashtext('habit:' || me::text));
  insert into habit_checks (habit_id, user_id, day, done) values (h.id, me, d, p_done)
    on conflict (habit_id, day) do update set done = excluded.done;
  select * into c from habit_checks where habit_id = h.id and day = d;
  if p_done and not c.paid and (select count(*) from habit_checks where user_id = me and day = d and paid) < 8 then
    update habit_checks set paid = true where habit_id = h.id and day = d;
    perform award_xp(5, me);
    xp := 5;
  end if;
  return xp;
end $$;

-- Today's habits with their streaks. An unfinished today doesn't break a streak.
create or replace function public.habit_board(p_user uuid)
returns table(id uuid, name text, days smallint[], due_today boolean, done_today boolean, streak int)
language plpgsql stable security definer set search_path = public as $$
declare h habits%rowtype; t date := operator_today(p_user); d date; n int; ok boolean;
begin
  for h in select * from habits where user_id = p_user order by created_at loop
    ok := exists (select 1 from habit_checks c where c.habit_id = h.id and c.day = t and c.done);
    n := case when ok then 1 else 0 end;
    d := t - 1;
    while d > t - 400 loop
      if extract(dow from d)::smallint = any(h.days) then
        exit when not exists (select 1 from habit_checks c where c.habit_id = h.id and c.day = d and c.done);
        n := n + 1;
      end if;
      d := d - 1;
    end loop;
    id := h.id; name := h.name; days := h.days; done_today := ok; streak := n;
    due_today := extract(dow from t)::smallint = any(h.days);
    return next;
  end loop;
end $$;
create or replace function public.my_habits()
returns table(id uuid, name text, days smallint[], due_today boolean, done_today boolean, streak int)
language sql stable security definer set search_path = public as $$ select * from public.habit_board(auth.uid()) $$;

create or replace function public.log_health(p_kind text, p_value numeric)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_value is null or not (case p_kind when 'sleep' then p_value between 0 and 24 when 'water' then p_value between 0.5 and 40
      when 'weight' then p_value between 40 and 1000 when 'mood' then p_value between 1 and 5 else false end) then
    raise exception 'That number doesn''t look right (sleep 0 to 24 hours, water in cups, weight in pounds, mood 1 to 5)';
  end if;
  if (select count(*) from health_logs where user_id = me and day = operator_today(me)) >= 60 then raise exception 'That''s plenty of logging for today'; end if;
  insert into health_logs (user_id, kind, value, day) values (me, p_kind, p_value, operator_today(me));
end $$;

create or replace function public.set_health_goal(p_kind text, p_target numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into health_goals (user_id, kind, target) values (auth.uid(), p_kind, p_target)
    on conflict (user_id, kind) do update set target = excluded.target;
end $$;

create or replace function public.log_spend(p_amount numeric, p_category text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if (select count(*) from money_entries where user_id = me and created_at > now() - interval '1 day') >= 100 then raise exception 'That''s plenty of logging for today'; end if;
  insert into money_entries (user_id, amount, category, note, day)
  values (me, p_amount, left(lower(coalesce(nullif(btrim(p_category), ''), 'other')), 40), left(p_note, 120), operator_today(me));
end $$;

create or replace function public.set_budget(p_category text, p_monthly numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into money_budgets (user_id, category, monthly) values (auth.uid(), left(lower(btrim(p_category)), 40), p_monthly)
    on conflict (user_id, category) do update set monthly = excluded.monthly;
end $$;

create or replace function public.add_savings_goal(p_name text, p_target numeric)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if (select count(*) from savings_goals where user_id = me) >= 10 then raise exception 'You can keep 10 savings goals'; end if;
  insert into savings_goals (user_id, name, target) values (me, left(btrim(p_name), 80), p_target);
exception when unique_violation then raise exception 'You already have a goal with that name';
end $$;

-- Reaching a goal of 50 or more earns 50 XP once, at most one such reward a week.
create or replace function public.add_to_savings(p_name text, p_amount numeric)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g savings_goals%rowtype;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) >= 10000000 then raise exception 'How much?'; end if;
  select * into g from savings_goals where user_id = me and lower(name) = lower(btrim(p_name)) for update;
  if g.id is null then raise exception 'I don''t see a savings goal called "%"', btrim(p_name); end if;
  update savings_goals set saved = greatest(saved + p_amount, 0) where id = g.id returning * into g;
  if g.saved >= g.target and g.target >= 50 and not g.rewarded
     and not exists (select 1 from activity_log where user_id = me and event_type = 'savings_goal' and created_at > now() - interval '7 days') then
    update savings_goals set rewarded = true where id = g.id;
    perform award_xp(50, me);
    insert into activity_log (user_id, event_type, description, xp_amount) values (me, 'savings_goal', 'Savings goal reached', 50);
    return 'reached';
  end if;
  return 'saved';
end $$;

-- What Navi knows about habits, health and money when it helps you.
create or replace function public.life_summary(p_user uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare t date := operator_today(p_user); habits_line text; health text; phone text; goals text; money text; savings text;
begin
  select string_agg(name || case when done_today then ' (done' else ' (not yet' end || ', streak ' || streak || ')', '; ') into habits_line
    from habit_board(p_user) where due_today;
  select string_agg(kind || ': ' || case when kind = 'water' then 'today ' || coalesce(today, 0) || ' cups'
      else 'latest ' || latest || ', 7 day average ' || round(avg7, 1) end, '; ') into health
    from (select kind, sum(value) filter (where day = t) as today, avg(value) as avg7,
            (array_agg(value order by created_at desc))[1] as latest
          from health_logs where user_id = p_user and day > t - 7 group by kind) x;
  select 'steps today ' || steps || ', workout minutes ' || workout_minutes into phone from health_days where user_id = p_user and day = t;
  select string_agg(kind || ' ' || target, ', ') into goals from health_goals where user_id = p_user;
  select string_agg(c || ' ' || spent || coalesce(' of ' || monthly, ''), '; ') into money from (
    select coalesce(e.category, b.category) as c, coalesce(e.spent, 0) as spent, b.monthly
    from (select category, sum(amount) as spent from money_entries where user_id = p_user and day >= date_trunc('month', t)::date group by category) e
    full join (select category, monthly from money_budgets where user_id = p_user) b on b.category = e.category) m;
  select string_agg(name || ' ' || saved || ' of ' || target, '; ') into savings from savings_goals where user_id = p_user;
  return concat_ws(E'\n',
    'Habits due today: ' || habits_line, 'Health: ' || health, 'From their phone: ' || phone,
    'Health goals: ' || goals, 'Spending this month (of budget): ' || money, 'Savings goals: ' || savings);
end $$;

-- Patterns that open up with level: this week against last at 5, sleep's effect at 15. Elite has both.
create or replace function public.life_insights()
returns text[] language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); t date; lv int; elite boolean; out_ text[] := '{}'; a numeric; b numeric;
begin
  if me is null then return out_; end if;
  t := operator_today(me);
  select greatest(coalesce(operator_level, 1), coalesce(navi_level, 1)), subscription_tier = 'elite' into lv, elite from profiles where id = me;
  if lv >= 5 or elite or is_admin(me) then
    select count(*) filter (where day > t - 7), count(*) filter (where day <= t - 7) into a, b from habit_checks where user_id = me and done and day > t - 14;
    if a + b > 0 then out_ := out_ || format('Habits checked off: %s this week, %s the week before.', a, b); end if;
    select avg(value) filter (where day > t - 7), avg(value) filter (where day <= t - 7) into a, b from health_logs where user_id = me and kind = 'sleep' and day > t - 14;
    if a is not null and b is not null then out_ := out_ || format('Sleep: %s hours a night, from %s the week before.', round(a, 1), round(b, 1)); end if;
    select sum(amount) filter (where day > t - 7), sum(amount) filter (where day <= t - 7) into a, b from money_entries where user_id = me and day > t - 14;
    if a is not null or b is not null then out_ := out_ || format('Spending: %s this week, %s the week before.', coalesce(a, 0), coalesce(b, 0)); end if;
  end if;
  if lv >= 15 or elite or is_admin(me) then
    with s as (select day, max(value) as hours from health_logs where user_id = me and kind = 'sleep' and day > t - 30 group by day),
         m as (select day, avg(value) as mood from health_logs where user_id = me and kind = 'mood' and day > t - 30 group by day)
    select avg(m.mood) filter (where s.hours >= 7), avg(m.mood) filter (where s.hours < 7) into a, b from s join m using (day);
    if a is not null and b is not null then out_ := out_ || format('Mood after 7+ hours of sleep: %s of 5. After less: %s.', round(a, 1), round(b, 1)); end if;
  end if;
  return out_;
end $$;

do $$ declare f text; begin
  foreach f in array array['add_habit(text,smallint[])','check_habit(text,boolean)','my_habits()','log_health(text,numeric)',
      'set_health_goal(text,numeric)','log_spend(numeric,text,text)','set_budget(text,numeric)','add_savings_goal(text,numeric)',
      'add_to_savings(text,numeric)','life_insights()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['habit_board(uuid)','life_summary(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

create or replace function public.navi_briefing(p_user uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare friends text; unread text; waiting text; upcoming text; rem text;
  tz text := public.operator_tz(p_user);
begin
  select string_agg(public.operator_name(c), ', ') into friends
    from (select c from public.navi_circle(p_user) c where c <> p_user limit 30) x;
  select string_agg(public.operator_name(other) || ' (' || n || ')', ', ') into unread from (
    select case when sender_user_id = p_user then receiver_user_id else sender_user_id end as other,
           case when sender_user_id = p_user then coalesce(sender_unread, 0) else coalesce(receiver_unread, 0) end as n
    from public.navi_message_threads where p_user in (sender_user_id, receiver_user_id)) t
    where n > 0 and not public.is_blocked(p_user, other);
  select string_agg(line, '; ') into waiting from (
    select 'shared mission "' || title || '" proposed by ' || public.operator_name(from_user)
           || ' for ' || public.plan_when(starts_at, p_user) as line
      from public.navi_plans where to_user = p_user and status = 'proposed' and starts_at > now()
    union all
    select 'spar challenge from ' || public.operator_name(challenger)
      from public.navi_spars where opponent = p_user and status = 'pending'
    union all
    select kind || ' invite from ' || public.operator_name(inviter)
      from public.group_invites where invitee = p_user and not public.is_blocked(p_user, inviter)
    limit 12) w;
  select string_agg('"' || title || '" with ' || public.operator_name(case when from_user = p_user then to_user else from_user end)
           || ', ' || public.plan_when(starts_at, p_user), '; ') into upcoming
    from public.navi_plans where p_user in (from_user, to_user) and status = 'accepted' and starts_at > now();
  select string_agg(line, '; ') into rem from (
    select '"' || text || '" at ' || to_char(due_at at time zone tz, 'Dy Mon DD HH12:MI AM')
           || coalesce(', repeats ' || repeat, '') || ' [id ' || id || ']' as line
    from public.reminders where user_id = p_user and sent_at is null order by due_at limit 10) r;
  -- Life lines go first: the reminder ids must stay at the end.
  return concat_ws(E'\n', nullif(public.life_summary(p_user), ''),
    'Friends, party and guild: ' || coalesce(friends, 'none yet'),
    'Unread messages from: ' || coalesce(unread, 'nobody'),
    'Waiting for their answer: ' || coalesce(waiting, 'nothing'),
    'Planned missions: ' || coalesce(upcoming, 'none'),
    'Open reminders: ' || coalesce(rem, 'none'));
end $$;
