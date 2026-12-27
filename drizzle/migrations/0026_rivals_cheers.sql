-- Rivalry records, cheers and halfway check-ins.

create or replace function public.spar_rivals()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.last_at desc), '[]'::jsonb) from (
    select case when s.challenger = auth.uid() then s.opponent else s.challenger end as other,
      count(*) filter (where s.winner = auth.uid()) as wins,
      count(*) filter (where s.winner is not null and s.winner <> auth.uid()) as losses,
      count(*) filter (where s.winner is null) as draws,
      (array_agg(s.hours order by s.created_at desc))[1] as hours,
      max(s.created_at) as last_at
    from navi_spars s where auth.uid() in (s.challenger, s.opponent) and s.status = 'done'
    group by 1
  ) r;
$$;
revoke all on function public.spar_rivals() from public, anon;
grant execute on function public.spar_rivals() to authenticated;

-- One cheer per friend per day.
create table public.navi_cheers (
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (from_user, to_user, day)
);
alter table public.navi_cheers enable row level security;
revoke all on public.navi_cheers from anon, authenticated;
grant all on public.navi_cheers to service_role;

create or replace function public.cheer_friend(p_friend uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); mine text; theirs text; who text; busy boolean; n int;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_friend = me or p_friend not in (select navi_circle(me)) then raise exception 'You can only cheer your party, guild or friends'; end if;
  insert into navi_cheers (from_user, to_user, day) values (me, p_friend, operator_today(me)) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return 'already'; end if;
  select coalesce(navi_name, 'A NAVI'), coalesce(display_name, 'A friend') into mine, who from profiles where id = me;
  select coalesce(navi_name, 'NAVI') into theirs from profiles where id = p_friend;
  busy := exists (select 1 from navi_spars where status = 'active' and p_friend in (challenger, opponent));
  perform notify_operator(p_friend, 'NAVI', theirs || ' passed on a cheer',
    who || ' and ' || mine || case when busy then ' are cheering you on in your spar.' else ' are cheering you on.' end, '/net?cheer=1', 'cheer:' || me);
  return 'sent';
end; $$;
revoke all on function public.cheer_friend(uuid) from public, anon;
grant execute on function public.cheer_friend(uuid) to authenticated;

-- Navi steps in: halfway through a spar, and mid-afternoon when no habit is done yet.
alter table public.navi_spars add column halfway_at timestamptz;
create table public.day_checkins (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);
alter table public.day_checkins enable row level security;
revoke all on public.day_checkins from anon, authenticated;
grant all on public.day_checkins to service_role;

create or replace function public.navi_step_in()
returns void language plpgsql security definer set search_path to 'public' as $$
declare s navi_spars%rowtype; u record; side uuid; n int; v_left int;
begin
  for s in update navi_spars set halfway_at = now()
      where status = 'active' and halfway_at is null and quests is not null
        and now() >= starts_at + (ends_at - starts_at) / 2 and now() < ends_at
      returning * loop
    foreach side in array array[s.challenger, s.opponent] loop
      select 3 - count(*) into n from spar_done where spar_id = s.id and user_id = side;
      if n > 0 then
        perform notify_operator(side, 'NAVI', 'Halfway through your spar',
          n || case when n = 1 then ' quest' else ' quests' end || ' left. Open The Net to see them or set a reminder.', '/net', 'spar-half:' || s.id);
      end if;
    end loop;
  end loop;
  for u in select distinct h.user_id from habits h
      where extract(hour from now() at time zone operator_tz(h.user_id)) between 14 and 15
        and extract(dow from operator_today(h.user_id))::int = any(h.days)
        and not exists (select 1 from day_checkins d where d.user_id = h.user_id and d.day = operator_today(h.user_id))
        and not exists (select 1 from habit_checks c where c.user_id = h.user_id and c.day = operator_today(h.user_id) and c.done) loop
    begin
      insert into day_checkins (user_id, day) values (u.user_id, operator_today(u.user_id)) on conflict do nothing;
      select count(*) into v_left from habits h where h.user_id = u.user_id and extract(dow from operator_today(u.user_id))::int = any(h.days);
      perform notify_operator(u.user_id, 'REMINDER', 'Still time today',
        v_left || case when v_left = 1 then ' habit' else ' habits' end || ' left and none done yet. Tap to set an evening reminder.', '/?remind=day', 'day-half:' || operator_today(u.user_id));
    exception when others then
      raise warning 'day check-in failed: %', sqlerrm;
    end;
  end loop;
end; $$;
revoke all on function public.navi_step_in() from public, anon, authenticated;
grant execute on function public.navi_step_in() to service_role;

-- Same as before, plus the step-ins.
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
  if _uid is null then
    begin
      perform navi_step_in();
    exception when others then
      raise warning 'step in failed: %', sqlerrm;
    end;
  end if;
end; $$;
revoke all on function public.settle_spars(uuid) from public, anon, authenticated;
grant execute on function public.settle_spars(uuid) to service_role;
