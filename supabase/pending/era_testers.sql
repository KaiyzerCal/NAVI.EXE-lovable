-- Era testers: people who may play Eras 1 and 2 without any admin power.
-- Rows are added by hand in the database; nobody can add themselves.
create table if not exists public.era_testers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.era_testers enable row level security;
revoke all on public.era_testers from anon, authenticated;

create or replace function public.can_play_eras()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and (public.is_admin(auth.uid()) or exists (select 1 from public.era_testers where user_id = auth.uid()));
$$;
revoke execute on function public.can_play_eras() from public, anon;
grant execute on function public.can_play_eras() to authenticated;

-- Their own saves, for Eras 1 and 2 and the one Navi they share (era 0).
drop policy if exists "admin keeps own era save" on public.era_saves;
drop policy if exists "player keeps own era save" on public.era_saves;
create policy "player keeps own era save" on public.era_saves for all to authenticated
  using (user_id = auth.uid() and public.can_play_eras() and (era between 0 and 2 or public.is_admin(auth.uid())))
  with check (user_id = auth.uid() and public.can_play_eras() and (era between 0 and 2 or public.is_admin(auth.uid())));

-- Testers may see the game's pictures, never the concept art.
drop policy if exists "testers read game art" on storage.objects;
create policy "testers read game art" on storage.objects for select to authenticated
  using (bucket_id = 'era-art' and name like 'game/%' and public.can_play_eras());
