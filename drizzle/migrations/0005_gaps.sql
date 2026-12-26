-- Full account deletion, and a live feed and hangout. Apply through Lovable.

create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members'] loop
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

  delete from public.profiles where id = p_user_id;
end;
$$;
revoke execute on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;

do $$
declare t text;
begin
  foreach t in array array['operator_feed','navi_companion_threads','navi_companion_messages'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Community safety: block, report, a basic filter, and consent for AI. ---------------
alter table public.profiles add column if not exists ai_consent_at timestamptz;

create table if not exists public.user_blocks (
  blocker_id uuid not null default auth.uid(),
  blocked_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
grant select, insert, delete on public.user_blocks to authenticated;
grant all on public.user_blocks to service_role;
alter table public.user_blocks enable row level security;
create policy "Own blocks" on public.user_blocks for all to authenticated using (auth.uid() = blocker_id) with check (auth.uid() = blocker_id);

create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;
revoke execute on function public.is_blocked(uuid, uuid) from public, anon;
grant execute on function public.is_blocked(uuid, uuid) to authenticated, service_role;

-- Blocking ends any follow between the two, which also ends Navi hangouts.
create or replace function public.after_block()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  delete from public.operator_follows where (follower_id = new.blocker_id and following_id = new.blocked_id)
    or (follower_id = new.blocked_id and following_id = new.blocker_id);
  return new;
end;
$$;
create trigger trg_after_block after insert on public.user_blocks for each row execute function public.after_block();

create policy "Not between blocked" on public.operator_follows as restrictive for insert to authenticated
  with check (not public.is_blocked(follower_id, following_id));
create policy "Not between blocked" on public.navi_message_threads as restrictive for all to authenticated
  using (not public.is_blocked(sender_user_id, receiver_user_id)) with check (not public.is_blocked(sender_user_id, receiver_user_id));
-- Security definer, because the blocked thread is hidden from the person writing to it.
create or replace function public.thread_is_blocked(_thread uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.navi_message_threads t where t.id = _thread and public.is_blocked(t.sender_user_id, t.receiver_user_id));
$$;
revoke execute on function public.thread_is_blocked(uuid) from public, anon;
grant execute on function public.thread_is_blocked(uuid) to authenticated, service_role;
create policy "Not between blocked" on public.navi_messages as restrictive for insert to authenticated
  with check (not public.thread_is_blocked(thread_id));
create policy "Hide blocked" on public.operator_feed as restrictive for select to authenticated
  using (not public.is_blocked(auth.uid(), operator_id));
create policy "Not at blocked" on public.operator_feed as restrictive for insert to authenticated
  with check (content_type <> 'CHALLENGE' or not public.is_blocked(operator_id, nullif(metadata->>'challenged_id','')::uuid));
create policy "Hide blocked" on public.feed_replies as restrictive for select to authenticated
  using (not public.is_blocked(auth.uid(), operator_id));

-- One report per person per item, and the owner hears about it.
create unique index if not exists reported_content_once on public.reported_content (reporter_id, content_type, content_id);
create or replace function public.tell_admins_of_report()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare a record;
begin
  begin
    for a in select user_id from public.admin_users loop
      perform public.notify_operator(a.user_id, 'REPORT', 'New report to review', coalesce(new.reason, new.content_type), '/admin', 'report:' || new.id);
    end loop;
  exception when others then raise warning 'report notice failed: %', sqlerrm;
  end;
  return new;
end;
$$;
create trigger trg_tell_admins after insert on public.reported_content for each row execute function public.tell_admins_of_report();

-- A basic filter for what other people can see. Reports and blocking do the rest.
create or replace function public.reject_abuse()
returns trigger language plpgsql set search_path to 'public' as $$
declare v_text text;
begin
  v_text := case tg_table_name when 'profiles' then concat_ws(' ', to_jsonb(new)->>'display_name', to_jsonb(new)->>'navi_name')
    else to_jsonb(new)->>'content' end;
  if v_text ~* '\m(n[i1]gg(er|a)s?|f[a@]gg?[o0]ts?|k[i1]kes?|sp[i1]cs?|ch[i1]nks?|tr[a@]nn(y|ies)|r[e3]t[a@]rds?|kys|kill yourself|child porn|cp links?|rape (you|her|him|them))\M' then
    raise exception 'That breaks the community rules';
  end if;
  return new;
end;
$$;
create trigger trg_reject_abuse before insert or update of content on public.operator_feed for each row execute function public.reject_abuse();
create trigger trg_reject_abuse before insert or update of content on public.feed_replies for each row execute function public.reject_abuse();
create trigger trg_reject_abuse before insert or update of content on public.navi_messages for each row execute function public.reject_abuse();
create trigger trg_reject_abuse before insert or update of display_name, navi_name on public.profiles for each row execute function public.reject_abuse();

-- Navi only writes missions and recaps for people who agreed to AI processing.
create or replace function public.claim_rhythm()
returns table(user_id uuid, kind text) language sql security definer set search_path to 'public' as $$
  with due as (
    select p.id, public.operator_today(p.id) as day, (now() at time zone public.operator_tz(p.id)) as local, p.notification_settings as s
    from public.profiles p
    where p.onboarding_done and p.ai_consent_at is not null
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
