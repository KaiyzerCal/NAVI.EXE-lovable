-- Daily loop: a rogue program shows up each day and finished quests delete it.
create table public.net_runs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  damage int not null default 0,
  cleared_at timestamptz,
  primary key (user_id, day)
);
-- A quest strikes once ever, so reopening and finishing it again does nothing.
create table public.net_run_hits (
  quest_id uuid primary key references public.quests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null
);
alter table public.net_runs enable row level security;
alter table public.net_run_hits enable row level security;
revoke all on public.net_runs, public.net_run_hits from anon, authenticated;
grant all on public.net_runs, public.net_run_hits to service_role;

create or replace function public.net_run_program(p_day date)
returns text language sql immutable as $$
  select (array['Static Gremlin','Snooze Worm','Clutter Golem','Doubt Wisp','Lag Leech','Scroll Siren','Excuse Imp'])[1 + (p_day - date '2000-01-01') % 7]
$$;

create or replace function public.net_run_hit()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_day date; v_run net_runs; v_name text;
begin
  -- The fight must never stop a quest from being finished.
  begin
    v_day := operator_today(new.user_id);
    insert into net_run_hits (quest_id, user_id, day) values (new.id, new.user_id, v_day) on conflict do nothing;
    if not found then return new; end if;
    insert into net_runs (user_id, day, damage)
      values (new.user_id, v_day, case when new.type in ('Main', 'Epic', 'Weekly') then 2 else 1 end)
      on conflict (user_id, day) do update set damage = net_runs.damage + excluded.damage
      returning * into v_run;
    if v_run.damage >= 3 and v_run.cleared_at is null then
      update net_runs set cleared_at = now() where user_id = new.user_id and day = v_day;
      insert into world_owners (user_id, materials) values (new.user_id, 1)
        on conflict (user_id) do update set materials = world_owners.materials + 1;
      perform set_config('app.bypass_economy_guard', 'on', true);
      update profiles set codex_points = coalesce(codex_points, 0) + 20 where id = new.user_id;
      perform set_config('app.bypass_economy_guard', '', true);
      select coalesce(nullif(navi_name, ''), 'Your Navi') into v_name from profiles where id = new.user_id;
      insert into activity_log (user_id, event_type, description, xp_amount)
        values (new.user_id, 'net_run_cleared', 'Deleted the ' || net_run_program(v_day) || ' with today''s quests', 0);
      perform notify_operator(new.user_id, 'social', v_name || ': ' || net_run_program(v_day) || ' deleted!',
        'Your quests did it. You got 1 build material and 20 Codex Points.', '/', 'netrun:' || v_day);
    end if;
  exception when others then
    raise warning 'net_run_hit: %', sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists trg_net_run_hit on public.quests;
create trigger trg_net_run_hit after update of completed on public.quests
  for each row when (new.completed and not coalesce(old.completed, false)) execute function public.net_run_hit();

create or replace function public.net_run_today()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_day date; r net_runs; v_run_days int;
begin
  if me is null then raise exception 'Not authenticated'; end if;
  v_day := operator_today(me);
  select * into r from net_runs where user_id = me and day = v_day;
  select count(*) into v_run_days from net_runs where user_id = me and cleared_at is not null and day > v_day - 7;
  return jsonb_build_object('program', net_run_program(v_day), 'hp', 3, 'damage', least(coalesce(r.damage, 0), 3),
    'cleared', r.cleared_at is not null, 'cleared_week', v_run_days);
end $$;

-- ---------- Are people coming back? ----------
create or replace function public.admin_retention()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not is_admin(auth.uid()) then raise exception 'Admins only'; end if;
  return (
    with p as (select id, created_at::date as joined from profiles),
    a as (select distinct user_id, day from xp_ledger)
    select jsonb_build_object(
      'people', (select count(*) from p),
      'new_30d', (select count(*) from p where joined > current_date - 30),
      'active_7d', (select count(distinct user_id) from a where day > current_date - 7),
      'day2_of', (select count(*) from p where joined < current_date - 1),
      'day2_back', (select count(*) from p where joined < current_date - 1 and exists (select 1 from a where a.user_id = p.id and a.day = p.joined + 1)),
      'week2_of', (select count(*) from p where joined <= current_date - 14),
      'week2_back', (select count(*) from p where joined <= current_date - 14 and exists (select 1 from a where a.user_id = p.id and a.day between p.joined + 7 and p.joined + 13)),
      'quests_7d', (select count(*) from activity_log where event_type = 'quest_completed' and created_at > now() - interval '7 days'),
      'runs_cleared_7d', (select count(*) from net_runs where cleared_at > now() - interval '7 days'))
  );
end $$;

revoke all on function public.net_run_hit(), public.net_run_today(), public.admin_retention() from public, anon;
grant execute on function public.net_run_today(), public.admin_retention() to authenticated, service_role;
