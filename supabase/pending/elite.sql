-- Elite: calendar-aware days, campaigns and away missions.

-- The calendar link is a secret, so only the server can ever read it.
create table public.calendar_links (
  user_id uuid primary key,
  url text not null,
  synced_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
grant all on public.calendar_links to service_role;
alter table public.calendar_links enable row level security;

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  busy boolean not null default true
);
create index on public.calendar_events (user_id, starts_at);
grant select on public.calendar_events to authenticated;
grant all on public.calendar_events to service_role;
alter table public.calendar_events enable row level security;
create policy "Own calendar events" on public.calendar_events for select to authenticated using (auth.uid() = user_id);

create or replace function public.calendar_status()
returns table(connected boolean, synced_at timestamptz, error text)
language sql stable security definer set search_path to 'public' as $$
  select true, l.synced_at, l.error from public.calendar_links l where l.user_id = auth.uid();
$$;
revoke all on function public.calendar_status() from public, anon;
grant execute on function public.calendar_status() to authenticated;

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  goal text not null check (char_length(goal) <= 300),
  title text not null,
  weeks integer not null check (weeks between 2 and 8),
  week integer not null default 1,
  outline jsonb not null default '[]',
  status text not null default 'active' check (status in ('active','done','stopped')),
  next_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on public.campaigns (user_id, status);
grant select on public.campaigns to authenticated;
grant all on public.campaigns to service_role;
alter table public.campaigns enable row level security;
create policy "Own campaigns" on public.campaigns for select to authenticated using (auth.uid() = user_id);

alter table public.quests add column if not exists campaign_id uuid, add column if not exists campaign_week integer;

create table public.away_missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  ask text not null check (char_length(ask) <= 400),
  status text not null default 'running' check (status in ('running','done','failed')),
  report text,
  sources jsonb not null default '[]',
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.away_missions (user_id, created_at desc);
grant select, delete on public.away_missions to authenticated;
grant all on public.away_missions to service_role;
alter table public.away_missions enable row level security;
create policy "Own away missions" on public.away_missions for select to authenticated using (auth.uid() = user_id);
create policy "Delete own away missions" on public.away_missions for delete to authenticated using (auth.uid() = user_id);

-- Mission times now steer around both people's calendars. Only the chosen time is ever shared.
create or replace function public.next_plan_time(_a uuid, _b uuid, _after timestamptz)
returns timestamptz language sql stable security definer set search_path to 'public' as $$
  select t from generate_series(date_trunc('hour', greatest(_after, now() + interval '1 hour')) + interval '1 hour', now() + interval '14 days', interval '1 hour') t
  where slot_ok(_a, t) and slot_ok(_b, t)
    and not exists (select 1 from navi_plans p where p.status in ('proposed','accepted')
      and (p.from_user in (_a, _b) or p.to_user in (_a, _b)) and p.starts_at between t - interval '2 hours' and t + interval '2 hours')
    and not exists (select 1 from reminders r where r.user_id in (_a, _b) and r.due_at between t - interval '30 minutes' and t + interval '30 minutes')
    and not exists (select 1 from calendar_events c where c.user_id in (_a, _b) and c.busy and not c.all_day
      and c.starts_at < t + interval '1 hour' and c.ends_at > t)
  order by t limit 1;
$$;
revoke all on function public.next_plan_time(uuid, uuid, timestamptz) from public, anon, authenticated;

-- Account deletion covers the new tables.
create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members','navi_persona','navi_hangout_memories','navi_offers','navi_routines','navi_events','navi_relations','navi_style','navi_diary','xp_grants','navi_availability','calendar_links','calendar_events','campaigns','away_missions'] loop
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
