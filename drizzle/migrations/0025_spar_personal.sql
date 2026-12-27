-- Spars from 1 to 24 hours, and quests drawn from each side's own life.
alter table public.navi_spars drop constraint if exists navi_spars_hours_check;
alter table public.navi_spars add constraint navi_spars_hours_check check (hours between 1 and 24);

-- Personal quest names stay in a table no client can read.
create table public.spar_lists (
  spar_id uuid not null references public.navi_spars(id) on delete cascade,
  user_id uuid not null,
  quests jsonb not null,
  primary key (spar_id, user_id)
);
alter table public.spar_lists enable row level security;
revoke all on public.spar_lists from anon, authenticated;
grant all on public.spar_lists to service_role;

create or replace function public.set_spar_lists(p_spar uuid, p_challenger jsonb, p_opponent jsonb)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare s navi_spars%rowtype;
begin
  select * into s from navi_spars where id = p_spar for update;
  if s.id is null or s.status <> 'pending' then return false; end if;
  insert into spar_lists (spar_id, user_id, quests) values (s.id, s.challenger, p_challenger), (s.id, s.opponent, p_opponent)
    on conflict (spar_id, user_id) do nothing;
  return true;
end; $$;
revoke all on function public.set_spar_lists(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.set_spar_lists(uuid, jsonb, jsonb) to service_role;

drop function public.start_spar(uuid, text);
create or replace function public.start_spar(p_opponent uuid, p_arena text default 'mix', p_hours int default 3)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); who text; h int := least(24, greatest(1, coalesce(p_hours, 3)));
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_opponent = me or p_opponent not in (select navi_circle(me)) then raise exception 'You can only spar with your party, guild or friends'; end if;
  perform pg_advisory_xact_lock(hashtext('spar:' || least(me, p_opponent)::text || greatest(me, p_opponent)::text));
  if exists (select 1 from navi_spars where status in ('pending','active')
      and ((challenger = me and opponent = p_opponent) or (challenger = p_opponent and opponent = me))) then
    raise exception 'You two already have a match going';
  end if;
  if (select count(*) from navi_spars where challenger = me and status in ('pending','active')) >= 3 then
    raise exception 'Finish a match first (3 at a time)';
  end if;
  insert into navi_spars (challenger, opponent, quests, hours) values (me, p_opponent, spar_quests(p_arena), h);
  select coalesce(navi_name, 'A NAVI') into who from profiles where id = me;
  perform notify_operator(p_opponent, 'NAVI', who || ' wants to spar',
    'Three matched quests, ' || h || case when h = 1 then ' hour.' else ' hours.' end || ' Read them before you accept.', '/net', 'spar:' || me, interval '10 minutes');
  return 'sent';
end; $$;
revoke all on function public.start_spar(uuid, text, int) from public, anon;
grant execute on function public.start_spar(uuid, text, int) to authenticated;

-- My quests and ticks. The other side's quests show only as short labels: to the person
-- challenged, and to the challenger once the match is accepted.
create or replace function public.spar_sheet()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(s.id, jsonb_build_object(
    'quests', coalesce((select l.quests from spar_lists l where l.spar_id = s.id and l.user_id = auth.uid()), s.quests),
    'their_quests', case when auth.uid() = s.opponent or s.status in ('active', 'done') then
      (select jsonb_agg(jsonb_build_object('name', q ->> 'label', 'points', (q ->> 'points')::int))
       from spar_lists l, jsonb_array_elements(l.quests) q where l.spar_id = s.id and l.user_id <> auth.uid()) end,
    'mine', (select coalesce(jsonb_agg(idx order by idx), '[]'::jsonb) from spar_done d where d.spar_id = s.id and d.user_id = auth.uid()),
    'theirs', (select coalesce(jsonb_agg(idx order by idx), '[]'::jsonb) from spar_done d where d.spar_id = s.id and d.user_id <> auth.uid()))), '{}'::jsonb)
  from (select id, quests, status, opponent from navi_spars
        where auth.uid() in (challenger, opponent) and quests is not null and status <> 'declined'
        order by created_at desc limit 12) s;
$$;
revoke all on function public.spar_sheet() from public, anon;
grant execute on function public.spar_sheet() to authenticated;
