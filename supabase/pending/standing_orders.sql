-- Standing orders: things Navi does on its own, on a schedule. More unlock as you level.
create table if not exists public.navi_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ask text not null check (char_length(ask) between 3 and 300),
  cadence text not null check (cadence in ('daily', 'weekdays', 'weekly')),
  hour smallint not null check (hour between 0 and 23),
  weekday smallint not null default 1 check (weekday between 0 and 6),
  web boolean not null default false,
  next_run timestamptz not null,
  last_run timestamptz,
  last_report text,
  created_at timestamptz not null default now()
);
create index if not exists navi_orders_due on public.navi_orders (next_run);
alter table public.navi_orders enable row level security;
drop policy if exists "Own orders read" on public.navi_orders;
create policy "Own orders read" on public.navi_orders for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Own orders delete" on public.navi_orders;
create policy "Own orders delete" on public.navi_orders for delete to authenticated using (auth.uid() = user_id);
revoke all on public.navi_orders from anon, authenticated;
grant select, delete on public.navi_orders to authenticated;
grant all on public.navi_orders to service_role;

-- What this person's Navi has unlocked.
create or replace function public.order_limits()
returns table(level int, slots int, web boolean)
language sql stable security definer set search_path = public as $$
  select l.lv,
    case when public.is_admin(auth.uid()) then 10
         else (case when l.lv >= 30 then 5 when l.lv >= 15 then 3 when l.lv >= 5 then 2 else 1 end)
              + (case when l.tier = 'elite' then 3 else 0 end) end,
    public.is_admin(auth.uid()) or l.tier = 'elite' or l.lv >= 10
  from (select greatest(coalesce(operator_level, 1), coalesce(navi_level, 1)) as lv, subscription_tier as tier
        from public.profiles where id = auth.uid()) l
$$;
revoke all on function public.order_limits() from public, anon;
grant execute on function public.order_limits() to authenticated;

create or replace function public.next_order_run(p_tz text, p_cadence text, p_hour int, p_weekday int, p_after timestamptz)
returns timestamptz language plpgsql stable set search_path = public as $$
declare d date := (p_after at time zone p_tz)::date; t timestamptz;
begin
  for i in 0..8 loop
    t := ((d + i) + make_time(p_hour, 0, 0)) at time zone p_tz;
    if t > p_after and (p_cadence = 'daily'
        or (p_cadence = 'weekdays' and extract(isodow from d + i) < 6)
        or (p_cadence = 'weekly' and extract(dow from d + i) = p_weekday)) then
      return t;
    end if;
  end loop;
  return p_after + interval '1 day';
end $$;

create or replace function public.create_order(p_ask text, p_cadence text, p_hour int, p_weekday int default 1, p_web boolean default false)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); lim record; v timestamptz;
begin
  if me is null then raise exception 'Not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext('order:' || me::text));
  select * into lim from public.order_limits();
  if (select count(*) from public.navi_orders where user_id = me) >= lim.slots then
    raise exception 'Your Navi can hold % standing order(s) at this level. Remove one or level up.', lim.slots;
  end if;
  if p_web and not lim.web then raise exception 'Web research unlocks at level 10'; end if;
  v := public.next_order_run(public.operator_tz(me), p_cadence, p_hour, coalesce(p_weekday, 1), now());
  insert into public.navi_orders (user_id, ask, cadence, hour, weekday, web, next_run)
  values (me, left(btrim(p_ask), 300), p_cadence, p_hour, coalesce(p_weekday, 1), coalesce(p_web, false), v);
  return v;
end $$;
revoke all on function public.create_order(text, text, int, int, boolean) from public, anon;
grant execute on function public.create_order(text, text, int, int, boolean) to authenticated;

-- Hands due orders to the server once each, moving them to their next time first.
create or replace function public.claim_due_orders(p_limit int default 20)
returns setof public.navi_orders language sql security definer set search_path = public as $$
  update public.navi_orders o
     set next_run = public.next_order_run(public.operator_tz(o.user_id), o.cadence, o.hour, o.weekday, now()), last_run = now()
   where o.id in (
     select d.id from public.navi_orders d join public.profiles p on p.id = d.user_id
     where d.next_run <= now() and p.ai_consent_at is not null and p.last_active > now() - interval '14 days'
     order by d.next_run limit p_limit for update of d skip locked)
  returning o.*
$$;
revoke all on function public.claim_due_orders(int) from public, anon, authenticated;
grant execute on function public.claim_due_orders(int) to service_role;
