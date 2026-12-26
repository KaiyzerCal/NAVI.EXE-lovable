-- Living Navis: real events, relationships, sparring, the Net, looks and diaries.
-- Only game progress is visible between people. Never quest names, chats or journals.

-- Who can see whose Navi: yourself, your party, your guild and mutual friends, minus blocks.
create or replace function public.navi_circle(_uid uuid)
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select id from (
    select _uid as id
    union select b.user_id from party_members a join party_members b on b.party_id = a.party_id where a.user_id = _uid
    union select b.user_id from guild_members a join guild_members b on b.guild_id = a.guild_id where a.user_id = _uid
    union select f.following_id from operator_follows f
      where f.follower_id = _uid and exists (select 1 from operator_follows g where g.follower_id = f.following_id and g.following_id = _uid)
  ) c
  where not exists (select 1 from user_blocks x
    where (x.blocker_id = _uid and x.blocked_id = c.id) or (x.blocked_id = _uid and x.blocker_id = c.id));
$$;
revoke all on function public.navi_circle(uuid) from public, anon, authenticated;
grant execute on function public.navi_circle(uuid) to service_role;

-- Things that really happened, for Navis to talk about.
create table public.navi_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index navi_events_user on public.navi_events (user_id, created_at desc);
grant all on public.navi_events to service_role;
alter table public.navi_events enable row level security;

create or replace function public.log_navi_event(_user uuid, _kind text, _body text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  -- One of each kind per hour is enough to talk about.
  if not exists (select 1 from navi_events where user_id = _user and kind = _kind and created_at > now() - interval '1 hour') then
    insert into navi_events (user_id, kind, body) values (_user, _kind, _body);
  end if;
exception when others then
  raise warning 'navi event failed: %', sqlerrm;
end;
$$;
revoke all on function public.log_navi_event(uuid, text, text) from public, anon, authenticated;

create or replace function public.navi_event_quest() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.completed and not coalesce(old.completed, false) then perform log_navi_event(new.user_id, 'quest', 'finished a quest'); end if;
  return new;
end; $$;
create trigger trg_navi_event_quest after update of completed on public.quests for each row execute function public.navi_event_quest();

create or replace function public.navi_event_profile() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce(new.navi_level, 0) > coalesce(old.navi_level, 0) then perform log_navi_event(new.id, 'level', 'reached NAVI level ' || new.navi_level); end if;
  if coalesce(new.current_streak, 0) > coalesce(old.current_streak, 0) and new.current_streak % 7 = 0 then
    perform log_navi_event(new.id, 'streak', 'hit a ' || new.current_streak || '-day streak');
  end if;
  return new;
end; $$;
create trigger trg_navi_event_profile after update of navi_level, current_streak on public.profiles for each row execute function public.navi_event_profile();

create or replace function public.navi_event_checkin() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  perform log_navi_event(new.user_id, 'mission', 'did their part of a shared mission');
  return new;
end; $$;
create trigger trg_navi_event_checkin after insert on public.party_mission_checkins for each row execute function public.navi_event_checkin();
revoke all on function public.navi_event_quest(), public.navi_event_profile(), public.navi_event_checkin() from public, anon, authenticated;

-- What each Navi remembers about each other Navi.
create table public.navi_relations (
  user_id uuid not null,
  other_id uuid not null,
  talks int not null default 0,
  joke text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, other_id)
);
grant select on public.navi_relations to authenticated;
grant all on public.navi_relations to service_role;
alter table public.navi_relations enable row level security;
create policy "Own relations" on public.navi_relations for select to authenticated using (auth.uid() = user_id);

-- Each Navi's look and voice.
create table public.navi_style (
  user_id uuid primary key default auth.uid(),
  color text not null default '#22d3ee' check (color ~ '^#[0-9a-fA-F]{6}$'),
  shape int not null default 0 check (shape between 0 and 5),
  voice_id text check (length(voice_id) <= 80),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.navi_style to authenticated;
grant all on public.navi_style to service_role;
alter table public.navi_style enable row level security;
create policy "Own style" on public.navi_style for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- A private diary, written by your Navi for you alone.
create table public.navi_diary (
  user_id uuid not null,
  day date not null,
  content text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
grant select, delete on public.navi_diary to authenticated;
grant all on public.navi_diary to service_role;
alter table public.navi_diary enable row level security;
create policy "Own diary" on public.navi_diary for select to authenticated using (auth.uid() = user_id);
create policy "Delete own diary" on public.navi_diary for delete to authenticated using (auth.uid() = user_id);

-- Sparring: three days, whoever earns more XP wins. XP comes from the server-kept, daily-capped ledger.
create table public.navi_spars (
  id uuid primary key default gen_random_uuid(),
  challenger uuid not null,
  opponent uuid not null,
  status text not null default 'pending' check (status in ('pending','active','done','declined')),
  starts_at timestamptz,
  ends_at timestamptz,
  challenger_base int not null default 0,
  opponent_base int not null default 0,
  challenger_score int not null default 0,
  opponent_score int not null default 0,
  winner uuid,
  created_at timestamptz not null default now(),
  check (challenger <> opponent)
);
grant select on public.navi_spars to authenticated;
grant all on public.navi_spars to service_role;
alter table public.navi_spars enable row level security;
create policy "Own spars" on public.navi_spars for select to authenticated using (auth.uid() in (challenger, opponent));

create or replace function public.spar_xp(_uid uuid, _from date, _to date)
returns int language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(xp), 0)::int from xp_ledger where user_id = _uid and day between _from and _to;
$$;
revoke all on function public.spar_xp(uuid, date, date) from public, anon, authenticated;

create or replace function public.start_spar(p_opponent uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); who text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_opponent = me or p_opponent not in (select navi_circle(me)) then raise exception 'You can only spar with your party, guild or friends'; end if;
  perform pg_advisory_xact_lock(hashtext('spar:' || least(me, p_opponent)::text || greatest(me, p_opponent)::text));
  if exists (select 1 from navi_spars where status in ('pending','active')
      and ((challenger = me and opponent = p_opponent) or (challenger = p_opponent and opponent = me))) then
    raise exception 'You two already have a match going';
  end if;
  if (select count(*) from navi_spars where challenger = me and status in ('pending','active')) >= 3 then
    raise exception 'Finish a match first (3 at a time)';
  end if;
  insert into navi_spars (challenger, opponent) values (me, p_opponent);
  select coalesce(navi_name, 'A NAVI') into who from profiles where id = me;
  perform notify_operator(p_opponent, 'NAVI', who || ' wants to spar', 'Three days. Whoever earns more XP wins.', '/net', 'spar:' || me, interval '10 minutes');
  return 'sent';
end; $$;

create or replace function public.answer_spar(p_spar uuid, p_accept boolean)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); s navi_spars%rowtype; who text; d date := (now() at time zone 'utc')::date;
begin
  select * into s from navi_spars where id = p_spar for update;
  if s.id is null or s.opponent <> me or s.status <> 'pending' then raise exception 'That match is no longer open'; end if;
  if not p_accept then update navi_spars set status = 'declined' where id = s.id; return 'declined'; end if;
  if s.challenger not in (select navi_circle(me)) then raise exception 'That match is no longer open'; end if;
  update navi_spars set status = 'active', starts_at = now(), ends_at = now() + interval '3 days',
    challenger_base = spar_xp(s.challenger, d, d), opponent_base = spar_xp(s.opponent, d, d) where id = s.id;
  select coalesce(navi_name, 'A NAVI') into who from profiles where id = me;
  perform notify_operator(s.challenger, 'NAVI', who || ' accepted your spar', 'The match is on for three days.', '/net', 'spar-on:' || s.id);
  return 'started';
end; $$;

-- Brings scores up to date and closes finished matches.
create or replace function public.settle_spars(_uid uuid default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare s navi_spars%rowtype; a int; b int; w uuid; u uuid;
begin
  for s in select * from navi_spars where status = 'active' and (_uid is null or _uid in (challenger, opponent)) for update skip locked loop
    a := greatest(0, spar_xp(s.challenger, (s.starts_at at time zone 'utc')::date, (s.ends_at at time zone 'utc')::date) - s.challenger_base);
    b := greatest(0, spar_xp(s.opponent, (s.starts_at at time zone 'utc')::date, (s.ends_at at time zone 'utc')::date) - s.opponent_base);
    if s.ends_at > now() then
      update navi_spars set challenger_score = a, opponent_score = b where id = s.id;
    else
      w := case when a > b then s.challenger when b > a then s.opponent else null end;
      update navi_spars set challenger_score = a, opponent_score = b, winner = w, status = 'done' where id = s.id;
      foreach u in array array[s.challenger, s.opponent] loop
        perform notify_operator(u, 'NAVI', case when w is null then 'Spar ended in a draw' when w = u then 'Your NAVI won the spar' else 'Your NAVI lost the spar' end,
          'Final score ' || case when u = s.challenger then a || ' to ' || b else b || ' to ' || a end || '.', '/net', 'spar-done:' || s.id);
        perform log_navi_event(u, 'spar', case when w is null then 'drew a spar' when w = u then 'won a spar' else 'lost a spar' end);
      end loop;
    end if;
  end loop;
end; $$;
revoke all on function public.settle_spars(uuid) from public, anon, authenticated;
grant execute on function public.settle_spars(uuid) to service_role;
revoke all on function public.start_spar(uuid), public.answer_spar(uuid, boolean) from public, anon;
grant execute on function public.start_spar(uuid), public.answer_spar(uuid, boolean) to authenticated;

-- Everything the Net screen shows, limited to your circle.
create or replace function public.navi_world()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); ids uuid[];
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform settle_spars(me);
  select array_agg(x) into ids from navi_circle(me) x join profiles p on p.id = x where x = me or p.ai_consent_at is not null;
  return jsonb_build_object(
    'navis', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', p.id, 'navi_name', coalesce(p.navi_name, 'NAVI'), 'operator', p.display_name,
        'level', coalesce(p.navi_level, 1), 'streak', coalesce(p.current_streak, 0),
        'quests_today', (select count(*) from quests q where q.user_id = p.id and q.completed and q.updated_at > now() - interval '24 hours'),
        'quests_recent', (select count(*) from quests q where q.user_id = p.id and q.completed and q.updated_at > now() - interval '3 days'),
        'sparring', exists (select 1 from navi_spars s where s.status = 'active' and p.id in (s.challenger, s.opponent)),
        'color', coalesce(st.color, '#22d3ee'), 'shape', coalesce(st.shape, abs(hashtext(p.id::text)) % 6), 'voice_id', st.voice_id,
        'talks', coalesce(r.talks, 0), 'joke', coalesce(r.joke, '')
      ) order by (p.id = me) desc, p.navi_name), '[]'::jsonb)
      from profiles p
      left join navi_style st on st.user_id = p.id
      left join navi_relations r on r.user_id = me and r.other_id = p.id
      where p.id = any(ids)),
    'events', (select coalesce(jsonb_agg(e), '[]'::jsonb) from (
      select v.user_id, v.body, v.created_at from navi_events v
      where v.user_id = any(ids) and v.created_at > now() - interval '3 days'
      order by v.created_at desc limit 15) e),
    'spars', (select coalesce(jsonb_agg(s), '[]'::jsonb) from (
      select id, challenger, opponent, status, ends_at, challenger_score, opponent_score, winner from navi_spars
      where me in (challenger, opponent) and status <> 'declined'
        and challenger = any(ids) and opponent = any(ids)
      order by created_at desc limit 12) s)
  );
end; $$;
revoke all on function public.navi_world() from public, anon;
grant execute on function public.navi_world() to authenticated;

-- Account deletion covers all of it.
create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members','navi_persona','navi_hangout_memories','navi_offers','navi_routines','navi_events','navi_relations','navi_style','navi_diary'] loop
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
  delete from public.navi_spars where challenger = p_user_id or opponent = p_user_id;
  -- Routines others learned stay theirs, without this person's name on them.
  update public.navi_routines set learned_from = null, learned_from_navi = null where learned_from = p_user_id;

  delete from public.profiles where id = p_user_id;
end;
$$;
