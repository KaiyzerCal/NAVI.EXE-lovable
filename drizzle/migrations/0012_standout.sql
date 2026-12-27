-- Proof of mission, auto-complete from steps and workouts, and a weekly boss raid.

-- 1. Proof of mission. The photo itself is never stored, only its fingerprint.
create table public.quest_proofs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  quest_id uuid not null,
  image_hash text not null,
  verified boolean not null default false,
  comment text not null default '',
  bonus integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index quest_proofs_one_per_quest on public.quest_proofs (quest_id) where verified;
create unique index quest_proofs_one_per_photo on public.quest_proofs (user_id, image_hash) where verified;
create index on public.quest_proofs (user_id, created_at);
grant select on public.quest_proofs to authenticated;
grant all on public.quest_proofs to service_role;
alter table public.quest_proofs enable row level security;
create policy "Own proofs" on public.quest_proofs for select to authenticated using (auth.uid() = user_id);

create or replace function public.start_proof(p_user uuid, p_quest uuid, p_hash text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('proof:' || p_user::text));
  if not exists (select 1 from quests where id = p_quest and user_id = p_user and completed = false) then raise exception 'That quest is already finished'; end if;
  if exists (select 1 from quest_proofs where user_id = p_user and image_hash = p_hash and verified) then raise exception 'That photo has already been used'; end if;
  if (select count(*) from quest_proofs where user_id = p_user and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'That''s 10 photo checks today. Try again tomorrow.';
  end if;
  insert into quest_proofs (user_id, quest_id, image_hash) values (p_user, p_quest, p_hash) returning id into v_id;
  return v_id;
end; $$;

-- Completes the quest and pays a quarter extra, at most 50.
create or replace function public.accept_proof(p_proof uuid, p_comment text)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare p quest_proofs%rowtype; v_reward integer; v_bonus integer;
begin
  select * into p from quest_proofs where id = p_proof for update;
  if p.id is null or p.verified then raise exception 'Proof not found'; end if;
  select coalesce(xp_reward, 0) into v_reward from quests where id = p.quest_id and user_id = p.user_id;
  perform complete_quest(p.quest_id, p.user_id);
  v_bonus := least(50, ceil(greatest(v_reward, 0) * 0.25)::integer);
  if v_bonus > 0 then perform award_xp(v_bonus, p.user_id); end if;
  update quest_proofs set verified = true, comment = left(p_comment, 300), bonus = v_bonus where id = p.id;
  return v_bonus;
end; $$;
revoke all on function public.start_proof(uuid, uuid, text), public.accept_proof(uuid, text) from public, anon, authenticated;
grant execute on function public.start_proof(uuid, uuid, text), public.accept_proof(uuid, text) to service_role;

-- 2. Steps and workouts sent by the person's phone.
alter table public.quests
  add column if not exists auto_metric text check (auto_metric in ('steps', 'workout_minutes')),
  add column if not exists auto_target integer check (auto_target between 1 and 100000);

create table public.health_keys (
  user_id uuid primary key,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);
grant all on public.health_keys to service_role;
alter table public.health_keys enable row level security;

create table public.health_days (
  user_id uuid not null,
  day date not null,
  steps integer not null default 0,
  workout_minutes integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
grant select on public.health_days to authenticated;
grant all on public.health_days to service_role;
alter table public.health_days enable row level security;
create policy "Own health days" on public.health_days for select to authenticated using (auth.uid() = user_id);

-- The key is shown once; only its fingerprint is kept. A new key replaces the old one.
create or replace function public.create_health_key()
returns text language plpgsql security definer set search_path to 'public' as $$
declare k text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into health_keys (user_id, key_hash) values (auth.uid(), encode(sha256(convert_to(k, 'UTF8')), 'hex'))
    on conflict (user_id) do update set key_hash = excluded.key_hash, created_at = now(), last_seen_at = null;
  return k;
end; $$;
create or replace function public.remove_health_key()
returns void language sql security definer set search_path to 'public' as $$
  delete from public.health_keys where user_id = auth.uid();
$$;
create or replace function public.health_status()
returns table(connected boolean, last_seen_at timestamptz) language sql stable security definer set search_path to 'public' as $$
  select true, k.last_seen_at from public.health_keys k where k.user_id = auth.uid();
$$;
revoke all on function public.create_health_key(), public.remove_health_key(), public.health_status() from public, anon;
grant execute on function public.create_health_key(), public.remove_health_key(), public.health_status() to authenticated;

create or replace function public.apply_health(p_key_hash text, p_steps integer, p_minutes integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_user uuid; v_seen timestamptz; v_day date; d health_days%rowtype; q record; v_done jsonb := '[]';
begin
  select user_id, last_seen_at into v_user, v_seen from health_keys where key_hash = p_key_hash for update;
  if v_user is null then raise exception 'Unknown key'; end if;
  if v_seen > now() - interval '5 seconds' then raise exception 'Too fast'; end if;
  update health_keys set last_seen_at = now() where user_id = v_user;
  v_day := operator_today(v_user);
  insert into health_days (user_id, day, steps, workout_minutes)
    values (v_user, v_day, least(greatest(coalesce(p_steps, 0), 0), 100000), least(greatest(coalesce(p_minutes, 0), 0), 1440))
    on conflict (user_id, day) do update set steps = greatest(health_days.steps, excluded.steps),
      workout_minutes = greatest(health_days.workout_minutes, excluded.workout_minutes), updated_at = now()
    returning * into d;
  for q in select id, name from quests where user_id = v_user and completed = false and auto_target is not null
      and ((auto_metric = 'steps' and d.steps >= auto_target) or (auto_metric = 'workout_minutes' and d.workout_minutes >= auto_target))
      order by created_at limit 10 loop
    perform complete_quest(q.id, v_user);
    perform notify_operator(v_user, 'ACHIEVEMENT', 'Quest complete', q.name, '/quests', 'auto:' || q.id);
    v_done := v_done || to_jsonb(q.name);
  end loop;
  return jsonb_build_object('steps', d.steps, 'workout_minutes', d.workout_minutes, 'completed', v_done);
end; $$;
revoke all on function public.apply_health(text, integer, integer) from public, anon, authenticated;
grant execute on function public.apply_health(text, integer, integer) to service_role;

-- 3. Weekly boss raid: every finished quest is one hit, once per quest.
create table public.raid_hits (
  quest_id uuid primary key,
  user_id uuid not null,
  at timestamptz not null default now()
);
create index on public.raid_hits (user_id, at);
grant all on public.raid_hits to service_role;
alter table public.raid_hits enable row level security;

create table public.raid_claims (
  user_id uuid not null,
  week date not null,
  primary key (user_id, week)
);
grant all on public.raid_claims to service_role;
alter table public.raid_claims enable row level security;

create or replace function public.raid_hit()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.completed and not coalesce(old.completed, false) then
    insert into raid_hits (quest_id, user_id) values (new.id, new.user_id) on conflict do nothing;
  end if;
  return new;
end; $$;
create trigger trg_raid_hit after update of completed on public.quests for each row execute function public.raid_hit();

create or replace function public.raid_week() returns date language sql stable as $$
  select date_trunc('week', now() at time zone 'America/New_York')::date;
$$;

-- One person's party and guild, the boss each is fighting, and who has hit it.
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
        least((select count(*) from raid_hits h where h.user_id = m.user_id and h.at >= v_from), 10)::integer as damage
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
revoke all on function public.raid_boards(uuid) from public, anon, authenticated;

create or replace function public.raid_status()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null then '[]'::jsonb else public.raid_boards(auth.uid()) end;
$$;

-- 100 XP and 30 Codex for landing at least one hit on a boss that fell. Once a week.
create or replace function public.claim_raid(p_group uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); b jsonb; n integer;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select e into b from jsonb_array_elements(raid_boards(me)) e where e->>'group_id' = p_group::text;
  if b is null or not (b->>'defeated')::boolean then raise exception 'That boss is still standing'; end if;
  if (b->>'mine')::integer < 1 then raise exception 'Land a hit first'; end if;
  insert into raid_claims (user_id, week) values (me, raid_week()) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'You already claimed this week''s raid'; end if;
  perform award_xp(100);
  perform set_config('app.bypass_economy_guard', 'on', true);
  update profiles set codex_points = coalesce(codex_points, 0) + 30 where id = me;
  perform set_config('app.bypass_economy_guard', '', true);
  return 100;
end; $$;
revoke all on function public.raid_status(), public.claim_raid(uuid) from public, anon;
grant execute on function public.raid_status(), public.claim_raid(uuid) to authenticated;

-- Account deletion covers the new tables.
create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members','navi_persona','navi_hangout_memories','navi_offers','navi_routines','navi_events','navi_relations','navi_style','navi_diary','xp_grants','navi_availability','calendar_links','calendar_events','campaigns','away_missions','quest_proofs','health_keys','health_days','raid_hits','raid_claims'] loop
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

  delete from public.profiles where id = p_user_id;
end;
$$;
