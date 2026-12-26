-- Game loop and assistant. Apply through Lovable.

-- 1. New data ---------------------------------------------------------------------
alter table public.profiles add column if not exists timezone text;
alter table public.profiles add column if not exists streak_last_date date;
alter table public.quests add column if not exists source text;

create table public.xp_ledger (
  user_id uuid not null, day date not null,
  xp integer not null default 0, game_xp integer not null default 0, quest_rewards integer not null default 0,
  primary key (user_id, day)
);
grant select on public.xp_ledger to authenticated;
grant all on public.xp_ledger to service_role;
alter table public.xp_ledger enable row level security;
create policy "Own xp ledger" on public.xp_ledger for select to authenticated using (auth.uid() = user_id);

-- One row per thing already done today, so nothing repeats.
create table public.rhythm_log (
  user_id uuid not null, day date not null, kind text not null,
  primary key (user_id, day, kind)
);
grant all on public.rhythm_log to service_role;
alter table public.rhythm_log enable row level security;

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  text text not null check (char_length(btrim(text)) between 1 and 160),
  due_at timestamptz not null,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.reminders (due_at) where sent_at is null;
grant select, delete on public.reminders to authenticated;
grant all on public.reminders to service_role;
alter table public.reminders enable row level security;
create policy "Own reminders" on public.reminders for select to authenticated using (auth.uid() = user_id);
create policy "Delete own reminders" on public.reminders for delete to authenticated using (auth.uid() = user_id);

-- 2. Each operator's own day -------------------------------------------------------
create or replace function public.operator_tz(_user uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce((select z.name from public.profiles p join pg_timezone_names z on z.name = p.timezone where p.id = _user), 'America/New_York');
$$;
create or replace function public.operator_today(_user uuid)
returns date language sql stable security definer set search_path to 'public' as $$
  select (now() at time zone public.operator_tz(_user))::date;
$$;

-- 3. Fair XP: boosts apply, and there is a daily ceiling -----------------------------
create or replace function public.award_xp(_amount integer, _user_id uuid default null::uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_user_id uuid; new_total integer; op_xp integer; op_level integer;
  v_day date; v_used integer; v_grant integer; v_mult numeric;
begin
  if auth.role() = 'service_role' and _user_id is not null then v_user_id := _user_id;
  else v_user_id := auth.uid(); end if;
  if v_user_id is null then raise exception 'Not authenticated'; end if;
  if _amount is null or _amount = 0 then
    select xp_total into new_total from public.profiles where id = v_user_id;
    return coalesce(new_total, 0);
  end if;
  if _amount < 0 or _amount > 200 then raise exception 'XP award out of allowed range (0-200)'; end if;

  select greatest(coalesce(max(modifier_value), 100), 100) / 100.0 into v_mult from public.buffs
    where user_id = v_user_id and stat_affected = 'xp_multiplier' and expires_at > now();
  v_day := public.operator_today(v_user_id);
  insert into public.xp_ledger (user_id, day) values (v_user_id, v_day) on conflict do nothing;
  select xp into v_used from public.xp_ledger where user_id = v_user_id and day = v_day for update;
  -- 1000 base XP a day, more while a boost is running.
  v_grant := greatest(least(round(_amount * v_mult)::integer, round(1000 * v_mult)::integer - v_used), 0);

  select operator_xp, operator_level, xp_total into op_xp, op_level, new_total from public.profiles where id = v_user_id;
  if v_grant = 0 then return coalesce(new_total, 0); end if;
  update public.xp_ledger set xp = xp + v_grant where user_id = v_user_id and day = v_day;
  op_xp := coalesce(op_xp, 0) + v_grant;
  op_level := coalesce(op_level, 1);
  while op_xp >= (op_level + 1) * 500 loop
    op_xp := op_xp - (op_level + 1) * 500;
    op_level := op_level + 1;
  end loop;
  perform set_config('app.bypass_economy_guard', 'on', true);
  update public.profiles set
    xp_total = coalesce(xp_total, 0) + v_grant, operator_xp = op_xp, operator_level = op_level,
    navi_level = public.navi_level_from_xp(coalesce(xp_total, 0) + v_grant)
    where id = v_user_id returning xp_total into new_total;
  perform set_config('app.bypass_economy_guard', '', true);
  return coalesce(new_total, 0);
end;
$$;

-- Coins for finishing quests stop after 20 a day, so self-made quests can't print money.
create or replace function public.complete_quest(p_quest_id uuid, p_user_id uuid default null::uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_user_id uuid; v_quest record; v_skill record; v_prof record;
  v_codex_map jsonb := '{"Daily":10,"Weekly":30,"Main":50,"Side":20,"Minor":5,"Epic":100}'::jsonb;
  v_cali_map  jsonb := '{"Daily":2,"Weekly":8,"Main":12,"Side":5,"Minor":1,"Epic":25}'::jsonb;
  v_skill_xp integer; v_skill_level integer; v_day date; v_rewarded integer;
begin
  if auth.role() = 'service_role' and p_user_id is not null then v_user_id := p_user_id;
  else v_user_id := auth.uid(); end if;
  if v_user_id is null then raise exception 'Not authenticated'; end if;

  update public.quests set completed = true, progress = total
    where id = p_quest_id and user_id = v_user_id and completed = false
    returning * into v_quest;
  if v_quest is null then raise exception 'Quest not found or already completed'; end if;

  perform public.award_xp(least(greatest(coalesce(v_quest.xp_reward, 0), 0), 200), v_user_id);

  v_day := public.operator_today(v_user_id);
  insert into public.xp_ledger (user_id, day) values (v_user_id, v_day) on conflict do nothing;
  update public.xp_ledger set quest_rewards = quest_rewards + 1
    where user_id = v_user_id and day = v_day returning quest_rewards into v_rewarded;

  perform set_config('app.bypass_economy_guard', 'on', true);
  update public.profiles set
    codex_points = coalesce(codex_points, 0) + case when v_rewarded <= 20 then coalesce((v_codex_map ->> coalesce(v_quest.type, 'Daily'))::integer, 10) else 0 end,
    cali_coins = coalesce(cali_coins, 0) + case when v_rewarded <= 20 then coalesce((v_cali_map ->> coalesce(v_quest.type, 'Daily'))::integer, 2) else 0 end,
    quests_completed = coalesce(quests_completed, 0) + 1
    where id = v_user_id;
  perform set_config('app.bypass_economy_guard', '', true);

  if v_quest.linked_skill_id is not null then
    select * into v_skill from public.skills where id = v_quest.linked_skill_id and user_id = v_user_id;
    if v_skill is not null then
      v_skill_xp := coalesce(v_skill.xp, 0) + 25;
      v_skill_level := coalesce(v_skill.level, 1);
      while v_skill_level < coalesce(v_skill.max_level, 10) and v_skill_xp >= v_skill_level * 100 loop
        v_skill_xp := v_skill_xp - v_skill_level * 100;
        v_skill_level := v_skill_level + 1;
      end loop;
      update public.skills set level = v_skill_level, xp = v_skill_xp where id = v_quest.linked_skill_id;
    end if;
  end if;

  insert into public.activity_log (user_id, event_type, description, xp_amount)
    values (v_user_id, 'quest_completed', 'Quest completed: ' || v_quest.name, coalesce(v_quest.xp_reward, 0));
  select display_name, navi_name, character_class, mbti_type, operator_level into v_prof
    from public.profiles where id = v_user_id;
  insert into public.operator_feed
    (operator_id, display_name, navi_name, character_class, mbti_type, operator_level, content_type, content, metadata, likes, is_public)
    values (v_user_id, v_prof.display_name, v_prof.navi_name, v_prof.character_class, v_prof.mbti_type, v_prof.operator_level,
      'QUEST_COMPLETE', coalesce(v_prof.display_name, 'Operator') || ' completed the quest: ' || v_quest.name,
      jsonb_build_object('quest_name', v_quest.name, 'quest_type', v_quest.type, 'xp_earned', v_quest.xp_reward), '[]'::jsonb, true);
end;
$$;

-- Mini games now pay the XP they show, up to 100 a day.
create or replace function public.pay_mini_game()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_day date; v_used integer; v_xp integer;
begin
  begin
    v_xp := case new.game_id
      when 'reflex' then greatest(5, new.score) when 'cipher' then new.score * 3
      when 'defense' then new.score * 7 else new.score end;
    v_xp := least(greatest(coalesce(v_xp, 0), 0), 50);
    v_day := public.operator_today(new.user_id);
    insert into public.xp_ledger (user_id, day) values (new.user_id, v_day) on conflict do nothing;
    select game_xp into v_used from public.xp_ledger where user_id = new.user_id and day = v_day for update;
    v_xp := least(v_xp, 100 - v_used);
    if v_xp > 0 then
      update public.xp_ledger set game_xp = game_xp + v_xp where user_id = new.user_id and day = v_day;
      perform public.award_xp(v_xp, new.user_id);
    end if;
  exception when others then raise warning 'mini game pay failed: %', sqlerrm;
  end;
  return new;
end;
$$;
create trigger trg_pay_mini_game after insert on public.mini_game_scores for each row execute function public.pay_mini_game();

-- 4. Streaks and bond grow from what you actually do ---------------------------------
create or replace function public.bump_streak(_user uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare p record; v_day date; v_streak integer; v_freeze integer;
begin
  v_day := public.operator_today(_user);
  select current_streak, longest_streak, streak_last_date, streak_freeze_count into p from public.profiles where id = _user for update;
  if not found or p.streak_last_date = v_day then return; end if;
  v_freeze := coalesce(p.streak_freeze_count, 0);
  if p.streak_last_date = v_day - 1 then v_streak := coalesce(p.current_streak, 0) + 1;
  elsif p.streak_last_date = v_day - 2 and v_freeze > 0 then v_streak := coalesce(p.current_streak, 0) + 1; v_freeze := v_freeze - 1;
  else v_streak := 1; end if;
  perform set_config('app.bypass_economy_guard', 'on', true);
  update public.profiles set current_streak = v_streak, longest_streak = greatest(coalesce(longest_streak, 0), v_streak),
    streak_last_date = v_day, streak_freeze_count = v_freeze where id = _user;
  perform set_config('app.bypass_economy_guard', '', true);
end;
$$;

-- +1 to one bond stat, at most once a day for each.
create or replace function public.bump_bond(_user uuid, _stat text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.rhythm_log (user_id, day, kind) values (_user, public.operator_today(_user), 'bond:' || _stat) on conflict do nothing;
  if not found then return; end if;
  perform set_config('app.bypass_economy_guard', 'on', true);
  update public.profiles set
    bond_affection = case when _stat = 'affection' then least(coalesce(bond_affection, 50) + 1, 100) else bond_affection end,
    bond_trust     = case when _stat = 'trust'     then least(coalesce(bond_trust, 50) + 1, 100)     else bond_trust end,
    bond_loyalty   = case when _stat = 'loyalty'   then least(coalesce(bond_loyalty, 50) + 1, 100)   else bond_loyalty end
    where id = _user;
  perform set_config('app.bypass_economy_guard', '', true);
end;
$$;

create or replace function public.grow_from_activity()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    if tg_table_name = 'quests' then
      perform public.bump_streak(new.user_id); perform public.bump_bond(new.user_id, 'loyalty');
    elsif tg_table_name = 'journal_entries' then
      perform public.bump_bond(new.user_id, 'trust');
    elsif tg_table_name = 'profiles' then
      perform public.bump_bond(new.id, 'affection');
    end if;
  exception when others then raise warning 'growth failed: %', sqlerrm;
  end;
  return new;
end;
$$;
create trigger trg_grow after update of completed on public.quests for each row
  when (new.completed and not old.completed) execute function public.grow_from_activity();
create trigger trg_grow after insert on public.journal_entries for each row execute function public.grow_from_activity();
create trigger trg_grow after update of last_active on public.profiles for each row
  when (new.last_active is distinct from old.last_active) execute function public.grow_from_activity();

create or replace function public.reset_broken_streaks()
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform set_config('app.bypass_economy_guard', 'on', true);
  update public.profiles p set current_streak = 0 where current_streak > 0 and streak_last_date is not null
    and streak_last_date < public.operator_today(p.id) - 1 - (case when coalesce(streak_freeze_count, 0) > 0 then 1 else 0 end);
  perform set_config('app.bypass_economy_guard', '', true);
end;
$$;

-- 5. Locks on the things that are now earned ------------------------------------------
create or replace function public.protect_earned_columns()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.role() = 'authenticated' and current_setting('app.bypass_economy_guard', true) is distinct from 'on'
     and not public.is_admin(auth.uid()) then
    if new.current_streak is distinct from old.current_streak or new.longest_streak is distinct from old.longest_streak
       or new.streak_last_date is distinct from old.streak_last_date
       or new.bond_affection is distinct from old.bond_affection or new.bond_trust is distinct from old.bond_trust
       or new.bond_loyalty is distinct from old.bond_loyalty or new.daily_message_count is distinct from old.daily_message_count
       or new.message_count_reset_date is distinct from old.message_count_reset_date then
      raise exception 'Streak, bond and usage counts are earned automatically';
    end if;
  end if;
  return new;
end;
$$;
create trigger protect_earned_columns_trigger before update on public.profiles for each row execute function public.protect_earned_columns();

-- Boosts come from the shop, and Navi's daily missions come from the server.
create or replace function public.protect_server_rows()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_client boolean := coalesce(auth.role() = 'authenticated', false) and current_setting('app.bypass_economy_guard', true) is distinct from 'on';
begin
  if not v_client then return new; end if;
  if tg_table_name = 'buffs' then
    if new.stat_affected in ('xp_multiplier', 'quest_slots', 'skin_trial') then raise exception 'That boost can only come from the shop'; end if;
  elsif tg_table_name = 'quests' then
    if new.source is not null and (tg_op = 'INSERT' or new.source is distinct from old.source) then new.source := null; end if;
  elsif tg_table_name = 'operator_feed' and new.content_type = 'CHALLENGE' then
    if tg_op = 'UPDATE' then raise exception 'Challenges are scored by the server'; end if;
    new.metadata := (new.metadata - 'winner_id' - 'base_challenger' - 'base_challenged' - 'started_at') || '{"status":"pending"}'::jsonb;
  end if;
  return new;
end;
$$;
create trigger protect_server_rows_trigger before insert or update on public.buffs for each row execute function public.protect_server_rows();
create trigger protect_server_rows_trigger before insert or update on public.quests for each row execute function public.protect_server_rows();
create trigger protect_server_rows_trigger before insert or update on public.operator_feed for each row execute function public.protect_server_rows();

-- Navi's daily missions don't use up the free plan's three quest slots.
create or replace function public.enforce_quest_limit()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare _active_count integer; _bonus_slots integer; _limit integer;
begin
  if new.source = 'navi_daily' or public.has_full_navi_access(new.user_id) then return new; end if;
  select count(*) into _active_count from public.quests
    where user_id = new.user_id and completed = false and source is distinct from 'navi_daily';
  select coalesce(sum(modifier_value), 0) into _bonus_slots from public.buffs
    where user_id = new.user_id and stat_affected = 'quest_slots' and expires_at > now();
  _limit := 3 + _bonus_slots;
  if _active_count >= _limit then
    raise exception 'Active quest limit reached (% of %). Upgrade to Core or buy a Quest Slot for more.', _active_count, _limit;
  end if;
  return new;
end;
$$;

-- 6. Challenges are scored and finished ------------------------------------------------
create or replace function public.challenge_stat(_user uuid, _type text)
returns integer language sql stable security definer set search_path to 'public' as $$
  select case _type when 'xp_race' then coalesce(xp_total, 0) when 'quest_count' then coalesce(quests_completed, 0)
    else coalesce(current_streak, 0) end from public.profiles where id = _user;
$$;

create or replace function public.respond_to_challenge(p_post_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_post public.operator_feed; v_type text; v_extra jsonb := '{}'::jsonb;
begin
  select * into v_post from public.operator_feed where id = p_post_id for update;
  if v_post.id is null or v_post.content_type <> 'CHALLENGE'
     or v_post.metadata->>'challenged_id' is distinct from auth.uid()::text
     or v_post.metadata->>'status' is distinct from 'pending' then
    raise exception 'No pending challenge for you';
  end if;
  v_type := v_post.metadata->>'type';
  if p_accept then
    v_extra := jsonb_build_object('started_at', now(),
      'ends_at', now() + make_interval(days => least(greatest(coalesce((v_post.metadata->>'duration_days')::integer, 7), 1), 30)),
      'base_challenger', case when v_type = 'streak_battle' then 0 else public.challenge_stat(v_post.operator_id, v_type) end,
      'base_challenged', case when v_type = 'streak_battle' then 0 else public.challenge_stat(auth.uid(), v_type) end);
  end if;
  perform set_config('app.bypass_economy_guard', 'on', true);
  update public.operator_feed
    set metadata = metadata || v_extra || jsonb_build_object('status', case when p_accept then 'active' else 'declined' end)
    where id = p_post_id;
  perform set_config('app.bypass_economy_guard', '', true);
  perform public.notify_operator(v_post.operator_id, 'CHALLENGE',
    public.operator_name(auth.uid()) || case when p_accept then ' accepted your challenge' else ' declined your challenge' end,
    v_post.content, '/challenges', 'challenge-answer:' || p_post_id);
end;
$$;

create or replace function public.challenge_scores(p_post_id uuid)
returns table(challenger integer, challenged integer) language sql stable security definer set search_path to 'public' as $$
  select
    greatest(public.challenge_stat(f.operator_id, f.metadata->>'type') - (f.metadata->>'base_challenger')::integer, 0),
    greatest(public.challenge_stat((f.metadata->>'challenged_id')::uuid, f.metadata->>'type') - (f.metadata->>'base_challenged')::integer, 0)
  from public.operator_feed f
  where f.id = p_post_id and f.content_type = 'CHALLENGE' and f.metadata ? 'base_challenger'
    and (auth.role() = 'service_role' or auth.uid()::text in (f.operator_id::text, f.metadata->>'challenged_id'));
$$;

create or replace function public.finish_challenges()
returns void language plpgsql security definer set search_path to 'public' as $$
declare f record; a integer; b integer; v_target integer; v_winner uuid; v_other uuid; v_line text;
begin
  for f in select * from public.operator_feed where content_type = 'CHALLENGE' and metadata->>'status' = 'active'
           and metadata ? 'base_challenger' for update skip locked loop
    begin
      v_other := (f.metadata->>'challenged_id')::uuid;
      a := greatest(public.challenge_stat(f.operator_id, f.metadata->>'type') - (f.metadata->>'base_challenger')::integer, 0);
      b := greatest(public.challenge_stat(v_other, f.metadata->>'type') - (f.metadata->>'base_challenged')::integer, 0);
      v_target := coalesce((f.metadata->>'target')::integer, 2147483647);
      continue when a < v_target and b < v_target and (f.metadata->>'ends_at')::timestamptz > now();
      v_winner := case when a > b then f.operator_id when b > a then v_other end;
      perform set_config('app.bypass_economy_guard', 'on', true);
      update public.operator_feed set metadata = metadata || jsonb_build_object('status', 'completed', 'winner_id', v_winner,
        'score_challenger', a, 'score_challenged', b) where id = f.id;
      if v_winner is not null then
        -- One paid win a day, so two accounts can't farm it.
        insert into public.rhythm_log (user_id, day, kind) values (v_winner, public.operator_today(v_winner), 'challenge-win') on conflict do nothing;
        if found then update public.profiles set codex_points = coalesce(codex_points, 0) + 50 where id = v_winner; end if;
      end if;
      perform set_config('app.bypass_economy_guard', '', true);
      v_line := case when v_winner is null then 'It ended in a draw.' else public.operator_name(v_winner) || ' won.' end;
      perform public.notify_operator(f.operator_id, 'CHALLENGE', 'Challenge finished', v_line, '/challenges', 'challenge-done:' || f.id);
      perform public.notify_operator(v_other, 'CHALLENGE', 'Challenge finished', v_line, '/challenges', 'challenge-done:' || f.id);
    exception when others then raise warning 'challenge % failed: %', f.id, sqlerrm;
    end;
  end loop;
end;
$$;

-- 7. Reminders --------------------------------------------------------------------------
-- p_when is the operator's local time, such as 2026-12-27T17:00.
create or replace function public.add_reminder(p_text text, p_when text, p_user_id uuid default null)
returns timestamptz language plpgsql security definer set search_path to 'public' as $$
declare v_user uuid; v_due timestamptz;
begin
  if auth.role() = 'service_role' and p_user_id is not null then v_user := p_user_id; else v_user := auth.uid(); end if;
  if v_user is null then raise exception 'Not authenticated'; end if;
  v_due := case when p_when ~ '(Z|[+-]\d\d:?\d\d)$' then p_when::timestamptz
    else p_when::timestamp at time zone public.operator_tz(v_user) end;
  if v_due < now() - interval '1 minute' then raise exception 'That time has already passed'; end if;
  if (select count(*) from public.reminders where user_id = v_user and sent_at is null) >= 50 then raise exception 'Too many open reminders'; end if;
  insert into public.reminders (user_id, text, due_at) values (v_user, left(btrim(p_text), 160), v_due);
  return v_due;
end;
$$;

create or replace function public.send_due_reminders()
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  for r in update public.reminders set sent_at = now() where id in (
      select id from public.reminders where sent_at is null and due_at <= now() order by due_at limit 200 for update skip locked)
    returning * loop
    perform public.notify_operator(r.user_id, 'REMINDER', 'Reminder', r.text, '/notifications', 'reminder:' || r.id);
  end loop;
end;
$$;

-- 8. Who is due a morning plan or weekly recap. Claims them so each happens once. --------
create or replace function public.claim_rhythm()
returns table(user_id uuid, kind text) language sql security definer set search_path to 'public' as $$
  with due as (
    select p.id, public.operator_today(p.id) as day, (now() at time zone public.operator_tz(p.id)) as local, p.notification_settings as s
    from public.profiles p
    where p.onboarding_done
      and (p.created_at > now() - interval '14 days' or p.last_active > now() - interval '14 days'
        or exists (select 1 from public.activity_log a where a.user_id = p.id and a.created_at > now() - interval '14 days'))
  ), wanted as (
    select id, day, 'morning'::text as kind from due
      where extract(hour from local) between 7 and 11 and coalesce(s->>'questReminders', 'true') <> 'false'
    union all
    select id, day, 'recap' from due
      where extract(isodow from local) = 7 and extract(hour from local) between 17 and 21 and coalesce(s->>'dailySummary', 'true') <> 'false'
  )
  insert into public.rhythm_log (user_id, day, kind)
    select w.id, w.day, w.kind from wanted w
    where not exists (select 1 from public.rhythm_log l where l.user_id = w.id and l.day = w.day and l.kind = w.kind)
    limit 40
  on conflict do nothing
  returning rhythm_log.user_id, rhythm_log.kind;
$$;

revoke execute on function public.operator_tz(uuid), public.operator_today(uuid), public.bump_streak(uuid), public.bump_bond(uuid, text),
  public.reset_broken_streaks(), public.challenge_stat(uuid, text), public.finish_challenges(), public.send_due_reminders(),
  public.claim_rhythm() from public, anon, authenticated;
grant execute on function public.operator_tz(uuid), public.operator_today(uuid), public.claim_rhythm() to service_role;
revoke execute on function public.add_reminder(text, text, uuid), public.challenge_scores(uuid) from public, anon;
grant execute on function public.add_reminder(text, text, uuid), public.challenge_scores(uuid) to authenticated, service_role;
revoke execute on function public.award_xp(integer, uuid), public.complete_quest(uuid, uuid) from anon;
revoke execute on function public.consume_message_credit() from public, anon, authenticated;

-- 9. Schedules (no secrets: the functions only do what is already due) -------------------
select cron.schedule('navi-reminders', '* * * * *', 'select public.send_due_reminders()');
select cron.schedule('navi-challenges-streaks', '5 * * * *', 'select public.finish_challenges(); select public.reset_broken_streaks()');
select cron.schedule('navi-rhythm', '10 * * * *', $cron$
  select net.http_post(url := 'https://fjkkcrmhptrzobajjsqg.supabase.co/functions/v1/navi-rhythm',
    headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 60000)
$cron$);
