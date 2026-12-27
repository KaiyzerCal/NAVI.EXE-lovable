-- The Oasis, first version: two Navis agree on one First Beacon.
--
-- Nobody reads or writes these tables directly. People use the functions below, which decide what each
-- of them may see; the server's AI step uses three service-only functions. Nothing here can edit a
-- Navi's words: a draft can only be approved or rejected.
--
-- Off switch: oasis_config.mode is 'off' (nothing runs), 'test' (only oasis_testers) or 'on'.
-- It installs as 'off'.

create table public.oasis_config (
  one boolean primary key default true check (one),
  mode text not null default 'off' check (mode in ('off', 'test', 'on'))
);
insert into public.oasis_config default values;

create table public.oasis_testers (user_id uuid primary key references public.profiles(id) on delete cascade);

create table public.oasis_realms (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Genesis',
  founder uuid not null references public.profiles(id) on delete cascade,
  partner uuid not null references public.profiles(id) on delete cascade,
  stage text not null default 'invited'
    check (stage in ('invited', 'personalities', 'designing', 'negotiating', 'review', 'paused', 'founded', 'declined', 'closed')),
  turn uuid,
  version int not null default 0,
  proposal jsonb,
  proposal_by uuid,
  vetoed int not null default 0,
  turn_limit int not null default 6,
  wants_more uuid[] not null default '{}',
  record jsonb,
  created_at timestamptz not null default now(),
  check (founder <> partner)
);

create table public.oasis_pioneers (
  realm_id uuid not null references public.oasis_realms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  navi_name text,
  personality text,
  confirmed_at timestamptz,
  busy_until timestamptz,
  primary key (realm_id, user_id)
);

create table public.oasis_designs (
  id uuid primary key default gen_random_uuid(),
  realm_id uuid not null references public.oasis_realms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  design jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  created_at timestamptz not null default clock_timestamp()
);
-- One waiting or sealed design per Navi, so a double tap can't make two.
create unique index oasis_designs_one on public.oasis_designs (realm_id, user_id) where status <> 'rejected';

create table public.oasis_messages (
  id uuid primary key default gen_random_uuid(),
  realm_id uuid not null references public.oasis_realms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  decision text not null check (decision in ('propose', 'counter', 'accept')),
  body text not null check (char_length(body) between 1 and 700),
  design jsonb,
  version int not null default 0,
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz
);
create unique index oasis_messages_one_draft on public.oasis_messages (realm_id) where status = 'draft';

create table public.oasis_approvals (
  realm_id uuid not null references public.oasis_realms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  version int not null,
  at timestamptz not null default now(),
  primary key (realm_id, user_id, version)
);

create table public.oasis_events (
  id bigint generated always as identity primary key,
  realm_id uuid not null references public.oasis_realms(id) on delete cascade,
  body text not null,
  at timestamptz not null default clock_timestamp()
);

create table public.oasis_calls (
  id bigint generated always as identity primary key,
  realm_id uuid not null references public.oasis_realms(id) on delete cascade,
  at timestamptz not null default clock_timestamp()
);

do $$
declare t text;
begin
  foreach t in array array['oasis_config','oasis_testers','oasis_realms','oasis_pioneers','oasis_designs','oasis_messages','oasis_approvals','oasis_events','oasis_calls'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

create or replace function public.oasis_allowed(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from oasis_config c where c.mode = 'on'
    or (c.mode = 'test' and exists (select 1 from oasis_testers where user_id = p_user)));
$$;

create or replace function public.oasis_name(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(nullif(btrim(navi_name), ''), 'NAVI') from profiles where id = p_user), 'NAVI');
$$;

create or replace function public.oasis_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

create or replace function public.oasis_log(p_realm uuid, p_body text)
returns void language sql security definer set search_path = public as $$
  insert into oasis_events (realm_id, body) values (p_realm, p_body);
$$;

-- The realm, locked, only if this person is one of its two and may act in it.
create or replace function public.oasis_mine(p_realm uuid, p_user uuid)
returns public.oasis_realms language plpgsql security definer set search_path = public as $$
declare r oasis_realms;
begin
  if p_user is null then raise exception 'Not signed in'; end if;
  if not oasis_allowed(p_user) then raise exception 'The Oasis is switched off'; end if;
  select * into r from oasis_realms where id = p_realm and p_user in (founder, partner) for update;
  if not found then raise exception 'That realm is not yours'; end if;
  if oasis_blocked(r.founder, r.partner) then raise exception 'That realm is closed'; end if;
  return r;
end $$;

create or replace function public.oasis_invite(p_friend uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); new_id uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not oasis_allowed(me) or not oasis_allowed(p_friend) then raise exception 'The Oasis is switched off'; end if;
  if p_friend = me or p_friend not in (select navi_circle(me)) then raise exception 'You can only invite your party, guild or friends'; end if;
  if (select count(*) from profiles where id in (me, p_friend) and ai_consent_at is not null) < 2 then
    raise exception 'You both need to have agreed to AI features first';
  end if;
  perform pg_advisory_xact_lock(hashtext('oasis'));
  if exists (select 1 from oasis_realms where stage not in ('declined', 'closed')
      and (me in (founder, partner) or p_friend in (founder, partner))) then
    raise exception 'One of you already has a realm';
  end if;
  insert into oasis_realms (founder, partner) values (me, p_friend) returning id into new_id;
  insert into oasis_pioneers (realm_id, user_id) values (new_id, me), (new_id, p_friend);
  perform oasis_log(new_id, oasis_name(me) || ' was invited to found Genesis with ' || oasis_name(p_friend));
  perform notify_operator(p_friend, 'social', 'An Oasis invitation', oasis_name(me) || ' wants to found Genesis with your Navi.', '/oasis', 'oasis:' || new_id);
  return new_id;
end $$;

create or replace function public.oasis_answer(p_realm uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r oasis_realms := oasis_mine(p_realm, me);
begin
  if r.stage <> 'invited' or me <> r.partner then raise exception 'There is no invitation waiting for you'; end if;
  update oasis_realms set stage = case when p_accept then 'personalities' else 'declined' end where id = r.id;
  perform oasis_log(r.id, oasis_name(me) || case when p_accept then ' accepted' else ' declined' end);
  perform notify_operator(r.founder, 'social', 'Oasis', oasis_name(me) || case when p_accept then ' accepted your invitation.' else ' declined your invitation.' end, '/oasis', 'oasis:' || r.id);
end $$;

-- Either person can end the realm at any point before it is founded.
create or replace function public.oasis_leave(p_realm uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  -- Allowed even when switched off or blocked.
  update oasis_realms set stage = 'closed' where id = p_realm and me in (founder, partner) and stage not in ('founded', 'declined', 'closed');
  if not found then raise exception 'There is nothing to leave'; end if;
  perform oasis_log(p_realm, oasis_name(me) || ' ended the quest');
end $$;

-- You read your Navi's public personality, then confirm that exact text for the other person to see.
create or replace function public.oasis_confirm_personality(p_realm uuid, p_seen text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r oasis_realms := oasis_mine(p_realm, me); v text;
begin
  if r.stage <> 'personalities' then raise exception 'Not at this step'; end if;
  select voice into v from navi_voice where user_id = me;
  if v is null then raise exception 'Your Navi has no personality yet'; end if;
  if v is distinct from p_seen then raise exception 'It changed. Read it again before confirming'; end if;
  update oasis_pioneers set personality = v, navi_name = oasis_name(me), confirmed_at = now() where realm_id = r.id and user_id = me;
  perform oasis_log(r.id, oasis_name(me) || ' is ready');
  if (select count(*) from oasis_pioneers where realm_id = r.id and confirmed_at is not null) = 2 then
    update oasis_realms set stage = 'designing' where id = r.id;
    perform oasis_log(r.id, 'Both Navis can now design, sealed from each other');
  end if;
end $$;

-- After a message counts: whose turn is next, or pause when both have used their turns.
create or replace function public.oasis_pass(p_realm uuid, p_next uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r oasis_realms; used int;
begin
  select * into r from oasis_realms where id = p_realm;
  select count(*) into used from oasis_messages where realm_id = p_realm and user_id = p_next and status = 'approved';
  if used >= r.turn_limit then
    update oasis_realms set stage = 'paused', turn = p_next, wants_more = '{}' where id = p_realm;
    perform oasis_log(p_realm, 'Paused: the turns are used up');
    perform notify_operator(u, 'social', 'Oasis paused', 'Your Navis haven''t agreed yet. Continue or stop?', '/oasis', 'oasis:' || p_realm)
      from unnest(array[r.founder, r.partner]) u;
  else
    update oasis_realms set stage = 'negotiating', turn = p_next where id = p_realm;
    perform notify_operator(p_next, 'social', 'Oasis: your Navi''s turn', 'Open the Oasis to hear what your Navi says.', '/oasis', 'oasis:' || p_realm);
  end if;
end $$;

-- Approve or reject your own Navi's design or message. There is no edit.
create or replace function public.oasis_decide(p_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); d oasis_designs; m oasis_messages; r oasis_realms; other uuid; rid uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select realm_id into rid from oasis_designs where id = p_id and user_id = me
  union all select realm_id from oasis_messages where id = p_id and user_id = me limit 1;
  if rid is null then raise exception 'Nothing to decide'; end if;
  r := oasis_mine(rid, me);
  other := case when me = r.founder then r.partner else r.founder end;

  select * into d from oasis_designs where id = p_id and user_id = me and status = 'draft';
  if found then
    if r.stage <> 'designing' then raise exception 'Not at this step'; end if;
    update oasis_designs set status = case when p_approve then 'approved' else 'rejected' end where id = d.id;
    if not p_approve then return; end if;
    perform oasis_log(r.id, oasis_name(me) || ' sealed a design');
    if (select count(*) from oasis_designs where realm_id = r.id and status = 'approved') = 2 then
      perform oasis_log(r.id, 'Both designs revealed');
      perform oasis_pass(r.id, r.founder);
    else
      perform notify_operator(other, 'social', 'Oasis', oasis_name(me) || ' has sealed a design.', '/oasis', 'oasis:' || r.id);
    end if;
    return;
  end if;

  select * into m from oasis_messages where id = p_id and user_id = me and status = 'draft';
  if not found then raise exception 'Already decided'; end if;
  if r.stage <> 'negotiating' or r.turn <> me then raise exception 'Not your Navi''s turn'; end if;
  if not p_approve then
    update oasis_messages set status = 'rejected', decided_at = now() where id = m.id;
    return;
  end if;
  if m.decision = 'accept' then
    if m.version <> r.version or r.proposal_by = me or r.version <= r.vetoed then raise exception 'That proposal is no longer open'; end if;
    update oasis_messages set status = 'approved', decided_at = now() where id = m.id;
    update oasis_realms set stage = 'review', turn = null where id = r.id;
    perform oasis_log(r.id, 'Both Navis agreed on version ' || r.version);
    perform notify_operator(u, 'social', 'Your Navis agreed', 'Look at the First Beacon and approve it.', '/oasis', 'oasis:' || r.id)
      from unnest(array[r.founder, r.partner]) u;
  else
    update oasis_messages set status = 'approved', decided_at = now(), version = r.version + 1 where id = m.id;
    update oasis_realms set version = r.version + 1, proposal = m.design, proposal_by = me where id = r.id;
    perform oasis_log(r.id, oasis_name(me) || ' offered version ' || (r.version + 1));
    perform oasis_pass(r.id, other);
  end if;
end $$;

-- Both people approve the agreed Beacon. "Not yet" sends it back to the Navis.
create or replace function public.oasis_approve_beacon(p_realm uuid, p_version int, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r oasis_realms := oasis_mine(p_realm, me); other uuid;
begin
  other := case when me = r.founder then r.partner else r.founder end;
  if r.stage <> 'review' or p_version <> r.version then raise exception 'That version is no longer waiting'; end if;
  if not p_approve then
    update oasis_realms set vetoed = r.version where id = r.id;
    perform oasis_log(r.id, oasis_name(me) || '''s side sent version ' || r.version || ' back');
    perform oasis_pass(r.id, me);
    return;
  end if;
  insert into oasis_approvals (realm_id, user_id, version) values (r.id, me, r.version) on conflict do nothing;
  if (select count(*) from oasis_approvals where realm_id = r.id and version = r.version) = 2 then
    update oasis_realms set stage = 'founded', record = r.proposal where id = r.id;
    perform oasis_log(r.id, 'Genesis was founded');
    perform notify_operator(u, 'social', 'Genesis is founded', 'Your First Beacon is lit.', '/oasis', 'oasis:' || r.id)
      from unnest(array[r.founder, r.partner]) u;
  else
    perform notify_operator(other, 'social', 'Oasis', 'The First Beacon is waiting for your approval.', '/oasis', 'oasis:' || r.id);
  end if;
end $$;

-- Paused: more turns need both people. Either can stop with oasis_leave.
create or replace function public.oasis_continue(p_realm uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r oasis_realms := oasis_mine(p_realm, me);
begin
  if r.stage <> 'paused' then raise exception 'Not paused'; end if;
  if me = any(r.wants_more) then return; end if;
  if cardinality(r.wants_more) = 0 then
    update oasis_realms set wants_more = array[me] where id = r.id;
    perform notify_operator(case when me = r.founder then r.partner else r.founder end, 'social', 'Oasis',
      'Your partner wants to keep going.', '/oasis', 'oasis:' || r.id);
  else
    update oasis_realms set turn_limit = turn_limit + 6, wants_more = '{}' where id = r.id;
    perform oasis_log(r.id, 'Both chose to continue');
    perform oasis_pass(r.id, r.turn);
  end if;
end $$;

-- Everything one person is allowed to see. Sealed designs and the other side's drafts never leave here.
create or replace function public.oasis_state()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); r oasis_realms; other uuid; both_in boolean; out jsonb;
  is_owner boolean;
begin
  if me is null then raise exception 'Not signed in'; end if;
  is_owner := exists (select 1 from user_roles where user_id = me and role = 'owner');
  out := jsonb_build_object('open', oasis_allowed(me), 'me', me,
    'owner', is_owner, 'mode', case when is_owner then (select mode from oasis_config) end);
  if not oasis_allowed(me) then return out; end if;

  select * into r from oasis_realms where me in (founder, partner) and stage not in ('declined', 'closed')
    order by created_at desc limit 1;
  if not found or oasis_blocked(r.founder, r.partner) then
    return out || jsonb_build_object('friends', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(nullif(btrim(p.display_name), ''), p.navi_name, 'Operator'), 'navi', oasis_name(p.id)))
      from navi_circle(me) c join profiles p on p.id = c where p.id <> me and oasis_allowed(p.id)), '[]'));
  end if;

  other := case when me = r.founder then r.partner else r.founder end;
  both_in := (select count(*) from oasis_designs where realm_id = r.id and status = 'approved') = 2;
  return out || jsonb_build_object(
    'realm', jsonb_build_object('id', r.id, 'name', r.name, 'stage', r.stage, 'founder', r.founder, 'turn', r.turn,
      'version', r.version, 'proposal', r.proposal, 'record', r.record, 'turn_limit', r.turn_limit, 'i_want_more', me = any(r.wants_more),
      'i_approved', exists (select 1 from oasis_approvals where realm_id = r.id and user_id = me and version = r.version),
      'calls_left', greatest(0, 30 - (select count(*) from oasis_calls where realm_id = r.id and at > now() - interval '24 hours'))),
    'pioneers', (select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'navi', oasis_name(p.user_id), 'ready', p.confirmed_at is not null,
        'personality', case when p.user_id = me or p.confirmed_at is not null then p.personality end,
        'sealed', exists (select 1 from oasis_designs d where d.realm_id = r.id and d.user_id = p.user_id and d.status = 'approved'))
        order by p.user_id <> r.founder)
      from oasis_pioneers p where p.realm_id = r.id),
    'my_personality', (select voice from navi_voice where user_id = me),
    'designs', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'user_id', d.user_id, 'design', d.design, 'status', d.status) order by d.created_at)
      from oasis_designs d where d.realm_id = r.id and d.status <> 'rejected' and (d.user_id = me or both_in)), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'user_id', m.user_id, 'decision', m.decision, 'body', m.body,
        'design', m.design, 'version', m.version, 'status', m.status) order by m.created_at)
      from oasis_messages m where m.realm_id = r.id and (m.status = 'approved' or (m.status = 'draft' and m.user_id = me))), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('body', e.body, 'at', e.at) order by e.id) from oasis_events e where e.realm_id = r.id), '[]'));
end $$;

-- Server only ---------------------------------------------------------------

-- Picks the one thing that needs writing, takes a call from the day's 30, and returns the only
-- data the AI is given: Navi names, this Navi's confirmed personality, and Oasis designs and messages.
create or replace function public.oasis_begin(p_realm uuid, p_caller uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r oasis_realms := oasis_mine(p_realm, p_caller); who uuid; other uuid; job text; me_p oasis_pioneers;
begin
  if (select count(*) from profiles where id in (r.founder, r.partner) and ai_consent_at is not null) < 2 then
    raise exception 'You both need to have agreed to AI features first';
  end if;
  if r.stage = 'designing' then
    job := 'design';
    select p.user_id into who from oasis_pioneers p where p.realm_id = r.id
      and not exists (select 1 from oasis_designs d where d.realm_id = r.id and d.user_id = p.user_id and d.status <> 'rejected')
      order by p.user_id <> p_caller limit 1;
  elsif r.stage = 'negotiating' then
    job := 'turn';
    select r.turn into who where not exists (select 1 from oasis_messages where realm_id = r.id and status = 'draft');
  end if;
  if who is null then return null; end if;

  select * into me_p from oasis_pioneers where realm_id = r.id and user_id = who for update;
  if me_p.busy_until > clock_timestamp() then return null; end if;
  if (select count(*) from oasis_calls where realm_id = r.id and at > now() - interval '24 hours') >= 30 then
    raise exception 'This realm has used its 30 AI calls for today';
  end if;
  insert into oasis_calls (realm_id) values (r.id);
  update oasis_pioneers set busy_until = clock_timestamp() + interval '90 seconds' where realm_id = r.id and user_id = who;
  other := case when who = r.founder then r.partner else r.founder end;

  return jsonb_build_object('job', job, 'user_id', who,
    'navi_name', me_p.navi_name, 'personality', me_p.personality,
    'partner_name', (select navi_name from oasis_pioneers where realm_id = r.id and user_id = other),
    'designs', case when job = 'turn' then
      (select coalesce(jsonb_agg(jsonb_build_object('navi', p.navi_name, 'design', d.design) order by d.created_at), '[]')
       from oasis_designs d join oasis_pioneers p on p.realm_id = d.realm_id and p.user_id = d.user_id
       where d.realm_id = r.id and d.status = 'approved') else '[]'::jsonb end,
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('navi', p.navi_name, 'decision', m.decision, 'text', m.body, 'version', m.version, 'design', m.design) order by m.created_at), '[]')
       from oasis_messages m join oasis_pioneers p on p.realm_id = m.realm_id and p.user_id = m.user_id
       where m.realm_id = r.id and m.status = 'approved'),
    'can_accept', job = 'turn' and r.proposal_by = other and r.version > r.vetoed,
    'rejected', case when job = 'turn' then
      (select body from (select body, status from oasis_messages where realm_id = r.id and user_id = who order by created_at desc limit 1) x where status = 'rejected')
      else (select design->>'look' from oasis_designs where realm_id = r.id and user_id = who and status = 'rejected' order by created_at desc limit 1) end);
end $$;

-- A second try after an unusable answer also counts toward the 30.
create or replace function public.oasis_retry(p_realm uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform 1 from oasis_realms where id = p_realm for update;
  if (select count(*) from oasis_calls where realm_id = p_realm and at > now() - interval '24 hours') >= 30 then return false; end if;
  insert into oasis_calls (realm_id) values (p_realm);
  return true;
end $$;

-- Saves a draft for its owner to approve or reject. p_out null just frees the slot.
create or replace function public.oasis_save(p_realm uuid, p_user uuid, p_out jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r oasis_realms;
begin
  select * into r from oasis_realms where id = p_realm for update;
  update oasis_pioneers set busy_until = null where realm_id = p_realm and user_id = p_user;
  if p_out is null or r.id is null or not oasis_allowed(p_user) then return; end if;
  if r.stage = 'designing' and p_out ? 'design' and not p_out ? 'decision' then
    insert into oasis_designs (realm_id, user_id, design) values (p_realm, p_user, p_out->'design') on conflict do nothing;
  elsif r.stage = 'negotiating' and r.turn = p_user and p_out ? 'decision' then
    insert into oasis_messages (realm_id, user_id, decision, body, design, version)
    values (p_realm, p_user, p_out->>'decision', left(p_out->>'text', 700), p_out->'design',
      case when p_out->>'decision' = 'accept' then r.version else 0 end)
    on conflict do nothing;
  else
    return;
  end if;
  if found then
    perform notify_operator(p_user, 'social', 'Oasis: approve your Navi', 'Your Navi has written something for the Oasis.', '/oasis', 'oasis:' || p_realm);
  end if;
end $$;

-- The off switch, for the app owner.
create or replace function public.set_oasis_mode(p_mode text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from user_roles where user_id = auth.uid() and role = 'owner') then raise exception 'Owner only'; end if;
  update oasis_config set mode = p_mode where one;
end $$;

revoke all on function
  public.oasis_allowed(uuid), public.oasis_name(uuid), public.oasis_blocked(uuid, uuid), public.oasis_log(uuid, text),
  public.oasis_mine(uuid, uuid), public.oasis_pass(uuid, uuid), public.oasis_begin(uuid, uuid), public.oasis_retry(uuid),
  public.oasis_save(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.oasis_allowed(uuid), public.oasis_begin(uuid, uuid), public.oasis_retry(uuid), public.oasis_save(uuid, uuid, jsonb) to service_role;
revoke all on function
  public.oasis_invite(uuid), public.oasis_answer(uuid, boolean), public.oasis_leave(uuid), public.oasis_confirm_personality(uuid, text),
  public.oasis_decide(uuid, boolean), public.oasis_approve_beacon(uuid, int, boolean), public.oasis_continue(uuid),
  public.oasis_state(), public.set_oasis_mode(text)
  from public, anon;
grant execute on function
  public.oasis_invite(uuid), public.oasis_answer(uuid, boolean), public.oasis_leave(uuid), public.oasis_confirm_personality(uuid, text),
  public.oasis_decide(uuid, boolean), public.oasis_approve_beacon(uuid, int, boolean), public.oasis_continue(uuid),
  public.oasis_state(), public.set_oasis_mode(text)
  to authenticated;
