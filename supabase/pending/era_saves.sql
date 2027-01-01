-- Progress for the admin-only era preview games.
create table if not exists public.era_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  era int not null,
  state jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, era),
  constraint era_saves_size check (pg_column_size(state) < 20000)
);
alter table public.era_saves enable row level security;
grant select, insert, update, delete on public.era_saves to authenticated;
grant all on public.era_saves to service_role;
drop policy if exists "admin keeps own era save" on public.era_saves;
create policy "admin keeps own era save" on public.era_saves for all to authenticated
  using (user_id = auth.uid() and public.is_admin(auth.uid()))
  with check (user_id = auth.uid() and public.is_admin(auth.uid()));
