-- Era friends: players (admin and testers) can battle each other's Navi and send programs.
-- Run after era_testers.sql. Only a display name, Navi level and skins are shared.
create or replace function public.is_era_player(who uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin(who) or exists (select 1 from public.era_testers where user_id = who);
$$;
revoke execute on function public.is_era_player(uuid) from public, anon;
grant execute on function public.is_era_player(uuid) to authenticated;

create or replace function public.era_players()
returns table (user_id uuid, name text, level int, skin text, skins jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.display_name, 'Player'),
    coalesce((s.state->>'level')::int, 5), coalesce(s.state->>'skin', 'NAVI'), coalesce(s.state->'skins', '["NAVI"]'::jsonb)
  from public.profiles p
  join public.era_saves s on s.user_id = p.id and s.era = 0
  where public.can_play_eras() and p.id <> auth.uid() and public.is_era_player(p.id);
$$;
revoke execute on function public.era_players() from public, anon;
grant execute on function public.era_players() to authenticated;

create table if not exists public.era_gifts (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  skin text not null check (char_length(skin) between 1 and 40),
  claimed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.era_gifts enable row level security;
revoke all on public.era_gifts from anon, authenticated;
grant select, insert on public.era_gifts to authenticated;
grant update (claimed) on public.era_gifts to authenticated;

drop policy if exists "see own gifts" on public.era_gifts;
create policy "see own gifts" on public.era_gifts for select to authenticated
  using (public.can_play_eras() and auth.uid() in (from_id, to_id));
drop policy if exists "send a gift" on public.era_gifts;
create policy "send a gift" on public.era_gifts for insert to authenticated
  with check (from_id = auth.uid() and to_id <> auth.uid() and public.can_play_eras() and public.is_era_player(to_id));
drop policy if exists "claim a gift" on public.era_gifts;
create policy "claim a gift" on public.era_gifts for update to authenticated
  using (to_id = auth.uid() and public.can_play_eras()) with check (to_id = auth.uid());
