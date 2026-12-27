-- One lasting personality per Navi, used in chat, hangouts, the diary and the card.
create table public.navi_voice (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  voice text not null check (char_length(voice) between 1 and 400),
  -- Set when the person writes it themselves; it then stops changing on its own.
  locked boolean not null default false,
  source text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.navi_voice enable row level security;
revoke all on public.navi_voice from anon, authenticated;
grant select on public.navi_voice to authenticated;
grant all on public.navi_voice to service_role;
create policy "Own read" on public.navi_voice for select to authenticated using (auth.uid() = user_id);

-- Write your Navi's personality yourself, or pass nothing to let it grow on its own again.
create or replace function public.set_navi_voice(p_voice text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if coalesce(btrim(p_voice), '') = '' then
    delete from navi_voice where user_id = me;
  else
    insert into navi_voice (user_id, voice, locked) values (me, left(btrim(p_voice), 400), true)
    on conflict (user_id) do update set voice = excluded.voice, locked = true, updated_at = now();
  end if;
end $$;
revoke all on function public.set_navi_voice(text) from public, anon;
grant execute on function public.set_navi_voice(text) to authenticated;
