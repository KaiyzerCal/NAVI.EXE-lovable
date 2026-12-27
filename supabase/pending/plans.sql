-- Navis plan real missions: find a time both people are free, remind both, pay both when done.

create table public.navi_availability (
  user_id uuid primary key default auth.uid(),
  days int[] not null default '{0,1,2,3,4,5,6}' check (days <@ '{0,1,2,3,4,5,6}'::int[]),
  slots text[] not null default '{afternoon,evening}' check (slots <@ '{morning,lunch,afternoon,evening}'::text[]),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.navi_availability to authenticated;
grant all on public.navi_availability to service_role;
alter table public.navi_availability enable row level security;
create policy "Own availability" on public.navi_availability for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.navi_plans (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null,
  to_user uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  starts_at timestamptz not null,
  status text not null default 'proposed' check (status in ('proposed','accepted','declined','cancelled','done')),
  from_done boolean not null default false,
  to_done boolean not null default false,
  paid boolean not null default false,
  from_reminder uuid,
  to_reminder uuid,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
grant select on public.navi_plans to authenticated;
grant all on public.navi_plans to service_role;
alter table public.navi_plans enable row level security;
create policy "Own plans" on public.navi_plans for select to authenticated using (auth.uid() in (from_user, to_user));
create trigger trg_reject_abuse before insert on public.navi_plans for each row execute function public.reject_abuse();

-- Is this moment inside the hours this person said they're free, in their own time zone?
create or replace function public.slot_ok(_user uuid, _at timestamptz)
returns boolean language plpgsql stable security definer set search_path to 'public' as $$
declare l timestamp := _at at time zone operator_tz(_user); h int := extract(hour from _at at time zone operator_tz(_user));
  d int[]; s text[]; slot text;
begin
  select days, slots into d, s from navi_availability where user_id = _user;
  d := coalesce(d, '{0,1,2,3,4,5,6}'); s := coalesce(s, '{afternoon,evening}');
  slot := case when h between 7 and 11 then 'morning' when h between 12 and 13 then 'lunch'
    when h between 14 and 16 then 'afternoon' when h between 17 and 20 then 'evening' end;
  return slot is not null and slot = any(s) and extract(dow from l)::int = any(d);
end; $$;

create or replace function public.next_plan_time(_a uuid, _b uuid, _after timestamptz)
returns timestamptz language sql stable security definer set search_path to 'public' as $$
  select t from generate_series(date_trunc('hour', greatest(_after, now() + interval '1 hour')) + interval '1 hour', now() + interval '14 days', interval '1 hour') t
  where slot_ok(_a, t) and slot_ok(_b, t)
    and not exists (select 1 from navi_plans p where p.status in ('proposed','accepted')
      and (p.from_user in (_a, _b) or p.to_user in (_a, _b)) and p.starts_at between t - interval '2 hours' and t + interval '2 hours')
    and not exists (select 1 from reminders r where r.user_id in (_a, _b) and r.due_at between t - interval '30 minutes' and t + interval '30 minutes')
  order by t limit 1;
$$;
revoke all on function public.slot_ok(uuid, timestamptz), public.next_plan_time(uuid, uuid, timestamptz) from public, anon, authenticated;

create or replace function public.plan_when(_at timestamptz, _user uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select to_char(_at at time zone operator_tz(_user), 'FMDay FMHH12:MI AM');
$$;
revoke all on function public.plan_when(timestamptz, uuid) from public, anon, authenticated;

create or replace function public.propose_plan(p_friend uuid, p_title text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); t timestamptz; v_id uuid; who text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_friend = me or p_friend not in (select navi_circle(me)) then raise exception 'You can only plan with your party, guild or friends'; end if;
  if (select count(*) from navi_plans where from_user = me and status in ('proposed','accepted') and starts_at > now()) >= 5 then
    raise exception 'You already have 5 missions planned';
  end if;
  t := next_plan_time(me, p_friend, now());
  if t is null then raise exception 'No time works for you both in the next two weeks. Check your free times.'; end if;
  insert into navi_plans (from_user, to_user, title, starts_at) values (me, p_friend, btrim(p_title), t) returning id into v_id;
  select coalesce(navi_name, 'A NAVI') into who from profiles where id = me;
  perform notify_operator(p_friend, 'NAVI', who || ' found a time for a mission', btrim(p_title) || ', ' || plan_when(t, p_friend), '/net', 'plan:' || v_id);
  return v_id;
end; $$;

create or replace function public.another_plan_time(p_plan uuid)
returns timestamptz language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); p navi_plans%rowtype; other uuid; t timestamptz; who text;
begin
  select * into p from navi_plans where id = p_plan for update;
  if p.id is null or me is null or me not in (p.from_user, p.to_user) or p.status <> 'proposed' then raise exception 'That mission is no longer open'; end if;
  other := case when me = p.from_user then p.to_user else p.from_user end;
  if other not in (select navi_circle(me)) then raise exception 'That mission is no longer open'; end if;
  t := next_plan_time(me, other, p.starts_at);
  if t is null then raise exception 'No later time works for you both'; end if;
  -- Whoever asked for a new time is now the one waiting for a yes.
  update navi_plans set from_user = me, to_user = other, starts_at = t where id = p.id;
  select coalesce(navi_name, 'A NAVI') into who from profiles where id = me;
  perform notify_operator(other, 'NAVI', who || ' suggests another time', p.title || ', ' || plan_when(t, other), '/net', 'plan:' || p.id, interval '2 minutes');
  return t;
end; $$;

create or replace function public.answer_plan(p_plan uuid, p_accept boolean)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); p navi_plans%rowtype; mine text; theirs text; r1 uuid; r2 uuid;
begin
  select * into p from navi_plans where id = p_plan for update;
  if p.id is null or me is null or p.to_user <> me or p.status <> 'proposed' or p.starts_at < now() then raise exception 'That mission is no longer open'; end if;
  if not p_accept then update navi_plans set status = 'declined' where id = p.id; return 'declined'; end if;
  if p.from_user not in (select navi_circle(me)) then raise exception 'That mission is no longer open'; end if;
  select coalesce(display_name, navi_name, 'your friend') into mine from profiles where id = p.to_user;
  select coalesce(display_name, navi_name, 'your friend') into theirs from profiles where id = p.from_user;
  insert into reminders (user_id, text, due_at) values (p.from_user, left('Mission with ' || mine || ' soon: ' || p.title, 160), greatest(now(), p.starts_at - interval '30 minutes')) returning id into r1;
  insert into reminders (user_id, text, due_at) values (p.to_user, left('Mission with ' || theirs || ' soon: ' || p.title, 160), greatest(now(), p.starts_at - interval '30 minutes')) returning id into r2;
  update navi_plans set status = 'accepted', from_reminder = r1, to_reminder = r2 where id = p.id;
  perform notify_operator(p.from_user, 'NAVI', 'Mission is on', p.title || ', ' || plan_when(p.starts_at, p.from_user), '/net', 'plan-on:' || p.id);
  perform log_navi_event(p.from_user, 'plan', 'planned a mission with a friend');
  perform log_navi_event(p.to_user, 'plan', 'planned a mission with a friend');
  return 'accepted';
end; $$;

create or replace function public.cancel_plan(p_plan uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); p navi_plans%rowtype;
begin
  select * into p from navi_plans where id = p_plan for update;
  if p.id is null or me is null or me not in (p.from_user, p.to_user) or p.status not in ('proposed','accepted') or p.from_done or p.to_done then
    raise exception 'That mission can''t be cancelled';
  end if;
  update navi_plans set status = 'cancelled' where id = p.id;
  delete from reminders where id in (p.from_reminder, p.to_reminder) and sent_at is null;
  perform notify_operator(case when me = p.from_user then p.to_user else p.from_user end, 'NAVI', 'Mission cancelled', p.title, '/net', 'plan-off:' || p.id);
end; $$;

create or replace function public.finish_plan(p_plan uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); p navi_plans%rowtype; u uuid; v_xp int; v_level int; pay boolean;
begin
  select * into p from navi_plans where id = p_plan for update;
  if p.id is null or me is null or me not in (p.from_user, p.to_user) or p.status <> 'accepted' then raise exception 'That mission is no longer open'; end if;
  if now() < p.starts_at then raise exception 'You can check in once the mission starts'; end if;
  if now() > p.starts_at + interval '48 hours' then raise exception 'This mission has expired'; end if;
  if me = p.from_user then p.from_done := true; else p.to_done := true; end if;
  update navi_plans set from_done = p.from_done, to_done = p.to_done where id = p.id;
  perform log_navi_event(me, 'mission', 'did their part of a shared mission');
  if not (p.from_done and p.to_done) then
    perform notify_operator(case when me = p.from_user then p.to_user else p.from_user end, 'NAVI', 'Your partner checked in', p.title || ' is waiting on you.', '/net', 'plan-half:' || p.id);
    return 'waiting';
  end if;
  -- One paid mission per pair a day, so two accounts can't print rewards.
  perform pg_advisory_xact_lock(hashtext('plan-pay:' || least(p.from_user, p.to_user)::text || greatest(p.from_user, p.to_user)::text));
  pay := not exists (select 1 from navi_plans x where x.paid and x.starts_at > now() - interval '24 hours'
    and least(x.from_user, x.to_user) = least(p.from_user, p.to_user) and greatest(x.from_user, x.to_user) = greatest(p.from_user, p.to_user));
  update navi_plans set status = 'done', paid = pay where id = p.id;
  if pay then
    perform set_config('app.bypass_economy_guard', 'on', true);
    foreach u in array array[p.from_user, p.to_user] loop
      select coalesce(operator_xp, 0) + 50, coalesce(operator_level, 1) into v_xp, v_level from profiles where id = u;
      while v_xp >= (v_level + 1) * 500 loop v_xp := v_xp - (v_level + 1) * 500; v_level := v_level + 1; end loop;
      update profiles set xp_total = coalesce(xp_total, 0) + 50, operator_xp = v_xp, operator_level = v_level,
        navi_level = navi_level_from_xp(coalesce(xp_total, 0) + 50) where id = u;
      insert into activity_log (user_id, event_type, description, xp_amount) values (u, 'party_mission', 'Mission together: ' || p.title, 50);
    end loop;
    perform set_config('app.bypass_economy_guard', '', true);
  end if;
  foreach u in array array[p.from_user, p.to_user] loop
    perform notify_operator(u, 'NAVI', 'Mission complete', p.title || case when pay then ' (+50 XP)' else '' end, '/net', 'plan-done:' || p.id);
  end loop;
  return 'done';
end; $$;
revoke all on function public.propose_plan(uuid, text), public.another_plan_time(uuid), public.answer_plan(uuid, boolean), public.cancel_plan(uuid), public.finish_plan(uuid) from public, anon;
grant execute on function public.propose_plan(uuid, text), public.another_plan_time(uuid), public.answer_plan(uuid, boolean), public.cancel_plan(uuid), public.finish_plan(uuid) to authenticated;

-- Account deletion covers both.
create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members','navi_persona','navi_hangout_memories','navi_offers','navi_routines','navi_events','navi_relations','navi_style','navi_diary','xp_grants','navi_availability'] loop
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

-- The community word filter also covers mission titles.
create or replace function public.reject_abuse()
returns trigger language plpgsql set search_path to 'public' as $$
declare v_text text;
begin
  v_text := case tg_table_name when 'profiles' then concat_ws(' ', to_jsonb(new)->>'display_name', to_jsonb(new)->>'navi_name')
    else coalesce(to_jsonb(new)->>'content', to_jsonb(new)->>'title') end;
  if v_text ~* '\m(n[i1]gg(er|a)s?|f[a@]gg?[o0]ts?|k[i1]kes?|sp[i1]cs?|ch[i1]nks?|tr[a@]nn(y|ies)|r[e3]t[a@]rds?|kys|kill yourself|child porn|cp links?|rape (you|her|him|them))\M' then
    raise exception 'That breaks the community rules';
  end if;
  return new;
end;
$$;
