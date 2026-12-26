-- Finish-Navi database change. Apply through Lovable (not `supabase db push`).

-- 1. Party and guild membership: nobody can make themselves leader ------------
create or replace function public.can_join_party(_party_id uuid, _user_id uuid, _role text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.parties p
    where p.id = _party_id
      and (select count(*) from public.party_members m where m.party_id = p.id) < p.max_members
      and (
        (p.created_by = _user_id and _role in ('leader', 'member'))
        or (p.status = 'open' and _role = 'member')
      )
  );
$$;

create or replace function public.can_join_guild(_guild_id uuid, _user_id uuid, _role text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.guilds g
    where g.id = _guild_id
      and (_role = 'member' or (_role = 'leader' and g.created_by = _user_id))
  );
$$;

drop policy if exists "Users manage own party membership" on public.party_members;
create policy "Users join parties" on public.party_members for insert to authenticated
  with check (auth.uid() = user_id and public.can_join_party(party_id, auth.uid(), role));
create policy "Users leave parties" on public.party_members for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users manage own membership" on public.guild_members;
create policy "Users join guilds" on public.guild_members for insert to authenticated
  with check (auth.uid() = user_id and public.can_join_guild(guild_id, auth.uid(), role));
create policy "Users leave guilds" on public.guild_members for delete to authenticated
  using (auth.uid() = user_id);

-- The old party payout trusted an XP pool the creator could set to anything,
-- and could mark another user's quest complete. Shared missions replace it.
revoke execute on function public.complete_party_quest(uuid) from public, anon, authenticated;

-- 2. Shared missions ------------------------------------------------------------
create table public.party_missions (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  xp_reward integer not null default 100 check (xp_reward between 10 and 200),
  status text not null default 'active' check (status in ('active', 'completed')),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create table public.party_mission_checkins (
  mission_id uuid not null references public.party_missions(id) on delete cascade,
  user_id uuid not null,
  note text not null default '' check (char_length(note) <= 280),
  created_at timestamptz not null default now(),
  primary key (mission_id, user_id)
);
grant select, insert, delete on public.party_missions to authenticated;
grant select on public.party_mission_checkins to authenticated;
grant all on public.party_missions, public.party_mission_checkins to service_role;
alter table public.party_missions enable row level security;
alter table public.party_mission_checkins enable row level security;

create policy "Party reads missions" on public.party_missions for select to authenticated
  using (public.is_party_member(party_id, auth.uid()));
create policy "Creator adds missions" on public.party_missions for insert to authenticated
  with check (
    created_by = auth.uid() and status = 'active' and completed_at is null
    and exists (select 1 from public.parties p where p.id = party_id and p.created_by = auth.uid() and p.status = 'open')
  );
create policy "Creator removes unfinished missions" on public.party_missions for delete to authenticated
  using (created_by = auth.uid() and status = 'active');
create policy "Party reads checkins" on public.party_mission_checkins for select to authenticated
  using (exists (select 1 from public.party_missions m where m.id = mission_id and public.is_party_member(m.party_id, auth.uid())));

-- Pays everyone who checked in. Internal: only the two functions below call it.
create or replace function public.pay_party_mission(_mission_id uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_mission public.party_missions;
  v_who record;
  v_paid integer := 0;
  v_xp integer; v_level integer;
begin
  update public.party_missions set status = 'completed', completed_at = now()
    where id = _mission_id and status = 'active' returning * into v_mission;
  if v_mission.id is null then return 0; end if;
  perform set_config('app.bypass_economy_guard', 'on', true);
  for v_who in
    select c.user_id from public.party_mission_checkins c
    join public.party_members m on m.party_id = v_mission.party_id and m.user_id = c.user_id
    where c.mission_id = _mission_id
  loop
    select coalesce(operator_xp, 0) + v_mission.xp_reward, coalesce(operator_level, 1)
      into v_xp, v_level from public.profiles where id = v_who.user_id;
    while v_xp >= (v_level + 1) * 500 loop
      v_xp := v_xp - (v_level + 1) * 500;
      v_level := v_level + 1;
    end loop;
    update public.profiles set
      xp_total = coalesce(xp_total, 0) + v_mission.xp_reward,
      operator_xp = v_xp,
      operator_level = v_level,
      navi_level = public.navi_level_from_xp(coalesce(xp_total, 0) + v_mission.xp_reward),
      codex_points = coalesce(codex_points, 0) + 20,
      cali_coins = coalesce(cali_coins, 0) + 5
      where id = v_who.user_id;
    insert into public.activity_log (user_id, event_type, description, xp_amount)
      values (v_who.user_id, 'party_mission', 'Shared mission complete: ' || v_mission.title, v_mission.xp_reward);
    v_paid := v_paid + 1;
  end loop;
  return v_paid;
end;
$$;
revoke execute on function public.pay_party_mission(uuid) from public, anon, authenticated;

-- Returns true when this check-in finished the mission.
create or replace function public.check_in_party_mission(p_mission_id uuid, p_note text default '')
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  v_mission public.party_missions;
  v_members integer; v_done integer;
begin
  select * into v_mission from public.party_missions where id = p_mission_id for update;
  if v_mission.id is null or v_mission.status <> 'active' then
    raise exception 'Mission not found or already finished';
  end if;
  if not public.is_party_member(v_mission.party_id, auth.uid()) then
    raise exception 'Not a member of this party';
  end if;
  insert into public.party_mission_checkins (mission_id, user_id, note)
    values (p_mission_id, auth.uid(), left(coalesce(p_note, ''), 280))
    on conflict (mission_id, user_id) do nothing;
  select count(*), count(c.user_id) into v_members, v_done
    from public.party_members m
    left join public.party_mission_checkins c on c.mission_id = p_mission_id and c.user_id = m.user_id
    where m.party_id = v_mission.party_id;
  if v_members >= 2 and v_done = v_members then
    perform public.pay_party_mission(p_mission_id);
    return true;
  end if;
  return false;
end;
$$;

-- Leader can close a mission without the stragglers; needs two check-ins.
create or replace function public.finish_party_mission(p_mission_id uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_mission public.party_missions;
  v_done integer;
begin
  select * into v_mission from public.party_missions where id = p_mission_id for update;
  if v_mission.id is null or v_mission.status <> 'active' then
    raise exception 'Mission not found or already finished';
  end if;
  if v_mission.created_by <> auth.uid() or not public.is_party_member(v_mission.party_id, auth.uid()) then
    raise exception 'Only the party leader can finish a mission early';
  end if;
  select count(*) into v_done from public.party_mission_checkins c
    join public.party_members m on m.party_id = v_mission.party_id and m.user_id = c.user_id
    where c.mission_id = p_mission_id;
  if v_done < 2 then raise exception 'At least two members need to check in first'; end if;
  return public.pay_party_mission(p_mission_id);
end;
$$;
revoke execute on function public.check_in_party_mission(uuid, text), public.finish_party_mission(uuid) from public, anon;
grant execute on function public.check_in_party_mission(uuid, text), public.finish_party_mission(uuid) to authenticated;

alter publication supabase_realtime add table public.party_missions, public.party_mission_checkins, public.parties, public.party_members;

-- 3. Season rewards that are actually paid ---------------------------------------
create table public.season_progress (
  user_id uuid not null,
  season integer not null,
  baseline_xp integer not null default 0,
  claimed integer[] not null default '{}',
  primary key (user_id, season)
);
grant select on public.season_progress to authenticated;
grant all on public.season_progress to service_role;
alter table public.season_progress enable row level security;
create policy "Own season progress" on public.season_progress for select to authenticated using (auth.uid() = user_id);
-- Everyone who already exists starts Season 2 at zero.
insert into public.season_progress (user_id, season, baseline_xp)
  select id, 2, coalesce(xp_total, 0) from public.profiles on conflict do nothing;

create or replace function public.claim_season_reward(p_tier integer)
returns integer[] language plpgsql security definer set search_path to 'public' as $$
declare
  -- Must match SEASON_REWARDS in src/lib/season.ts (a test checks it).
  v_kinds text[] := array['xp','codex','xp','codex','codex','xp','codex','xp','codex','cali','xp','codex','xp','codex','codex','xp','codex','xp','codex','cali','xp','codex','xp','codex','codex','xp','codex','xp','codex','cali'];
  v_amounts integer[] := array[50,25,50,25,100,75,25,75,50,10,100,50,100,75,200,100,75,150,100,25,150,100,200,150,300,200,200,200,300,50];
  v_row public.season_progress;
  v_xp integer; v_op integer; v_level integer; v_amount integer;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if now() >= timestamptz '2027-04-01 04:00+00' then raise exception 'Season 2 has ended'; end if;
  if p_tier is null or p_tier < 1 or p_tier > 30 then raise exception 'No such tier'; end if;
  insert into public.season_progress (user_id, season) values (auth.uid(), 2) on conflict do nothing;
  select * into v_row from public.season_progress where user_id = auth.uid() and season = 2 for update;
  select coalesce(xp_total, 0) into v_xp from public.profiles where id = auth.uid();
  if least(30, greatest(v_xp - v_row.baseline_xp, 0) / 100 + 1) < p_tier then raise exception 'Tier not unlocked yet'; end if;
  if p_tier = any(v_row.claimed) then raise exception 'Already claimed'; end if;
  update public.season_progress set claimed = claimed || p_tier where user_id = auth.uid() and season = 2;

  v_amount := v_amounts[p_tier];
  perform set_config('app.bypass_economy_guard', 'on', true);
  if v_kinds[p_tier] = 'xp' then
    select coalesce(operator_xp, 0) + v_amount, coalesce(operator_level, 1) into v_op, v_level
      from public.profiles where id = auth.uid();
    while v_op >= (v_level + 1) * 500 loop
      v_op := v_op - (v_level + 1) * 500;
      v_level := v_level + 1;
    end loop;
    update public.profiles set xp_total = v_xp + v_amount, operator_xp = v_op, operator_level = v_level,
      navi_level = public.navi_level_from_xp(v_xp + v_amount) where id = auth.uid();
    -- Reward XP must not climb the reward track.
    update public.season_progress set baseline_xp = baseline_xp + v_amount where user_id = auth.uid() and season = 2;
  elsif v_kinds[p_tier] = 'codex' then
    update public.profiles set codex_points = coalesce(codex_points, 0) + v_amount where id = auth.uid();
  else
    update public.profiles set cali_coins = coalesce(cali_coins, 0) + v_amount where id = auth.uid();
  end if;
  return v_row.claimed || p_tier;
end;
$$;
revoke execute on function public.claim_season_reward(integer) from public, anon;
grant execute on function public.claim_season_reward(integer) to authenticated;

-- 4. Message push without any secret in the database -----------------------------
alter table public.navi_messages add column if not exists push_sent_at timestamptz;

create or replace function public.notify_new_navi_message()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    perform net.http_post(
      url := 'https://fjkkcrmhptrzobajjsqg.supabase.co/functions/v1/push-new-message',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('message_id', new.id),
      timeout_milliseconds := 15000
    );
  exception when others then
    raise warning 'push notify failed: %', sqlerrm;  -- never block a message
  end;
  return new;
end;
$$;
