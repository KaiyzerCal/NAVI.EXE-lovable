-- Coins bought with money. Only the server, after Stripe confirms, can add or take them back.
create table public.coin_purchases (
  session_id text primary key,
  user_id uuid references public.profiles(id) on delete set null,
  pack text not null,
  coins int not null check (coins > 0),
  cents int not null,
  payment_intent text,
  environment text not null,
  created_at timestamptz not null default now(),
  reversed_at timestamptz
);
create index coin_purchases_intent on public.coin_purchases (payment_intent);
alter table public.coin_purchases enable row level security;
revoke all on public.coin_purchases from anon, authenticated;
grant all on public.coin_purchases to service_role;

-- Stripe can send the same news twice; a checkout is credited once.
create or replace function public.credit_coins(p_session text, p_user uuid, p_pack text, p_coins int, p_cents int, p_intent text, p_env text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = p_user) then raise exception 'No such account'; end if;
  insert into coin_purchases (session_id, user_id, pack, coins, cents, payment_intent, environment)
    values (p_session, p_user, p_pack, p_coins, p_cents, p_intent, p_env) on conflict do nothing;
  if not found then return false; end if;
  perform set_config('app.bypass_economy_guard', 'on', true);
  update profiles set cali_coins = coalesce(cali_coins, 0) + p_coins where id = p_user;
  perform notify_operator(p_user, 'social', 'Coins added', p_coins || ' Cali Coins are in your account.', '/shop', 'coins:' || p_session);
  return true;
end $$;

-- A refund or dispute takes the coins back, as far as they are still unspent.
create or replace function public.reverse_coins(p_intent text)
returns void language plpgsql security definer set search_path = public as $$
declare c coin_purchases;
begin
  update coin_purchases set reversed_at = now() where payment_intent = p_intent and reversed_at is null returning * into c;
  if c.user_id is null then return; end if;
  perform set_config('app.bypass_economy_guard', 'on', true);
  update profiles set cali_coins = greatest(0, coalesce(cali_coins, 0) - c.coins) where id = c.user_id;
end $$;

revoke all on function public.credit_coins(text, uuid, text, int, int, text, text), public.reverse_coins(text) from public, anon, authenticated;
grant execute on function public.credit_coins(text, uuid, text, int, int, text, text), public.reverse_coins(text) to service_role;
