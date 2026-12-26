-- Things Navis do together: routines they can teach, and offers their operators accept.
create table if not exists public.navi_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  content text not null check (char_length(btrim(content)) between 1 and 600),
  teachable boolean not null default false,
  learned_from uuid,
  learned_from_navi text,
  created_at timestamptz not null default now(),
  unique (user_id, title)
);
grant select, insert, update, delete on public.navi_routines to authenticated;
grant all on public.navi_routines to service_role;
alter table public.navi_routines enable row level security;
create policy "Own routines" on public.navi_routines for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Only the server writes offers; people answer them through answer_navi_offer.
create table if not exists public.navi_offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null check (kind in ('mission', 'routine')),
  from_user uuid,
  from_navi text not null default 'NAVI',
  party_id uuid references public.parties(id) on delete cascade,
  routine_id uuid references public.navi_routines(id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists navi_offers_user_idx on public.navi_offers (user_id, status, created_at desc);
create unique index if not exists navi_offers_routine_once on public.navi_offers (user_id, routine_id) where routine_id is not null;
grant select on public.navi_offers to authenticated;
grant all on public.navi_offers to service_role;
alter table public.navi_offers enable row level security;
create policy "Own offers" on public.navi_offers for select to authenticated using ((select auth.uid()) = user_id);
alter publication supabase_realtime add table public.navi_offers;

-- The abuse filter also reads a routine's title.
create or replace function public.reject_abuse()
returns trigger language plpgsql set search_path to 'public' as $$
declare v_text text;
begin
  v_text := case tg_table_name when 'profiles' then concat_ws(' ', to_jsonb(new)->>'display_name', to_jsonb(new)->>'navi_name')
    else concat_ws(' ', to_jsonb(new)->>'title', to_jsonb(new)->>'content') end;
  if v_text ~* '\m(n[i1]gg(er|a)s?|f[a@]gg?[o0]ts?|k[i1]kes?|sp[i1]cs?|ch[i1]nks?|tr[a@]nn(y|ies)|r[e3]t[a@]rds?|kys|kill yourself|child porn|cp links?|rape (you|her|him|them))\M' then
    raise exception 'That breaks the community rules';
  end if;
  return new;
end;
$$;
create trigger trg_reject_abuse before insert or update of title, content on public.navi_routines for each row execute function public.reject_abuse();

create or replace function public.answer_navi_offer(p_offer_id uuid, p_accept boolean)
returns text language plpgsql security definer set search_path to 'public' as $$
declare o public.navi_offers; r public.navi_routines; v_creator uuid; v_yes int;
begin
  select * into o from public.navi_offers where id = p_offer_id and user_id = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'That offer is no longer open'; end if;
  if not p_accept then
    update public.navi_offers set status = 'declined' where id = o.id;
    return 'declined';
  end if;

  if o.kind = 'routine' then
    select * into r from public.navi_routines where id = o.routine_id and teachable;
    if not found or public.is_blocked(o.user_id, r.user_id) then
      raise exception 'That routine is no longer being shared';
    end if;
    insert into public.navi_routines (user_id, title, content, learned_from, learned_from_navi)
      values (o.user_id, r.title, r.content, r.user_id, o.from_navi)
      on conflict (user_id, title) do nothing;
    update public.navi_offers set status = 'done' where id = o.id;
    return 'learned';
  end if;

  if not public.is_party_member(o.party_id, o.user_id) then raise exception 'You are no longer in that party'; end if;
  -- One person's yes is recorded; the mission starts when a second member agrees.
  select created_by into v_creator from public.parties where id = o.party_id for update;
  update public.navi_offers set status = 'accepted' where id = o.id;
  select count(*) into v_yes from public.navi_offers
    where party_id = o.party_id and kind = 'mission' and title = o.title and status = 'accepted'
      and public.is_party_member(o.party_id, user_id);
  if v_yes < 2 then return 'waiting'; end if;
  if not exists (select 1 from public.party_missions where party_id = o.party_id and status = 'active') then
    insert into public.party_missions (party_id, title, xp_reward, created_by) values (o.party_id, o.title, 100, v_creator);
  end if;
  update public.navi_offers set status = 'done' where party_id = o.party_id and kind = 'mission' and title = o.title and status in ('accepted', 'pending');
  return 'started';
end;
$$;
revoke execute on function public.answer_navi_offer(uuid, boolean) from public, anon;
grant execute on function public.answer_navi_offer(uuid, boolean) to authenticated, service_role;

-- Your Navi cheers you when you do your part.
create or replace function public.navi_cheer()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_navi text; v_title text;
begin
  begin
    select coalesce(nullif(btrim(navi_name), ''), 'NAVI') into v_navi from public.profiles where id = new.user_id;
    select title into v_title from public.party_missions where id = new.mission_id;
    perform public.notify_operator(new.user_id, 'NAVI', v_navi || ': that''s my operator!',
      'You did your part of "' || coalesce(v_title, 'the mission') || '".', '/party', 'cheer:' || new.mission_id);
  exception when others then raise warning 'cheer failed: %', sqlerrm;
  end;
  return new;
end;
$$;
create trigger trg_navi_cheer after insert on public.party_mission_checkins for each row execute function public.navi_cheer();

grant execute on function public.notify_operator(uuid, text, text, text, text, text, interval) to service_role;

-- Account deletion covers both.
create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members','navi_persona','navi_hangout_memories','navi_offers','navi_routines'] loop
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
  -- Routines others learned stay theirs, without this person's name on them.
  update public.navi_routines set learned_from = null, learned_from_navi = null where learned_from = p_user_id;

  delete from public.profiles where id = p_user_id;
end;
$$;
revoke execute on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;
