-- Your own world, and the globe of worlds. Earn a building spot, buy materials, design with your Navi,
-- approve the picture. Elite needs no spot. Listed free builders need neither spot nor materials.
-- Nobody reads or writes these tables directly. Run after oasis.sql.

create table public.world_owners (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  materials int not null default 0 check (materials >= 0),
  shared boolean not null default false
);
create table public.world_free_builders (user_id uuid primary key references public.profiles(id) on delete cascade);
-- The two people already building the Oasis keep building as before.
insert into public.world_free_builders
  select u from (select founder u from public.oasis_realms where stage not in ('declined', 'closed')
    union select partner from public.oasis_realms where stage not in ('declined', 'closed')) x
  on conflict do nothing;

create table public.world_builds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  design jsonb,
  picture text,
  status text not null default 'drawing' check (status in ('drawing', 'draft', 'built', 'discarded', 'failed')),
  created_at timestamptz not null default clock_timestamp(),
  built_at timestamptz
);
create index world_builds_user on public.world_builds (user_id, created_at);

do $$
declare t text;
begin
  foreach t in array array['world_owners','world_free_builders','world_builds'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- The numbers. Change them here.
create or replace function public.world_rules(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'free', f.free, 'elite', f.elite,
    'builds_per_day', case when f.free then 10 when f.elite then 5 else 2 end,
    -- Each try costs a design and a picture, so tries are limited too.
    'tries_per_day', case when f.free then 15 when f.elite then 15 else 6 end,
    'spots', case when f.free or f.elite then null
      else 1 + coalesce(p.navi_level, 1) / 5 + coalesce(p.quests_completed, 0) / 10 end,
    'price_codex', 50, 'price_cali', 5)
  from profiles p,
    lateral (select exists (select 1 from world_free_builders w where w.user_id = p.id) free,
      coalesce(p.subscription_tier, '') = 'elite' elite) f
  where p.id = p_user;
$$;

-- Why this person can't build right now, or null.
create or replace function public.world_blocker(p_user uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare rules jsonb := world_rules(p_user); built int;
begin
  select count(*) into built from world_builds where user_id = p_user and status = 'built' and built_at > now() - interval '24 hours';
  if built >= (rules->>'builds_per_day')::int then return 'You have used today''s builds. More open up tomorrow.'; end if;
  if rules->>'spots' is not null and (select count(*) from world_builds where user_id = p_user and status = 'built') >= (rules->>'spots')::int then
    return 'No open building spot. Level up or finish quests to earn one.';
  end if;
  if not (rules->>'free')::boolean and coalesce((select materials from world_owners where user_id = p_user), 0) < 1 then
    return 'You need build materials from the Shop.';
  end if;
  return null;
end $$;

-- Server only: take one of today's tries before any AI is called.
create or replace function public.world_begin(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare why text; new_id uuid; name text;
begin
  if (select ai_consent_at from profiles where id = p_user) is null then raise exception 'Agree to AI features first'; end if;
  insert into world_owners (user_id) values (p_user) on conflict do nothing;
  perform 1 from world_owners where user_id = p_user for update;
  why := world_blocker(p_user);
  if why is not null then raise exception '%', why; end if;
  if (select count(*) from world_builds where user_id = p_user and created_at > now() - interval '24 hours')
      >= (world_rules(p_user)->>'tries_per_day')::int then
    raise exception 'You have used today''s AI allowance. More opens up tomorrow.';
  end if;
  if exists (select 1 from world_builds where user_id = p_user and status = 'drawing' and created_at > now() - interval '3 minutes') then
    raise exception 'Your Navi is already working on one';
  end if;
  update world_builds set status = 'discarded' where user_id = p_user and status = 'draft';
  insert into world_builds (user_id) values (p_user) returning id into new_id;
  select coalesce(nullif(btrim(navi_name), ''), 'NAVI') into name from profiles where id = p_user;
  return jsonb_build_object('id', new_id, 'navi_name', name,
    'built', (select coalesce(jsonb_agg(design->>'look'), '[]') from
      (select design from world_builds where user_id = p_user and status = 'built' order by built_at desc limit 20) b));
end $$;

-- Server only. A missing design or picture marks the try as failed; it still counted.
create or replace function public.world_save(p_id uuid, p_design jsonb, p_picture text)
returns void language sql security definer set search_path = public as $$
  update world_builds set design = p_design, picture = p_picture,
    status = case when p_design is null or p_picture is null then 'failed' else 'draft' end
  where id = p_id and status = 'drawing';
$$;

-- Approving the picture is what builds it. Materials are spent here, not before.
create or replace function public.world_build(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); why text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform 1 from world_owners where user_id = me for update;
  if not exists (select 1 from world_builds where id = p_id and user_id = me and status = 'draft') then
    raise exception 'That design is not waiting';
  end if;
  why := world_blocker(me);
  if why is not null then raise exception '%', why; end if;
  if not (world_rules(me)->>'free')::boolean then
    update world_owners set materials = materials - 1 where user_id = me;
  end if;
  update world_builds set status = 'built', built_at = clock_timestamp() where id = p_id;
end $$;

create or replace function public.world_discard(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update world_builds set status = 'discarded' where id = p_id and user_id = auth.uid() and status = 'draft';
end $$;

create or replace function public.world_share(p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into world_owners (user_id, shared) values (auth.uid(), coalesce(p_on, false))
    on conflict (user_id) do update set shared = excluded.shared;
end $$;

-- What is standing in one world. Only approved pieces.
create or replace function public.world_places(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'n', n, 'design', design, 'picture', id, 'url', picture, 'built_at', built_at) order by n), '[]')
  from (select *, row_number() over (order by built_at) n from world_builds where user_id = p_user and status = 'built') b;
$$;

create or replace function public.world_state()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  return world_rules(me) || jsonb_build_object(
    'me', me,
    'materials', coalesce((select materials from world_owners where user_id = me), 0),
    'shared', coalesce((select shared from world_owners where user_id = me), false),
    'navi', (select coalesce(nullif(btrim(navi_name), ''), 'NAVI') from profiles where id = me),
    'built_today', (select count(*) from world_builds where user_id = me and status = 'built' and built_at > now() - interval '24 hours'),
    'tries_today', (select count(*) from world_builds where user_id = me and created_at > now() - interval '24 hours'),
    'blocker', world_blocker(me),
    'places', world_places(me),
    'draft', (select jsonb_build_object('id', id, 'design', design, 'url', picture) from world_builds
      where user_id = me and status = 'draft' order by created_at desc limit 1),
    -- Friends, party and guild who turned sharing on. Blocked people are never in the circle.
    'others', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(nullif(btrim(p.display_name), ''), 'Operator'),
        'navi', coalesce(nullif(btrim(p.navi_name), ''), 'NAVI'),
        'places', (select count(*) from world_builds b where b.user_id = p.id and b.status = 'built')))
      from navi_circle(me) c join profiles p on p.id = c join world_owners w on w.user_id = p.id
      where p.id <> me and w.shared), '[]'),
    'oasis_places', (select count(*) from oasis_landmarks l join oasis_realms r on r.id = l.realm_id
      where me in (r.founder, r.partner) and not oasis_blocked(r.founder, r.partner)));
end $$;

create or replace function public.world_visit(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_user is distinct from me and not (p_user in (select navi_circle(me))
      and coalesce((select shared from world_owners where user_id = p_user), false)) then
    raise exception 'That world is private';
  end if;
  return world_places(p_user);
end $$;

-- The shop sells build materials for either currency. Everything else is unchanged.
create or replace function public.purchase_shop_item(p_item_id text)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_cost integer; v_currency text; v_balance integer;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  case p_item_id
    when 'streak_shield'  then v_cost := 150; v_currency := 'codex';
    when 'xp_boost'       then v_cost := 200; v_currency := 'codex';
    when 'quest_slot'     then v_cost := 300; v_currency := 'codex';
    when 'memory_reset'   then v_cost := 100; v_currency := 'codex';
    when 'title_shadow'   then v_cost := 500; v_currency := 'codex';
    when 'premium_frame'  then v_cost := 10;  v_currency := 'cali';
    when 'double_xp'      then v_cost := 25;  v_currency := 'cali';
    when 'elite_trial'    then v_cost := 15;  v_currency := 'cali';
    when 'build_materials'      then v_cost := (world_rules(auth.uid())->>'price_codex')::int; v_currency := 'codex';
    when 'build_materials_cali' then v_cost := (world_rules(auth.uid())->>'price_cali')::int; v_currency := 'cali';
    else raise exception 'Unknown shop item: %', p_item_id;
  end case;

  -- Locked, so two taps can't spend the same balance twice.
  if v_currency = 'codex' then
    select codex_points into v_balance from public.profiles where id = auth.uid() for update;
  else
    select cali_coins into v_balance from public.profiles where id = auth.uid() for update;
  end if;
  if coalesce(v_balance, 0) < v_cost then raise exception 'Insufficient funds'; end if;

  perform set_config('app.bypass_economy_guard', 'on', true);
  if v_currency = 'codex' then
    update public.profiles set codex_points = codex_points - v_cost where id = auth.uid();
  else
    update public.profiles set cali_coins = cali_coins - v_cost where id = auth.uid();
  end if;

  case p_item_id
    when 'streak_shield' then
      update public.profiles set streak_freeze_count = coalesce(streak_freeze_count, 0) + 1 where id = auth.uid();
    when 'xp_boost' then
      insert into public.buffs (user_id, name, description, effect_type, stat_affected, modifier_value, duration_hours, source, expires_at)
        values (auth.uid(), 'XP Boost', '1.5× XP for 24 hours', 'buff', 'xp_multiplier', 150, 24, 'shop', now() + interval '24 hours');
    when 'quest_slot' then
      insert into public.buffs (user_id, name, description, effect_type, stat_affected, modifier_value, duration_hours, source, expires_at)
        values (auth.uid(), 'Quest Slot', 'Extra quest slot for 7 days', 'buff', 'quest_slots', 1, 168, 'shop', now() + interval '168 hours');
    when 'memory_reset' then
      delete from public.navi_core_memory where user_id = auth.uid();
    when 'title_shadow' then
      update public.profiles set custom_title = 'Shadow Operative' where id = auth.uid();
    when 'premium_frame' then
      update public.profiles set has_premium_frame = true where id = auth.uid();
    when 'double_xp' then
      insert into public.buffs (user_id, name, description, effect_type, stat_affected, modifier_value, duration_hours, source, expires_at)
        values (auth.uid(), 'Double XP', '2× XP for 48 hours', 'buff', 'xp_multiplier', 200, 48, 'shop', now() + interval '48 hours');
    when 'elite_trial' then
      insert into public.buffs (user_id, name, description, effect_type, stat_affected, modifier_value, duration_hours, source, expires_at)
        values (auth.uid(), 'Elite Skin Trial', '7-day access to Elite skins', 'buff', 'skin_trial', 7, 168, 'shop', now() + interval '168 hours');
    else
      insert into public.world_owners (user_id, materials) values (auth.uid(), 1)
        on conflict (user_id) do update set materials = world_owners.materials + 1;
  end case;
end $function$;

revoke all on function public.world_rules(uuid), public.world_blocker(uuid), public.world_places(uuid),
  public.world_begin(uuid), public.world_save(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.world_begin(uuid), public.world_save(uuid, jsonb, text) to service_role;
revoke all on function public.world_build(uuid), public.world_discard(uuid), public.world_share(boolean),
  public.world_state(), public.world_visit(uuid) from public, anon;
grant execute on function public.world_build(uuid), public.world_discard(uuid), public.world_share(boolean),
  public.world_state(), public.world_visit(uuid) to authenticated;
