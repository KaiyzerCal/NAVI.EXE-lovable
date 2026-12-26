-- The Navi card: a short profile its operator writes or approves. Only an approved
-- card is used in hangouts. Plus each Navi's own notes from hanging out.
create table if not exists public.navi_persona (
  user_id uuid primary key default auth.uid(),
  content text not null default '' check (char_length(content) <= 600),
  shared boolean not null default false,
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.navi_persona to authenticated;
grant all on public.navi_persona to service_role;
alter table public.navi_persona enable row level security;
create policy "Own card" on public.navi_persona for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create trigger trg_reject_abuse before insert or update of content on public.navi_persona for each row execute function public.reject_abuse();

create table if not exists public.navi_hangout_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  about_ids uuid[] not null default '{}',
  content text not null check (char_length(content) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists navi_hangout_memories_user_idx on public.navi_hangout_memories (user_id, created_at desc);
grant select, delete on public.navi_hangout_memories to authenticated;
grant all on public.navi_hangout_memories to service_role;
alter table public.navi_hangout_memories enable row level security;
create policy "Read own memories" on public.navi_hangout_memories for select to authenticated using (auth.uid() = user_id);
create policy "Forget own memories" on public.navi_hangout_memories for delete to authenticated using (auth.uid() = user_id);

-- Account deletion covers both.
create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members','navi_persona','navi_hangout_memories'] loop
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

  delete from public.profiles where id = p_user_id;
end;
$$;
revoke execute on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;
