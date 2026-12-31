-- Help build a friend's world: send one of your materials, once a day per friend. Run after worlds.sql.
create table public.world_gifts (
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  day date not null default current_date,
  primary key (from_user, to_user, day)
);
alter table public.world_gifts enable row level security;
revoke all on public.world_gifts from anon, authenticated;
grant all on public.world_gifts to service_role;

create or replace function public.world_gift(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); who text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_user = me or not (p_user in (select navi_circle(me))
      and coalesce((select shared from world_owners where user_id = p_user), false)) then
    raise exception 'That world is private';
  end if;
  insert into world_gifts (from_user, to_user) values (me, p_user) on conflict do nothing;
  if not found then raise exception 'You already sent one today'; end if;
  update world_owners set materials = materials - 1 where user_id = me and materials > 0;
  if not found then raise exception 'You have no materials to send. Clear a Net Run or buy some.'; end if;
  update world_owners set materials = materials + 1 where user_id = p_user;
  select coalesce(nullif(btrim(display_name), ''), 'A friend') into who from profiles where id = me;
  perform notify_operator(p_user, 'social', 'A material for your world', who || ' sent you a build material.', '/worlds', 'gift:' || me || ':' || current_date);
end $$;
revoke all on function public.world_gift(uuid) from public, anon;
grant execute on function public.world_gift(uuid) to authenticated, service_role;
