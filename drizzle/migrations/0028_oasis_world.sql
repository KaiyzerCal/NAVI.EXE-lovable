-- The Oasis world: each person sees a picture before approving, and only what both approve becomes a
-- landmark with its description, picture and place on the map. Run after oasis.sql.
-- Pictures are drawn only from Oasis design text.

create table public.oasis_landmarks (
  id uuid primary key default gen_random_uuid(),
  realm_id uuid not null references public.oasis_realms(id) on delete cascade,
  n int not null,
  design jsonb not null,
  picture uuid not null,  -- the oasis_pictures subject both people saw
  talk jsonb not null default '[]',
  founded_at timestamptz not null default now(),
  unique (realm_id, n)
);

-- One picture per design or offered version. url stays null while it is being painted.
create table public.oasis_pictures (
  subject uuid primary key,
  realm_id uuid not null references public.oasis_realms(id) on delete cascade,
  url text,
  busy_until timestamptz
);

do $$
declare t text;
begin
  foreach t in array array['oasis_landmarks','oasis_pictures'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Whatever both people approve joins the world, with the picture of the version they approved.
create or replace function public.oasis_add_landmark()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stage = 'founded' and old.stage <> 'founded' then
    insert into oasis_landmarks (realm_id, n, design, picture)
    values (new.id, (select coalesce(max(n), 0) + 1 from oasis_landmarks where realm_id = new.id), new.record,
      coalesce((select id from oasis_messages where realm_id = new.id and status = 'approved' and design is not null
        and version = new.version order by created_at desc limit 1), gen_random_uuid()));
  end if;
  return new;
end $$;
create trigger oasis_landmark after update of stage on public.oasis_realms
  for each row execute function public.oasis_add_landmark();

insert into public.oasis_landmarks (realm_id, n, design, picture)
  select id, 1, record, gen_random_uuid() from public.oasis_realms where stage = 'founded' and record is not null;

-- After a landmark, both people choose to build the next. The same rules start over.
create or replace function public.oasis_build_next(p_realm uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r oasis_realms := oasis_mine(p_realm, me);
begin
  if r.stage <> 'founded' then raise exception 'Not at this step'; end if;
  if me = any(r.wants_more) then return; end if;
  if cardinality(r.wants_more) = 0 then
    update oasis_realms set wants_more = array[me] where id = r.id;
    perform notify_operator(case when me = r.founder then r.partner else r.founder end, 'social', 'Oasis',
      'Your partner wants to build the next thing.', '/oasis', 'oasis:' || r.id);
    return;
  end if;
  update oasis_landmarks set talk = (
      select coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'decision', decision, 'body', body) order by created_at), '[]')
      from oasis_messages where realm_id = r.id and status = 'approved')
    where realm_id = r.id and n = (select max(n) from oasis_landmarks where realm_id = r.id);
  delete from oasis_designs where realm_id = r.id;
  delete from oasis_messages where realm_id = r.id;
  delete from oasis_approvals where realm_id = r.id;
  update oasis_realms set stage = 'designing', turn = null, version = 0, proposal = null, proposal_by = null,
    vetoed = 0, turn_limit = 6, wants_more = '{}', record = null where id = r.id;
  perform oasis_log(r.id, 'Both chose to build the next thing');
end $$;

-- The world as this person may see it. It stays visible after a quest ends. A picture of a draft
-- or a sealed design is returned only to the person whose Navi wrote it.
create or replace function public.oasis_world()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not oasis_allowed(me) then return jsonb_build_object('landmarks', '[]'::jsonb, 'pictures', '{}'::jsonb); end if;
  return jsonb_build_object(
    'landmarks', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'n', l.n, 'design', l.design, 'picture', l.picture) order by l.founded_at, l.n)
      from oasis_landmarks l join oasis_realms r on r.id = l.realm_id
      where me in (r.founder, r.partner) and not oasis_blocked(r.founder, r.partner)), '[]'),
    'pictures', coalesce((select jsonb_object_agg(p.subject, p.url)
      from oasis_pictures p join oasis_realms r on r.id = p.realm_id
      where p.url is not null and me in (r.founder, r.partner) and not oasis_blocked(r.founder, r.partner)
        and (exists (select 1 from oasis_landmarks l where l.picture = p.subject)
          or exists (select 1 from oasis_messages m where m.id = p.subject and (m.user_id = me or m.status = 'approved'))
          or exists (select 1 from oasis_designs d where d.id = p.subject and (d.user_id = me
            or (select count(*) from oasis_designs x where x.realm_id = d.realm_id and x.status = 'approved') = 2)))), '{}'));
end $$;

-- Server only: may this person have this painted now? Takes one of the day's 30 calls.
create or replace function public.oasis_paint_claim(p_subject uuid, p_caller uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rid uuid; d jsonb; owner uuid; open boolean;
begin
  select realm_id, design into rid, d from oasis_landmarks where picture = p_subject;
  if found then
    open := true;
  else
    select x.realm_id, x.design, x.user_id,
        (select count(*) from oasis_designs y where y.realm_id = x.realm_id and y.status = 'approved') = 2
      into rid, d, owner, open
      from oasis_designs x where x.id = p_subject and x.status <> 'rejected';
    if not found then
      select realm_id, design, user_id, status = 'approved' into rid, d, owner, open
        from oasis_messages where id = p_subject and status <> 'rejected' and design is not null;
    end if;
  end if;
  if rid is null then raise exception 'Nothing to paint'; end if;
  perform oasis_mine(rid, p_caller);
  if not open and owner <> p_caller then raise exception 'That is still sealed'; end if;
  if exists (select 1 from oasis_pictures where subject = p_subject and (url is not null or busy_until > clock_timestamp())) then
    return null;
  end if;
  if (select count(*) from oasis_calls where realm_id = rid and at > now() - interval '24 hours') >= 30 then
    raise exception 'This realm has used its 30 AI calls for today';
  end if;
  insert into oasis_calls (realm_id) values (rid);
  insert into oasis_pictures (subject, realm_id, busy_until) values (p_subject, rid, clock_timestamp() + interval '3 minutes')
    on conflict (subject) do update set busy_until = excluded.busy_until;
  return jsonb_build_object('design', d);
end $$;

-- p_url null frees the slot after a failed try.
create or replace function public.oasis_paint_save(p_subject uuid, p_url text)
returns void language sql security definer set search_path = public as $$
  update oasis_pictures set url = p_url, busy_until = null where subject = p_subject and url is null;
$$;

revoke all on function public.oasis_add_landmark(), public.oasis_paint_claim(uuid, uuid), public.oasis_paint_save(uuid, text)
  from public, anon, authenticated;
grant execute on function public.oasis_paint_claim(uuid, uuid), public.oasis_paint_save(uuid, text) to service_role;
revoke all on function public.oasis_build_next(uuid), public.oasis_world() from public, anon;
grant execute on function public.oasis_build_next(uuid), public.oasis_world() to authenticated;
