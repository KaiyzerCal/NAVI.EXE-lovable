-- A person can tell their own Navi what to change before it writes again. Run after oasis.sql.
-- The note is only ever read by the server's AI step for that person's Navi.
alter table public.oasis_pioneers add column note text check (char_length(note) <= 300);

create or replace function public.oasis_note(p_realm uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r oasis_realms := oasis_mine(p_realm, me);
begin
  update oasis_pioneers set note = nullif(left(btrim(p_note), 300), '') where realm_id = r.id and user_id = me;
end $$;

revoke all on function public.oasis_note(uuid, text) from public, anon;
grant execute on function public.oasis_note(uuid, text) to authenticated;
