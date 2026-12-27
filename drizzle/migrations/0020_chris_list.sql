-- Party and guild chat, triggers, battle chips and team goals.

-- Who belongs to a party or guild ---------------------------------------------
create or replace function public.in_group(p_kind text, p_group uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case p_kind when 'party' then public.is_party_member(p_group, auth.uid())
    when 'guild' then public.is_guild_member(p_group, auth.uid()) else false end;
$$;
revoke all on function public.in_group(text, uuid) from public, anon;
grant execute on function public.in_group(text, uuid) to authenticated;

create or replace function public.group_member_ids(p_kind text, p_group uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select user_id from party_members where p_kind = 'party' and party_id = p_group
  union select user_id from guild_members where p_kind = 'guild' and guild_id = p_group;
$$;
revoke all on function public.group_member_ids(text, uuid) from public, anon, authenticated;

create or replace function public.is_blocked_pair(p_other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_blocks where (blocker_id = auth.uid() and blocked_id = p_other)
    or (blocker_id = p_other and blocked_id = auth.uid()));
$$;
revoke all on function public.is_blocked_pair(uuid) from public, anon;
grant execute on function public.is_blocked_pair(uuid) to authenticated;

-- Group chat ------------------------------------------------------------------
create table public.group_messages (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('party', 'guild')),
  group_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index group_messages_group on public.group_messages (group_id, created_at desc);
alter table public.group_messages enable row level security;
revoke all on public.group_messages from anon, authenticated;
grant select, delete on public.group_messages to authenticated;
grant all on public.group_messages to service_role;
create policy "Members read" on public.group_messages for select to authenticated
  using (public.in_group(kind, group_id) and not public.is_blocked_pair(user_id));
create policy "Delete own" on public.group_messages for delete to authenticated using (auth.uid() = user_id);
alter publication supabase_realtime add table public.group_messages;

create or replace function public.send_group_message(p_kind text, p_group uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_id uuid; who text; where_to text; u uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not in_group(p_kind, p_group) then raise exception 'You are not in that group'; end if;
  if coalesce(btrim(p_body), '') = '' then raise exception 'Write something first'; end if;
  if (select count(*) from group_messages where user_id = me and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Slow down a moment';
  end if;
  insert into group_messages (kind, group_id, user_id, body) values (p_kind, p_group, me, left(btrim(p_body), 500)) returning id into v_id;
  who := operator_name(me);
  if p_kind = 'party' then select name into where_to from parties where id = p_group;
  else select name into where_to from guilds where id = p_group; end if;
  for u in select x from group_member_ids(p_kind, p_group) x where x <> me and not is_blocked_pair(x) loop
    perform notify_operator(u, 'DM', who || ' in ' || coalesce(where_to, 'your ' || p_kind), btrim(p_body),
      case p_kind when 'party' then '/party' else '/guild' end, 'gchat:' || p_group, interval '5 minutes');
  end loop;
  return v_id;
end $$;
revoke all on function public.send_group_message(text, uuid, text) from public, anon;
grant execute on function public.send_group_message(text, uuid, text) to authenticated;

-- Team goals: a shared total a party or guild adds to --------------------------
create table public.group_goals (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('party', 'guild')),
  group_id uuid not null,
  title text not null check (char_length(title) between 1 and 80),
  target numeric not null check (target > 0 and target <= 10000000),
  unit text not null default '' check (char_length(unit) <= 20),
  total numeric not null default 0,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index group_goals_group on public.group_goals (group_id);
alter table public.group_goals enable row level security;
revoke all on public.group_goals from anon, authenticated;
grant select, delete on public.group_goals to authenticated;
grant all on public.group_goals to service_role;
create policy "Members read" on public.group_goals for select to authenticated using (public.in_group(kind, group_id));
create policy "Creator deletes" on public.group_goals for delete to authenticated using (auth.uid() = created_by);

create or replace function public.add_group_goal(p_kind text, p_group uuid, p_title text, p_target numeric, p_unit text default '')
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not in_group(p_kind, p_group) then raise exception 'You are not in that group'; end if;
  if coalesce(btrim(p_title), '') = '' then raise exception 'Name the goal'; end if;
  if (select count(*) from group_goals where group_id = p_group and total < target) >= 5 then
    raise exception 'Finish one of the 5 open goals first';
  end if;
  insert into group_goals (kind, group_id, title, target, unit, created_by)
  values (p_kind, p_group, left(btrim(p_title), 80), p_target, left(btrim(coalesce(p_unit, '')), 20), me);
end $$;

create or replace function public.add_to_group_goal(p_goal uuid, p_amount numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g group_goals%rowtype; v_total numeric; u uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select * into g from group_goals where id = p_goal for update;
  if g.id is null or not in_group(g.kind, g.group_id) then raise exception 'That goal is not open to you'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then raise exception 'Enter an amount above zero'; end if;
  update group_goals set total = total + p_amount where id = g.id returning total into v_total;
  if g.total < g.target and v_total >= g.target then
    for u in select x from group_member_ids(g.kind, g.group_id) x loop
      perform notify_operator(u, 'MISSION', 'Team goal reached', g.title,
        case g.kind when 'party' then '/party' else '/guild' end, 'team-goal:' || g.id);
    end loop;
  end if;
  return v_total;
end $$;
revoke all on function public.add_group_goal(text, uuid, text, numeric, text), public.add_to_group_goal(uuid, numeric) from public, anon;
grant execute on function public.add_group_goal(text, uuid, text, numeric, text), public.add_to_group_goal(uuid, numeric) to authenticated;

-- A disbanded party or guild takes its chat and goals with it.
create or replace function public.clear_group_extras()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from group_messages where group_id = old.id;
  delete from group_goals where group_id = old.id;
  return old;
end $$;
create trigger trg_party_extras after delete on public.parties for each row execute function public.clear_group_extras();
create trigger trg_guild_extras after delete on public.guilds for each row execute function public.clear_group_extras();

-- Battle chips: earned from things really done, loaded into a spar -------------
create table public.navi_chips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('cannon', 'focus', 'guard', 'blade')),
  bonus int not null,
  source text not null,
  spar_id uuid references public.navi_spars(id) on delete set null,
  used boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, source)
);
create unique index navi_chips_one_per_spar on public.navi_chips (user_id, spar_id) where spar_id is not null;
alter table public.navi_chips enable row level security;
revoke all on public.navi_chips from anon, authenticated;
grant select on public.navi_chips to authenticated;
grant all on public.navi_chips to service_role;
create policy "Own read" on public.navi_chips for select to authenticated using (auth.uid() = user_id);

create or replace function public.earn_chip()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_row jsonb := to_jsonb(new); v_kind text; v_bonus int; v_source text; v_user uuid := new.user_id;
begin
  begin
    if tg_table_name = 'daily_clears' then
      v_kind := 'cannon'; v_bonus := 30; v_source := 'clear:' || (v_row->>'day');
    elsif tg_table_name = 'quest_proofs' then
      if v_row->>'verified' is distinct from 'true' then return new; end if;
      v_kind := 'focus'; v_bonus := 40; v_source := 'proof:' || (v_row->>'quest_id');
    elsif tg_table_name = 'streak_milestones' then
      v_kind := 'guard'; v_bonus := 50; v_source := 'streak:' || (v_row->>'days');
    else
      v_kind := 'blade'; v_bonus := 60; v_source := 'raid:' || (v_row->>'week');
    end if;
    if exists (select 1 from profiles where id = v_user) and (select count(*) from navi_chips where user_id = v_user and not used) < 20 then
      insert into navi_chips (user_id, kind, bonus, source) values (v_user, v_kind, v_bonus, v_source)
      on conflict (user_id, source) do nothing;
    end if;
  exception when others then
    raise warning 'chip failed: %', sqlerrm;  -- never block the thing that earned it
  end;
  return new;
end $$;
revoke all on function public.earn_chip() from public, anon, authenticated;
create trigger trg_chip_clear after insert on public.daily_clears for each row execute function public.earn_chip();
create trigger trg_chip_proof after insert or update of verified on public.quest_proofs for each row execute function public.earn_chip();
create trigger trg_chip_streak after insert on public.streak_milestones for each row execute function public.earn_chip();
create trigger trg_chip_raid after insert on public.raid_claims for each row execute function public.earn_chip();

create or replace function public.load_chip(p_spar uuid, p_chip uuid)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform 1 from navi_spars where id = p_spar and me in (challenger, opponent)
    and status in ('pending', 'active') and (ends_at is null or ends_at > now()) for update;
  if not found then raise exception 'That match is no longer open'; end if;
  if exists (select 1 from navi_chips where user_id = me and spar_id = p_spar) then raise exception 'One chip per match'; end if;
  update navi_chips set spar_id = p_spar where id = p_chip and user_id = me and not used and spar_id is null;
  if not found then raise exception 'That chip is already in use'; end if;
  return 'loaded';
end $$;
revoke all on function public.load_chip(uuid, uuid) from public, anon;
grant execute on function public.load_chip(uuid, uuid) to authenticated;

-- A declined match gives the chip back.
create or replace function public.release_chips()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update navi_chips set spar_id = null where spar_id = new.id and not used;
  return new;
end $$;
create trigger trg_spar_declined after update of status on public.navi_spars
  for each row when (new.status = 'declined') execute function public.release_chips();

-- Same as before, plus the chip: it adds its bonus only if that side earned XP in the match.
create or replace function public.settle_spars(_uid uuid default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare s navi_spars%rowtype; a int; b int; w uuid; u uuid;
begin
  for s in select * from navi_spars where status = 'active' and (_uid is null or _uid in (challenger, opponent)) for update skip locked loop
    a := spar_xp_between(s.challenger, s.starts_at, s.ends_at);
    b := spar_xp_between(s.opponent, s.starts_at, s.ends_at);
    if a > 0 then a := a + coalesce((select bonus from navi_chips where user_id = s.challenger and spar_id = s.id), 0); end if;
    if b > 0 then b := b + coalesce((select bonus from navi_chips where user_id = s.opponent and spar_id = s.id), 0); end if;
    if s.ends_at > now() then
      update navi_spars set challenger_score = a, opponent_score = b where id = s.id;
    else
      w := case when a > b then s.challenger when b > a then s.opponent else null end;
      update navi_spars set challenger_score = a, opponent_score = b, winner = w, status = 'done' where id = s.id;
      update navi_chips set used = true where spar_id = s.id;
      foreach u in array array[s.challenger, s.opponent] loop
        perform notify_operator(u, 'NAVI', case when w is null then 'Spar ended in a draw' when w = u then 'Your NAVI won the spar' else 'Your NAVI lost the spar' end,
          'Final score ' || case when u = s.challenger then a || ' to ' || b else b || ' to ' || a end || '.', '/net', 'spar-done:' || s.id);
        perform log_navi_event(u, 'spar', case when w is null then 'drew a spar' when w = u then 'won a spar' else 'lost a spar' end);
      end loop;
    end if;
  end loop;
end; $$;

-- Triggers: "warn me if ..." ---------------------------------------------------
create table public.navi_triggers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('budget', 'habits_left', 'streak_risk', 'low_sleep')),
  category text,
  threshold numeric,
  hour int check (hour between 0 and 23),
  last_fired date,
  created_at timestamptz not null default now()
);
create unique index navi_triggers_one on public.navi_triggers (user_id, kind, coalesce(category, ''));
alter table public.navi_triggers enable row level security;
revoke all on public.navi_triggers from anon, authenticated;
grant select, delete on public.navi_triggers to authenticated;
grant all on public.navi_triggers to service_role;
create policy "Own read" on public.navi_triggers for select to authenticated using (auth.uid() = user_id);
create policy "Own delete" on public.navi_triggers for delete to authenticated using (auth.uid() = user_id);

create or replace function public.add_trigger(p_kind text, p_threshold numeric default null, p_category text default null, p_hour int default null)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_cat text; v_th numeric; v_hour int; v_text text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_kind = 'budget' then
    v_cat := nullif(left(lower(btrim(coalesce(p_category, ''))), 40), '');
    if v_cat in ('all', 'total') then v_cat := null; end if;
    v_th := coalesce(p_threshold, 100);
    if v_th < 10 or v_th > 200 then raise exception 'Pick a percent from 10 to 200'; end if;
    if not exists (select 1 from money_budgets where user_id = me and (v_cat is null or category = v_cat)) then
      raise exception 'Set a budget first, then I can watch it';
    end if;
    v_text := 'when ' || coalesce(v_cat, 'your total') || ' spending reaches ' || v_th || '% of budget';
  elsif p_kind in ('habits_left', 'streak_risk') then
    v_hour := coalesce(p_hour, 20);
    if v_hour < 0 or v_hour > 23 then raise exception 'Pick an hour from 0 to 23'; end if;
    v_text := case p_kind when 'habits_left' then 'if habits are still open' else 'if your streak is at risk' end || ' at ' || v_hour || ':00';
  elsif p_kind = 'low_sleep' then
    v_th := coalesce(p_threshold, 6);
    if v_th < 1 or v_th > 14 then raise exception 'Pick from 1 to 14 hours'; end if;
    v_text := 'if you log under ' || v_th || ' hours of sleep';
  else
    raise exception 'I can watch budgets, habits, your streak or sleep';
  end if;
  if (select count(*) from navi_triggers where user_id = me) >= 10
     and not exists (select 1 from navi_triggers where user_id = me and kind = p_kind and coalesce(category, '') = coalesce(v_cat, '')) then
    raise exception 'You can have 10 triggers';
  end if;
  insert into navi_triggers (user_id, kind, category, threshold, hour) values (me, p_kind, v_cat, v_th, v_hour)
  on conflict (user_id, kind, (coalesce(category, ''))) do update set threshold = excluded.threshold, hour = excluded.hour, last_fired = null;
  return v_text;
end $$;
revoke all on function public.add_trigger(text, numeric, text, int) from public, anon;
grant execute on function public.add_trigger(text, numeric, text, int) to authenticated;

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
end $$;
revoke all on function public.run_triggers() from public, anon, authenticated;

create or replace function public.send_due_reminders()
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  for r in update public.reminders set sent_at = now() where id in (
      select id from public.reminders where sent_at is null and due_at <= now() order by due_at limit 200 for update skip locked)
    returning * loop
    perform public.notify_operator(r.user_id, 'REMINDER', 'Reminder', r.text, '/notifications', 'reminder:' || r.id);
  end loop;
  -- Close finished spars and check triggers on the same tick, so no new schedule is needed.
  begin
    perform public.settle_spars();
  exception when others then
    raise warning 'spar settle failed: %', sqlerrm;
  end;
  begin
    perform public.evening_checkins();
  exception when others then
    raise warning 'evening check-in failed: %', sqlerrm;
  end;
  begin
    perform public.run_triggers();
  exception when others then
    raise warning 'triggers failed: %', sqlerrm;
  end;
end;
$$;
