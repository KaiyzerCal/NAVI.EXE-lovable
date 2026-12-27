-- Perception and Luck now do something: critical raid hits and loot drops. Plus a daily clear bonus.

create or replace function public.perception_of(p_user uuid)
returns integer language sql stable security definer set search_path to 'public' as $$
  select least(100, 10
    + (select count(distinct created_at::date) from journal_entries where user_id = p_user)
    + 2 * (select count(*) from quest_proofs where user_id = p_user and verified))::integer;
$$;

create or replace function public.luck_of(p_user uuid)
returns integer language sql stable security definer set search_path to 'public' as $$
  select least(100, 10
    + coalesce((select longest_streak from profiles where id = p_user), 0)
    + 5 * (select count(*) from raid_claims where user_id = p_user))::integer;
$$;

create or replace function public.refresh_stats(p_user uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_was text := current_setting('app.bypass_economy_guard', true);
begin
  perform set_config('app.bypass_economy_guard', 'on', true);
  update profiles set perception = perception_of(p_user), luck = luck_of(p_user) where id = p_user
    and (perception is distinct from perception_of(p_user) or luck is distinct from luck_of(p_user));
  perform set_config('app.bypass_economy_guard', coalesce(v_was, ''), true);
end; $$;
revoke all on function public.perception_of(uuid), public.luck_of(uuid), public.refresh_stats(uuid) from public, anon, authenticated;

-- Stats are earned, so nobody can type their own.
create or replace function public.protect_stat_columns()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.role() = 'authenticated' and current_setting('app.bypass_economy_guard', true) is distinct from 'on'
     and (new.perception is distinct from old.perception or new.luck is distinct from old.luck) then
    new.perception := old.perception;
    new.luck := old.luck;
  end if;
  return new;
end; $$;
create trigger protect_stat_columns_trigger before update of perception, luck on public.profiles
  for each row execute function public.protect_stat_columns();

-- One row per quest, hit or miss, so re-ticking a quest can't roll again.
create table public.loot_rolls (
  quest_id uuid primary key,
  user_id uuid not null,
  codex integer not null default 0,
  at timestamptz not null default now()
);
create index on public.loot_rolls (user_id, at);
grant select on public.loot_rolls to authenticated;
grant all on public.loot_rolls to service_role;
alter table public.loot_rolls enable row level security;
create policy "Read own loot" on public.loot_rolls for select to authenticated using (auth.uid() = user_id);

create table public.daily_clears (
  user_id uuid not null,
  day date not null,
  primary key (user_id, day)
);
grant all on public.daily_clears to service_role;
alter table public.daily_clears enable row level security;

create or replace function public.quest_rewards()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_was text := current_setting('app.bypass_economy_guard', true); v_codex integer := 0; v_bonus integer := 0;
  v_day date; v_total integer; v_left integer; n integer;
begin
  if not (new.completed and not coalesce(old.completed, false)) then return new; end if;
  begin
    perform refresh_stats(new.user_id);

    -- Loot: 12% at Luck 10, 30% at Luck 100, at most three drops a day.
    if (select count(*) from loot_rolls where user_id = new.user_id and codex > 0 and at > now() - interval '1 day') < 3
       and random() < 0.10 + luck_of(new.user_id) / 500.0 then
      v_codex := case when random() < 0.1 then 50 else 5 + floor(random() * 16)::integer end;
    end if;
    insert into loot_rolls (quest_id, user_id, codex) values (new.id, new.user_id, v_codex) on conflict do nothing;
    get diagnostics n = row_count;
    if n = 0 then v_codex := 0; end if;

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

    if v_codex + v_bonus > 0 then
      perform set_config('app.bypass_economy_guard', 'on', true);
      update profiles set codex_points = coalesce(codex_points, 0) + v_codex + v_bonus where id = new.user_id;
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
create trigger trg_quest_rewards after update of completed on public.quests for each row execute function public.quest_rewards();

-- Critical hits: 7.5% at Perception 10, 30% at Perception 100, for double damage.
alter table public.raid_hits add column if not exists power smallint not null default 1;

create or replace function public.raid_hit()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_power smallint := 1;
begin
  if new.completed and not coalesce(old.completed, false) then
    begin
      if random() < 0.05 + perception_of(new.user_id) / 400.0 then v_power := 2; end if;
    exception when others then v_power := 1;
    end;
    insert into raid_hits (quest_id, user_id, power) values (new.id, new.user_id, v_power) on conflict do nothing;
  end if;
  return new;
end; $$;

create or replace function public.raid_boards(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_week date := raid_week(); v_from timestamptz; g record; v_out jsonb := '[]'; v_members jsonb; v_damage integer; v_hp integer; v_count integer; v_hitters integer;
  bosses text[] := array['The Snooze Titan', 'Doomscroll Hydra', 'Couch Kraken', 'The Procrastinator', 'Clutter Golem', 'Burnout Wraith'];
begin
  v_from := v_week::timestamp at time zone 'America/New_York';
  for g in
    select 'party' as kind, p.id, p.name from party_members m join parties p on p.id = m.party_id where m.user_id = p_user
    union all
    select 'guild', x.id, x.name from guild_members m join guilds x on x.id = m.guild_id where m.user_id = p_user
  loop
    select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', s.name, 'damage', s.damage) order by s.damage desc, s.name),
      coalesce(sum(s.damage), 0), count(*), count(*) filter (where s.damage > 0)
    into v_members, v_damage, v_count, v_hitters
    from (
      select m.user_id, coalesce(pr.display_name, pr.navi_name, 'Operator') as name,
        least((select coalesce(sum(h.power), 0) from raid_hits h where h.user_id = m.user_id and h.at >= v_from), 10)::integer as damage
      from (
        select user_id from party_members where g.kind = 'party' and party_id = g.id
        union select user_id from guild_members where g.kind = 'guild' and guild_id = g.id
      ) m join profiles pr on pr.id = m.user_id
    ) s;
    v_hp := greatest(10, 5 * v_count);
    v_out := v_out || jsonb_build_object('kind', g.kind, 'group_id', g.id, 'group_name', g.name,
      'boss', bosses[1 + ((v_week - date '2026-01-05') / 7) % array_length(bosses, 1)],
      'hp', v_hp, 'damage', least(v_damage, v_hp), 'members', coalesce(v_members, '[]'),
      'defeated', v_damage >= v_hp and v_hitters >= 2,
      'ends_at', v_from + interval '7 days',
      'mine', coalesce((select (e->>'damage')::integer from jsonb_array_elements(v_members) e where e->>'user_id' = p_user::text), 0),
      'claimed', exists (select 1 from raid_claims c where c.user_id = p_user and c.week = v_week));
  end loop;
  return v_out;
end; $$;

create or replace function public.raid_update()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare b jsonb; m jsonb; v_left integer; v_who text; v_title text; v_body text; v_key text; v_quiet interval;
begin
  begin
    v_who := operator_name(new.user_id);
    for b in select * from jsonb_array_elements(raid_boards(new.user_id)) loop
      v_left := (b->>'hp')::integer - (b->>'damage')::integer;
      v_key := (b->>'group_id') || ':' || raid_week();
      if (b->>'defeated')::boolean then
        v_title := (b->>'boss') || ' is down!'; v_body := 'Your ' || (b->>'kind') || ' won. Claim your reward.';
        v_key := 'raid-down:' || v_key; v_quiet := interval '8 days';
      elsif v_left between 1 and 3 then
        v_title := (b->>'boss') || ' is nearly down'; v_body := v_left || ' HP left. One finished quest is one hit.';
        v_key := 'raid-near:' || v_key; v_quiet := interval '8 days';
      else
        v_title := v_who || case when new.power > 1 then ' landed a critical hit on ' else ' hit ' end || (b->>'boss'); v_body := greatest(v_left, 0) || ' HP left.';
        v_key := 'raid-hit:' || v_key; v_quiet := interval '3 hours';
      end if;
      for m in select * from jsonb_array_elements(b->'members') loop
        if (m->>'user_id')::uuid <> new.user_id and not is_blocked((m->>'user_id')::uuid, new.user_id) then
          perform notify_operator((m->>'user_id')::uuid, 'RAID', v_title, v_body,
            case b->>'kind' when 'party' then '/party' else '/' end, v_key, v_quiet);
        end if;
      end loop;
    end loop;
  exception when others then
    raise warning 'raid update failed: %', sqlerrm;
  end;
  return new;
end; $$;

create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members','navi_persona','navi_hangout_memories','navi_offers','navi_routines','navi_events','navi_relations','navi_style','navi_diary','xp_grants','navi_availability','calendar_links','calendar_events','campaigns','away_missions','quest_proofs','health_keys','health_days','raid_hits','raid_claims','composio_actions','loot_rolls','daily_clears','streak_milestones'] loop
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

-- Streak milestones pay Codex, once each.
create table public.streak_milestones (
  user_id uuid not null,
  days integer not null,
  primary key (user_id, days)
);
grant all on public.streak_milestones to service_role;
alter table public.streak_milestones enable row level security;

create or replace function public.streak_reward()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_was text := current_setting('app.bypass_economy_guard', true); v_codex integer; n integer;
begin
  v_codex := case new.current_streak when 3 then 20 when 7 then 50 when 14 then 100 when 30 then 200
    when 60 then 350 when 100 then 600 when 365 then 2000 end;
  if v_codex is null then return new; end if;
  begin
    insert into streak_milestones (user_id, days) values (new.id, new.current_streak) on conflict do nothing;
    get diagnostics n = row_count;
    if n > 0 then
      perform set_config('app.bypass_economy_guard', 'on', true);
      update profiles set codex_points = coalesce(codex_points, 0) + v_codex where id = new.id;
      perform set_config('app.bypass_economy_guard', coalesce(v_was, ''), true);
      perform notify_operator(new.id, 'STREAK', new.current_streak || '-day streak! +' || v_codex || ' Codex',
        'Keep it going for the next reward.', '/', 'streak:' || new.current_streak);
    end if;
  exception when others then
    perform set_config('app.bypass_economy_guard', coalesce(v_was, ''), true);
    raise warning 'streak reward failed: %', sqlerrm;
  end;
  return new;
end; $$;
create trigger trg_streak_reward after update of current_streak on public.profiles
  for each row when (new.current_streak > old.current_streak) execute function public.streak_reward();

-- Set everyone's stats from what they've already done.
do $$ declare r record; begin
  for r in select id from public.profiles loop perform public.refresh_stats(r.id); end loop;
end $$;
