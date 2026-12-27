-- Rules of engagement: both sides get the same three quests, seen before accepting.
-- Only those score. Spars started before this keep the old XP scoring (quests is null).

alter table public.navi_spars add column quests jsonb;

create table public.spar_done (
  spar_id uuid not null references public.navi_spars(id) on delete cascade,
  user_id uuid not null,
  idx int not null check (idx between 0 and 2),
  at timestamptz not null default clock_timestamp(),
  primary key (spar_id, user_id, idx)
);
alter table public.spar_done enable row level security;
revoke all on public.spar_done from anon, authenticated;
grant all on public.spar_done to service_role;

-- One easy (100), one medium (150), one hard (200) quest.
create or replace function public.spar_quests(p_arena text)
returns jsonb language plpgsql volatile set search_path to 'public' as $$
declare
  pool jsonb := '{
    "body": [["Drink two glasses of water","Stretch for 5 minutes","Stand up and move for 5 minutes"],
             ["Take a 15 minute walk","Do 30 squats, in as many sets as you like","Stretch for 15 minutes"],
             ["Work out for 30 minutes","Walk 4,000 steps","Cook a meal with a vegetable in it"]],
    "mind": [["Write down three things you are grateful for","Sit quietly for 5 minutes","Write tomorrow''s top task"],
             ["Read 10 pages","Write a 10 minute journal entry","Learn something new for 15 minutes"],
             ["Focus on one task for 30 minutes without your phone","Practice a skill for 30 minutes","Read for 30 minutes"]],
    "life": [["Make your bed or clear your desk","Send a kind message to someone","Put away five things"],
             ["Tidy one room for 15 minutes","Clear 10 old emails or messages","Plan your meals for tomorrow"],
             ["Finish a chore you have been putting off","Spend 30 minutes on your most important task","Review your spending for the week"]]
  }';
  arenas text[] := array['body','mind','life'];
  shift int := floor(random() * 3)::int;
  out jsonb := '[]';
  list jsonb;
begin
  for i in 0..2 loop
    list := pool -> (case when p_arena = any(arenas) then p_arena else arenas[1 + (i + shift) % 3] end) -> i;
    out := out || jsonb_build_object('name', list ->> floor(random() * jsonb_array_length(list))::int, 'points', 100 + i * 50);
  end loop;
  return out;
end; $$;
revoke all on function public.spar_quests(text) from public, anon, authenticated;

drop function public.start_spar(uuid);
create or replace function public.start_spar(p_opponent uuid, p_arena text default 'mix')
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
  insert into navi_spars (challenger, opponent, quests) values (me, p_opponent, spar_quests(p_arena));
  select coalesce(navi_name, 'A NAVI') into who from profiles where id = me;
  perform notify_operator(p_opponent, 'NAVI', who || ' wants to spar', 'Three matched quests, three hours. Read them before you accept.', '/net', 'spar:' || me, interval '10 minutes');
  return 'sent';
end; $$;

create or replace function public.answer_spar(p_spar uuid, p_accept boolean)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); s navi_spars%rowtype; who text;
begin
  select * into s from navi_spars where id = p_spar for update;
  if s.id is null or s.opponent <> me or s.status <> 'pending' then raise exception 'That match is no longer open'; end if;
  if not p_accept then update navi_spars set status = 'declined' where id = s.id; return 'declined'; end if;
  if s.challenger not in (select navi_circle(me)) then raise exception 'That match is no longer open'; end if;
  update navi_spars set status = 'active', starts_at = now(), ends_at = now() + make_interval(hours => s.hours) where id = s.id;
  select coalesce(navi_name, 'A NAVI') into who from profiles where id = me;
  perform notify_operator(s.challenger, 'NAVI', who || ' accepted your spar', 'The match is on. Your three quests are waiting.', '/net', 'spar-on:' || s.id);
  return 'started';
end; $$;

-- Points from matched quests, plus a loaded chip once at least one quest is done.
create or replace function public.spar_points(p_spar uuid, p_user uuid)
returns int language sql stable security definer set search_path to 'public' as $$
  select case when count(d.idx) = 0 then 0 else
    sum((s.quests -> d.idx ->> 'points')::int)::int
    + coalesce((select bonus from navi_chips c where c.user_id = p_user and c.spar_id = p_spar), 0) end
  from spar_done d join navi_spars s on s.id = d.spar_id where d.spar_id = p_spar and d.user_id = p_user;
$$;
revoke all on function public.spar_points(uuid, uuid) from public, anon, authenticated;

create or replace function public.settle_spars(_uid uuid default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare s navi_spars%rowtype; a int; b int; w uuid; u uuid;
begin
  for s in select * from navi_spars where status = 'active' and (_uid is null or _uid in (challenger, opponent)) for update skip locked loop
    if s.quests is null then
      a := spar_xp_between(s.challenger, s.starts_at, s.ends_at);
      b := spar_xp_between(s.opponent, s.starts_at, s.ends_at);
      if a > 0 then a := a + coalesce((select bonus from navi_chips where user_id = s.challenger and spar_id = s.id), 0); end if;
      if b > 0 then b := b + coalesce((select bonus from navi_chips where user_id = s.opponent and spar_id = s.id), 0); end if;
    else
      a := spar_points(s.id, s.challenger);
      b := spar_points(s.id, s.opponent);
    end if;
    if s.ends_at > now() then
      update navi_spars set challenger_score = a, opponent_score = b where id = s.id;
    else
      w := case when a > b then s.challenger when b > a then s.opponent else null end;
      -- Level on points: whoever got there first.
      if w is null and a > 0 and s.quests is not null then
        select user_id into w from spar_done where spar_id = s.id group by user_id order by max(at) limit 1;
      end if;
      update navi_spars set challenger_score = a, opponent_score = b, winner = w, status = 'done' where id = s.id;
      update navi_chips set used = true where spar_id = s.id;
      foreach u in array array[s.challenger, s.opponent] loop
        perform notify_operator(u, 'NAVI', case when w is null then 'Spar ended in a draw' when w = u then 'Your NAVI won the spar' else 'Your NAVI lost the spar' end,
          'Final score ' || case when u = s.challenger then a || ' to ' || b else b || ' to ' || a end || '.', '/net', 'spar-done:' || s.id);
        perform log_navi_event(u, 'spar', case when w is null then 'drew a spar' when w = u then 'won a spar' else 'lost a spar' end);
      end loop;
    end if;
  end loop;
end; $$;

create or replace function public.mark_spar_quest(p_spar uuid, p_idx int, p_done boolean default true)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); s navi_spars%rowtype;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select * into s from navi_spars where id = p_spar for update;
  if s.id is null or me not in (s.challenger, s.opponent) or s.status <> 'active' or s.ends_at <= now()
     or s.quests is null or p_idx is null or p_idx not between 0 and 2 then
    raise exception 'That match is no longer open';
  end if;
  if p_done then insert into spar_done (spar_id, user_id, idx) values (s.id, me, p_idx) on conflict do nothing;
  else delete from spar_done where spar_id = s.id and user_id = me and idx = p_idx; end if;
  perform settle_spars(me);
  return 'ok';
end; $$;

-- The quests and ticks for my matches.
create or replace function public.spar_sheet()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(s.id, jsonb_build_object(
    'quests', s.quests,
    'mine', (select coalesce(jsonb_agg(idx order by idx), '[]'::jsonb) from spar_done d where d.spar_id = s.id and d.user_id = auth.uid()),
    'theirs', (select coalesce(jsonb_agg(idx order by idx), '[]'::jsonb) from spar_done d where d.spar_id = s.id and d.user_id <> auth.uid()))), '{}'::jsonb)
  from (select id, quests from navi_spars
        where auth.uid() in (challenger, opponent) and quests is not null and status <> 'declined'
        order by created_at desc limit 12) s;
$$;

revoke all on function public.start_spar(uuid, text), public.answer_spar(uuid, boolean), public.mark_spar_quest(uuid, int, boolean), public.spar_sheet() from public, anon;
grant execute on function public.start_spar(uuid, text), public.answer_spar(uuid, boolean), public.mark_spar_quest(uuid, int, boolean), public.spar_sheet() to authenticated;
revoke all on function public.settle_spars(uuid) from public, anon, authenticated;
grant execute on function public.settle_spars(uuid) to service_role;
