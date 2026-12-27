-- Error logging, AI use limits, admin stats, quick capture, evening check-in, comeback quests,
-- boss gear, weekly leagues and class abilities.

-- ---------- Error log ----------
create table public.client_errors (
  id bigint generated always as identity primary key,
  user_id uuid,
  message text not null,
  stack text,
  path text,
  at timestamptz not null default now()
);
create index on public.client_errors (at);
grant all on public.client_errors to service_role;
alter table public.client_errors enable row level security;

create or replace function public.log_client_error(p_message text, p_stack text default null, p_path text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if coalesce(trim(p_message), '') = '' then return; end if;
  if (select count(*) from client_errors where user_id is not distinct from me and at > now() - interval '1 day')
     >= (case when me is null then 200 else 30 end) then return; end if;
  delete from client_errors where at < now() - interval '30 days';
  insert into client_errors (user_id, message, stack, path)
    values (me, left(p_message, 500), left(p_stack, 2000), left(split_part(split_part(coalesce(p_path, ''), '?', 1), '#', 1), 200));
end; $$;
revoke all on function public.log_client_error(text, text, text) from public;
grant execute on function public.log_client_error(text, text, text) to anon, authenticated, service_role;

-- ---------- AI use ----------
create table public.ai_usage (
  user_id uuid not null,
  day date not null,
  fn text not null,
  calls integer not null default 0,
  primary key (user_id, day, fn)
);
grant all on public.ai_usage to service_role;
alter table public.ai_usage enable row level security;

create table public.ai_tokens (
  day date not null,
  model text not null,
  calls integer not null default 0,
  tokens_in bigint not null default 0,
  tokens_out bigint not null default 0,
  primary key (day, model)
);
grant all on public.ai_tokens to service_role;
alter table public.ai_tokens enable row level security;

-- Counts one request and says whether the person is still within today's allowance.
create or replace function public.use_ai(p_user uuid, p_fn text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v_used integer; v_cap integer;
begin
  select case when public.is_admin(p_user) then 1000000
    else case coalesce(subscription_tier, 'free') when 'elite' then 600 when 'core' then 250 else 80 end end
    into v_cap from profiles where id = p_user;
  select coalesce(sum(calls), 0) into v_used from ai_usage where user_id = p_user and day = current_date;
  if v_used >= coalesce(v_cap, 80) then return false; end if;
  insert into ai_usage (user_id, day, fn, calls) values (p_user, current_date, left(p_fn, 40), 1)
    on conflict (user_id, day, fn) do update set calls = ai_usage.calls + 1;
  return true;
end; $$;

create or replace function public.log_ai_tokens(p_model text, p_in bigint, p_out bigint)
returns void language sql security definer set search_path to 'public' as $$
  insert into ai_tokens (day, model, calls, tokens_in, tokens_out) values (current_date, left(p_model, 60), 1, greatest(p_in, 0), greatest(p_out, 0))
  on conflict (day, model) do update set calls = ai_tokens.calls + 1,
    tokens_in = ai_tokens.tokens_in + excluded.tokens_in, tokens_out = ai_tokens.tokens_out + excluded.tokens_out;
$$;
revoke all on function public.use_ai(uuid, text), public.log_ai_tokens(text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.use_ai(uuid, text), public.log_ai_tokens(text, bigint, bigint) to service_role;

-- ---------- Admin view ----------
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'users', (select count(*) from profiles),
    'active_1d', (select count(distinct user_id) from xp_ledger where day >= current_date - 1),
    'active_7d', (select count(distinct user_id) from xp_ledger where day >= current_date - 6),
    'active_30d', (select count(distinct user_id) from xp_ledger where day >= current_date - 29),
    'older_than_week', (select count(*) from auth.users where created_at < now() - interval '7 days'),
    'came_back', (select count(*) from auth.users u where u.created_at < now() - interval '7 days'
      and exists (select 1 from xp_ledger x where x.user_id = u.id and x.day >= current_date - 6)),
    'quests_7d', (select coalesce(sum(quest_rewards), 0) from xp_ledger where day >= current_date - 6),
    'ai_users', coalesce((select jsonb_agg(t) from (select coalesce(p.display_name, 'Operator') as name, sum(a.calls) as calls
      from ai_usage a join profiles p on p.id = a.user_id where a.day >= current_date - 6
      group by a.user_id, p.display_name order by 2 desc limit 10) t), '[]'),
    'ai_models', coalesce((select jsonb_agg(t) from (select model, sum(calls) as calls, sum(tokens_in) as tokens_in, sum(tokens_out) as tokens_out
      from ai_tokens where day >= current_date - 6 group by model order by 2 desc) t), '[]'),
    'errors', coalesce((select jsonb_agg(t) from (select message, count(*) as times, count(distinct user_id) as people, max(at) as last
      from client_errors where at > now() - interval '7 days' group by message order by max(at) desc limit 10) t), '[]'));
end; $$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated, service_role;

-- ---------- Quick capture ----------
create or replace function public.enforce_quest_limit()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare _active_count integer; _bonus_slots integer; _limit integer;
begin
  -- Server-made quests never count against the limit. Clients can't set a source.
  if new.source in ('navi_daily', 'capture', 'comeback') or public.has_full_navi_access(new.user_id) then return new; end if;
  select count(*) into _active_count from public.quests
    where user_id = new.user_id and completed = false and coalesce(source, '') not in ('navi_daily', 'comeback');
  select coalesce(sum(modifier_value), 0) into _bonus_slots from public.buffs
    where user_id = new.user_id and stat_affected = 'quest_slots' and expires_at > now();
  _limit := 3 + _bonus_slots;
  if _active_count >= _limit then
    raise exception 'Active quest limit reached (% of %). Upgrade to Core or buy a Quest Slot for more.', _active_count, _limit;
  end if;
  return new;
end;
$$;

-- Logs something the person already did: a small quest, completed at once, plus an optional journal note.
create or replace function public.capture_activity(p_name text, p_xp integer, p_note text default null)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_id uuid; v_xp integer := least(greatest(coalesce(p_xp, 10), 5), 30); v_was text := current_setting('app.bypass_economy_guard', true);
begin
  if me is null then raise exception 'Not signed in'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Say what you did'; end if;
  if (select count(*) from quests where user_id = me and source = 'capture' and created_at > now() - interval '1 day') >= 5 then
    raise exception 'That is 5 quick logs today. Add more as quests.';
  end if;
  perform set_config('app.bypass_economy_guard', 'on', true);
  insert into quests (user_id, name, type, total, progress, xp_reward, source)
    values (me, left(trim(p_name), 120), 'Daily', 1, 0, v_xp, 'capture') returning id into v_id;
  perform set_config('app.bypass_economy_guard', coalesce(v_was, ''), true);
  perform complete_quest(v_id);
  if coalesce(trim(p_note), '') <> '' then
    insert into journal_entries (user_id, title, content, category) values (me, left(trim(p_name), 120), left(p_note, 1000), 'capture');
  end if;
  return v_xp;
end; $$;
revoke all on function public.capture_activity(text, integer, text) from public, anon;
grant execute on function public.capture_activity(text, integer, text) to authenticated;

-- ---------- Evening check-in ----------
create or replace function public.evening_checkins()
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  for r in
    select p.id, count(q.id) as open, operator_today(p.id) as day from profiles p
      join quests q on q.user_id = p.id and q.type = 'Daily' and not coalesce(q.completed, false)
    where extract(hour from now() at time zone operator_tz(p.id)) = 20
      and coalesce(p.last_active, p.created_at) > now() - interval '7 days'
      and not exists (select 1 from notifications n where n.user_id = p.id and n.metadata->>'key' = 'evening:' || operator_today(p.id))
    group by p.id limit 200
  loop
    perform notify_operator(r.id, 'CHECKIN', 'Evening check-in',
      r.open || case when r.open = 1 then ' mission is still open.' else ' missions are still open.' end || ' Finish up or plan tomorrow.', '/?checkin=1', 'evening:' || r.day);
  end loop;
end; $$;
revoke all on function public.evening_checkins() from public, anon, authenticated;

create or replace function public.send_due_reminders()
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  for r in update public.reminders set sent_at = now() where id in (
      select id from public.reminders where sent_at is null and due_at <= now() order by due_at limit 200 for update skip locked)
    returning * loop
    perform public.notify_operator(r.user_id, 'REMINDER', 'Reminder', r.text, '/notifications', 'reminder:' || r.id);
  end loop;
  -- Close finished spars on the same tick, so no new schedule is needed.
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
end;
$$;

-- ---------- Comeback quest ----------
create table public.comebacks (
  user_id uuid primary key,
  lost integer not null,
  quest_id uuid,
  expires timestamptz not null,
  made_at timestamptz not null default now()
);
grant select on public.comebacks to authenticated;
grant all on public.comebacks to service_role;
alter table public.comebacks enable row level security;
create policy "Read own comeback" on public.comebacks for select to authenticated using (auth.uid() = user_id);

create or replace function public.reset_broken_streaks()
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record; v_id uuid;
begin
  perform set_config('app.bypass_economy_guard', 'on', true);
  for r in select p.id, p.current_streak from profiles p where p.current_streak > 0 and p.streak_last_date is not null
      and p.streak_last_date < operator_today(p.id) - 1 - (case when coalesce(p.streak_freeze_count, 0) > 0 then 1 else 0 end)
  loop
    perform set_config('app.bypass_economy_guard', 'on', true);
    update profiles set current_streak = 0 where id = r.id;
    begin
      if r.current_streak >= 3 and not exists (select 1 from comebacks where user_id = r.id and made_at > now() - interval '14 days') then
        insert into quests (user_id, name, type, total, progress, xp_reward, source, description)
          values (r.id, 'Comeback: do one thing today', 'Daily', 1, 0, 30, 'comeback',
            'Finish this within 3 days to win back half of your ' || r.current_streak || '-day streak.') returning id into v_id;
        insert into comebacks (user_id, lost, quest_id, expires) values (r.id, r.current_streak, v_id, now() + interval '3 days')
          on conflict (user_id) do update set lost = excluded.lost, quest_id = excluded.quest_id, expires = excluded.expires, made_at = now();
        perform notify_operator(r.id, 'STREAK', 'Your comeback quest is ready',
          'Finish it within 3 days to win back ' || ceil(r.current_streak / 2.0) || ' days of your streak.', '/', 'comeback:' || v_id);
      end if;
    exception when others then
      raise warning 'comeback failed: %', sqlerrm;
    end;
  end loop;
  perform set_config('app.bypass_economy_guard', '', true);
end; $$;

create or replace function public.comeback_done()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_lost integer; v_was text := current_setting('app.bypass_economy_guard', true);
begin
  if new.completed and not coalesce(old.completed, false) and new.source = 'comeback' then
    update comebacks set quest_id = null where user_id = new.user_id and quest_id = new.id and expires > now() returning lost into v_lost;
    if v_lost is not null then
      perform set_config('app.bypass_economy_guard', 'on', true);
      update profiles set current_streak = greatest(current_streak, ceil(v_lost / 2.0)::integer),
        streak_last_date = operator_today(new.user_id) where id = new.user_id;
      perform set_config('app.bypass_economy_guard', coalesce(v_was, ''), true);
    end if;
  end if;
  return new;
end; $$;
-- Named so it runs after trg_grow has counted today.
create trigger trg_v_comeback after update of completed on public.quests for each row execute function public.comeback_done();

-- ---------- Boss gear ----------
create or replace function public.gear_bonus(p_user uuid, p_stat text)
returns integer language sql stable security definer set search_path to 'public' as $$
  select least(15, coalesce(sum(case when jsonb_typeof(stat_bonuses -> p_stat) = 'number' then (stat_bonuses ->> p_stat)::numeric else 0 end), 0))::integer
    from equipment where user_id = p_user and is_equipped and obtained_from = 'raid';
$$;
revoke all on function public.gear_bonus(uuid, text) from public, anon, authenticated;

create or replace function public.perception_of(p_user uuid)
returns integer language sql stable security definer set search_path to 'public' as $$
  select least(100, 10
    + (select count(distinct created_at::date) from journal_entries where user_id = p_user)
    + 2 * (select count(*) from quest_proofs where user_id = p_user and verified)
    + gear_bonus(p_user, 'perception'))::integer;
$$;

create or replace function public.luck_of(p_user uuid)
returns integer language sql stable security definer set search_path to 'public' as $$
  select least(100, 10
    + coalesce((select longest_streak from profiles where id = p_user), 0)
    + 5 * (select count(*) from raid_claims where user_id = p_user)
    + gear_bonus(p_user, 'luck'))::integer;
$$;

-- Raid gear is earned: it can be worn or dropped, not made or edited.
create or replace function public.protect_raid_gear()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce(auth.role() = 'authenticated', false) and current_setting('app.bypass_economy_guard', true) is distinct from 'on' then
    if tg_op = 'INSERT' and new.obtained_from = 'raid' then
      if current_user = 'authenticated' then new.obtained_from := null; end if;
    elsif tg_op = 'UPDATE' and (new.obtained_from is distinct from old.obtained_from or (old.obtained_from = 'raid'
        and (new.stat_bonuses is distinct from old.stat_bonuses or new.user_id is distinct from old.user_id))) then
      raise exception 'Raid gear cannot be edited';
    end if;
  end if;
  return new;
end; $$;
-- Runs as the caller so that claim_raid (a definer function) can still mint gear.
alter function public.protect_raid_gear() security invoker;
create trigger protect_raid_gear_trigger before insert or update on public.equipment for each row execute function public.protect_raid_gear();

create or replace function public.gear_changed()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    perform refresh_stats(case when tg_op = 'DELETE' then old.user_id else new.user_id end);
  exception when others then
    raise warning 'gear stats failed: %', sqlerrm;
  end;
  return null;
end; $$;
create trigger trg_gear_stats after insert or update or delete on public.equipment for each row execute function public.gear_changed();

create or replace function public.claim_raid(p_group uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); b jsonb; n integer; v_slot text; v_rarity text; v_bonus integer; v_stat text; r double precision := random();
begin
  if me is null then raise exception 'Not signed in'; end if;
  select e into b from jsonb_array_elements(raid_boards(me)) e where e->>'group_id' = p_group::text;
  if b is null or not (b->>'defeated')::boolean then raise exception 'That boss is still standing'; end if;
  if (b->>'mine')::integer < 1 then raise exception 'Land a hit first'; end if;
  insert into raid_claims (user_id, week) values (me, raid_week()) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'You already claimed this week''s raid'; end if;
  perform award_xp(100);
  -- The boss drops a piece of gear.
  v_slot := (array['head','chest','hands','legs','feet','weapon','offhand','accessory'])[1 + floor(random() * 8)::integer];
  v_rarity := case when r < 0.05 then 'legendary' when r < 0.2 then 'epic' when r < 0.5 then 'rare' else 'common' end;
  v_bonus := case v_rarity when 'legendary' then 5 when 'epic' then 4 when 'rare' then 3 else 2 end;
  v_stat := case when random() < 0.5 then 'perception' else 'luck' end;
  insert into equipment (user_id, name, description, slot, rarity, stat_bonuses, obtained_from)
    values (me, left((b->>'boss') || ' ' || initcap(case v_slot when 'head' then 'crown' when 'chest' then 'plate' when 'hands' then 'grips'
      when 'legs' then 'greaves' when 'feet' then 'striders' when 'weapon' then 'blade' when 'offhand' then 'ward' else 'charm' end), 80),
      'Dropped by ' || (b->>'boss') || '. Equip it for +' || v_bonus || ' ' || initcap(v_stat) || '.', v_slot, v_rarity, jsonb_build_object(v_stat, v_bonus), 'raid');
  perform set_config('app.bypass_economy_guard', 'on', true);
  update profiles set codex_points = coalesce(codex_points, 0) + 30 where id = me;
  perform set_config('app.bypass_economy_guard', '', true);
  return 100;
end; $$;

-- ---------- Class abilities ----------
create or replace function public.perk_of(p_user uuid, out kind text, out rank integer)
language sql stable security definer set search_path to 'public' as $$
  select case
      when character_class in ('Warrior', 'Assassin', 'Berserker', 'Guardian', 'Paladin') then 'striker'
      when character_class in ('Rogue', 'Ranger', 'Sorcerer', 'Bard', 'Necromancer') then 'seeker'
      when character_class in ('Technomancer', 'Sage', 'Alchemist', 'Healer') then 'builder'
    end,
    case when operator_level >= 20 then 3 when operator_level >= 10 then 2 when operator_level >= 5 then 1 else 0 end
    from profiles where id = p_user;
$$;
revoke all on function public.perk_of(uuid) from public, anon, authenticated;

create or replace function public.my_perk()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('kind', kind, 'rank', rank) from perk_of(auth.uid());
$$;
revoke all on function public.my_perk() from public, anon;
grant execute on function public.my_perk() to authenticated;

create or replace function public.quest_rewards()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_was text := current_setting('app.bypass_economy_guard', true); v_codex integer := 0; v_bonus integer := 0;
  v_day date; v_total integer; v_left integer; n integer;
  v_kind text; v_rank integer; v_build integer := 0;
begin
  if not (new.completed and not coalesce(old.completed, false)) then return new; end if;
  begin
    perform refresh_stats(new.user_id);
    select kind, rank into v_kind, v_rank from perk_of(new.user_id);

    -- Loot: 12% at Luck 10, 30% at Luck 100, at most three drops a day.
    if (select count(*) from loot_rolls where user_id = new.user_id and codex > 0 and at > now() - interval '1 day') < 3
       and random() < 0.10 + luck_of(new.user_id) / 500.0 + (case when v_kind = 'seeker' then 0.04 * v_rank else 0 end) then
      v_codex := case when random() < 0.1 then 50 else 5 + floor(random() * 16)::integer end;
    end if;
    insert into loot_rolls (quest_id, user_id, codex) values (new.id, new.user_id, v_codex) on conflict do nothing;
    get diagnostics n = row_count;
    if n = 0 then v_codex := 0;
    elsif v_kind = 'builder' and v_rank > 0
      and (select count(*) from loot_rolls where user_id = new.user_id and at > now() - interval '1 day') <= 20 then
      v_build := 2 * v_rank;
    end if;

    -- Finishing all of the day's Navi missions.
    if new.source = 'navi_daily' then
      v_day := operator_today(new.user_id);
      select count(*), count(*) filter (where not coalesce(completed, false)) into v_total, v_left
        from quests where user_id = new.user_id and source = 'navi_daily'
          and (created_at at time zone operator_tz(new.user_id))::date = v_day;
      if v_total >= 3 and v_left = 0 then
        insert into daily_clears (user_id, day) values (new.user_id, v_day) on conflict do nothing;
        get diagnostics n = row_count;
        if n > 0 then v_bonus := 30; end if;
      end if;
    end if;

    if v_codex + v_bonus + v_build > 0 then
      perform set_config('app.bypass_economy_guard', 'on', true);
      update profiles set codex_points = coalesce(codex_points, 0) + v_codex + v_bonus + v_build where id = new.user_id;
      perform set_config('app.bypass_economy_guard', coalesce(v_was, ''), true);
    end if;
    if v_codex > 0 then
      perform notify_operator(new.user_id, 'LOOT', case when v_codex >= 50 then 'Jackpot! ' else 'Loot drop: ' end || '+' || v_codex || ' Codex',
        'Your luck paid off on that quest.', '/', 'loot:' || new.id);
    end if;
    if v_bonus > 0 then
      perform notify_operator(new.user_id, 'LOOT', 'Daily clear! +30 Codex', 'You finished all of today''s missions.', '/', 'clear:' || v_day);
    end if;
  exception when others then
    perform set_config('app.bypass_economy_guard', coalesce(v_was, ''), true);
    raise warning 'quest rewards failed: %', sqlerrm;
  end;
  return new;
end; $$;

create or replace function public.raid_hit()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_power smallint := 1; v_kind text; v_rank integer;
begin
  if new.completed and not coalesce(old.completed, false) then
    begin
      select kind, rank into v_kind, v_rank from perk_of(new.user_id);
      if random() < 0.05 + perception_of(new.user_id) / 400.0 + (case when v_kind = 'striker' then 0.05 * v_rank else 0 end) then v_power := 2; end if;
    exception when others then v_power := 1;
    end;
    insert into raid_hits (quest_id, user_id, power) values (new.id, new.user_id, v_power) on conflict do nothing;
  end if;
  return new;
end; $$;

-- ---------- Weekly leagues ----------
create or replace function public.league_of(p_level integer)
returns integer language sql immutable as $$
  select case when p_level >= 35 then 5 when p_level >= 20 then 4 when p_level >= 10 then 3 when p_level >= 5 then 2 else 1 end;
$$;

-- Everyone in one league, ranked by XP earned in the week that starts p_week.
create or replace function public.league_rows(p_league integer, p_week date)
returns table (user_id uuid, xp bigint, place bigint)
language sql stable security definer set search_path to 'public' as $$
  select t.user_id, t.xp, rank() over (order by t.xp desc) from (
    select x.user_id, sum(x.xp)::bigint as xp from xp_ledger x join profiles p on p.id = x.user_id
    where x.day >= p_week and x.day < p_week + 7 and league_of(p.operator_level) = p_league
    group by x.user_id having sum(x.xp) > 0) t;
$$;
revoke all on function public.league_rows(integer, date) from public, anon, authenticated;

create table public.league_claims (
  user_id uuid not null,
  week date not null,
  primary key (user_id, week)
);
grant all on public.league_claims to service_role;
alter table public.league_claims enable row level security;

create or replace function public.league_board()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_league integer; v_week date := date_trunc('week', current_date)::date; v_last integer; v_size integer;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select league_of(operator_level) into v_league from profiles where id = me;
  select place into v_last from league_rows(v_league, v_week - 7) where user_id = me;
  select count(*) into v_size from league_rows(v_league, v_week - 7);
  return jsonb_build_object('league', v_league, 'ends', v_week + 7,
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', r.user_id, 'name', coalesce(p.display_name, 'Operator'), 'xp', r.xp, 'place', r.place) order by r.place)
      from league_rows(v_league, v_week) r join profiles p on p.id = r.user_id where r.place <= 20 or r.user_id = me), '[]'),
    'prize', case when v_size >= 3 and v_last <= 3 and not exists (select 1 from league_claims where user_id = me and week = v_week - 7)
      then case v_last when 1 then 100 when 2 then 60 else 30 end end,
    'last_place', v_last);
end; $$;

create or replace function public.claim_league()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_prize integer; n integer;
begin
  v_prize := (league_board() ->> 'prize')::integer;
  if v_prize is null then raise exception 'No league prize to claim'; end if;
  insert into league_claims (user_id, week) values (me, date_trunc('week', current_date)::date - 7) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Already claimed'; end if;
  perform set_config('app.bypass_economy_guard', 'on', true);
  update profiles set codex_points = coalesce(codex_points, 0) + v_prize where id = me;
  perform set_config('app.bypass_economy_guard', '', true);
  return v_prize;
end; $$;
revoke all on function public.league_board(), public.claim_league() from public, anon;
grant execute on function public.league_board(), public.claim_league() to authenticated;

create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members','navi_persona','navi_hangout_memories','navi_offers','navi_routines','navi_events','navi_relations','navi_style','navi_diary','xp_grants','navi_availability','calendar_links','calendar_events','campaigns','away_missions','quest_proofs','health_keys','health_days','raid_hits','raid_claims','composio_actions','loot_rolls','daily_clears','streak_milestones','client_errors','ai_usage','comebacks','league_claims'] loop
    execute format('delete from public.%I where user_id = $1', t) using p_user_id;
  end loop;

  delete from public.direct_messages where sender_id = p_user_id or recipient_id = p_user_id;
  delete from public.feed_replies where operator_id = p_user_id;
  delete from public.user_blocks where blocker_id = p_user_id or blocked_id = p_user_id;
  delete from public.reported_content where reporter_id = p_user_id;
  -- Includes challenges others sent to this person, which carry their name.
  delete from public.operator_feed where operator_id = p_user_id
    or (content_type = 'CHALLENGE' and metadata->>'challenged_id' = p_user_id::text);
  delete from public.operator_follows where follower_id = p_user_id or following_id = p_user_id;

  delete from public.navi_messages where thread_id in (
    select id from public.navi_message_threads where sender_user_id = p_user_id or receiver_user_id = p_user_id);
  delete from public.navi_message_threads where sender_user_id = p_user_id or receiver_user_id = p_user_id;
  delete from public.navi_companion_messages where thread_id in (
    select id from public.navi_companion_threads where p_user_id = any(participant_ids));
  delete from public.navi_companion_threads where p_user_id = any(participant_ids);

  delete from public.party_mission_checkins where mission_id in (select id from public.party_missions where created_by = p_user_id);
  delete from public.party_missions where created_by = p_user_id;

  delete from public.parties p where p.created_by = p_user_id
    and not exists (select 1 from public.party_members pm where pm.party_id = p.id);
  delete from public.guild_quests where guild_id in (
    select g.id from public.guilds g where g.created_by = p_user_id
      and not exists (select 1 from public.guild_members gm where gm.guild_id = g.id));
  delete from public.guilds g where g.created_by = p_user_id
    and not exists (select 1 from public.guild_members gm where gm.guild_id = g.id);

  -- What other Navis noted about this person.
  delete from public.navi_hangout_memories where p_user_id = any(about_ids);

  delete from public.navi_offers where from_user = p_user_id;
  delete from public.navi_relations where other_id = p_user_id;
  delete from public.navi_plans where from_user = p_user_id or to_user = p_user_id;
  delete from public.navi_spars where challenger = p_user_id or opponent = p_user_id;
  -- Routines others learned stay theirs, without this person's name on them.
  update public.navi_routines set learned_from = null, learned_from_navi = null where learned_from = p_user_id;

  delete from public.group_invites where inviter = p_user_id or invitee = p_user_id;
  delete from public.group_links where created_by = p_user_id;

  delete from public.profiles where id = p_user_id;
end;
$$;
