-- What each Navi says out loud, and its temperament, visible to itself and its operator's circle.
create table public.navi_lines (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  lines jsonb not null default '{}',
  source text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.navi_lines enable row level security;
revoke all on public.navi_lines from anon, authenticated;
grant all on public.navi_lines to service_role;

create or replace function public.navi_speech(p_ids uuid[])
returns table (user_id uuid, personality text, lines jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.navi_personality, coalesce(l.lines, '{}'::jsonb)
  from profiles p left join navi_lines l on l.user_id = p.id
  where auth.uid() is not null and p.id = any(p_ids[1:10])
    and (p.id = auth.uid() or p.id in (select navi_circle(auth.uid())));
$$;
revoke all on function public.navi_speech(uuid[]) from public, anon;
grant execute on function public.navi_speech(uuid[]) to authenticated, service_role;
