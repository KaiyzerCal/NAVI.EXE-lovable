-- Any idea that has been put forward can still be chosen, however many came after it.
-- Run after oasis.sql, oasis_world.sql and oasis_note.sql.

-- Choosing is your approval. It goes to the other person, who approves it or sends it back.
create or replace function public.oasis_choose(p_realm uuid, p_subject uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r oasis_realms := oasis_mine(p_realm, me); d jsonb; author uuid; chosen uuid;
begin
  if r.stage not in ('negotiating', 'paused') then raise exception 'Not at this step'; end if;
  -- Only what both people can already see: a revealed design, or an offer its owner approved.
  select design, user_id into d, author from oasis_designs where id = p_subject and realm_id = r.id and status = 'approved';
  if not found then
    select design, user_id into d, author from oasis_messages
      where id = p_subject and realm_id = r.id and status = 'approved' and design is not null;
  end if;
  if d is null then raise exception 'That idea is not available'; end if;

  update oasis_messages set status = 'rejected', decided_at = now() where realm_id = r.id and status = 'draft';
  insert into oasis_messages (realm_id, user_id, decision, body, design, version, status, decided_at)
    values (r.id, me, 'accept', 'We choose this one.', d, r.version + 1, 'approved', now()) returning id into chosen;
  -- The picture people saw stays with the choice.
  insert into oasis_pictures (subject, realm_id, url)
    select chosen, realm_id, url from oasis_pictures where subject = p_subject and url is not null;
  update oasis_realms set stage = 'review', turn = null, version = r.version + 1, proposal = d, proposal_by = author, wants_more = '{}' where id = r.id;
  insert into oasis_approvals (realm_id, user_id, version) values (r.id, me, r.version + 1);
  perform oasis_log(r.id, oasis_name(me) || '''s side chose an idea');
  perform notify_operator(case when me = r.founder then r.partner else r.founder end, 'social', 'Oasis: an idea was chosen',
    'Look at it and approve it, or send it back.', '/oasis', 'oasis:' || r.id);
end $$;

revoke all on function public.oasis_choose(uuid, uuid) from public, anon;
grant execute on function public.oasis_choose(uuid, uuid) to authenticated;

-- A Navi only writes when its own person asks, so an offer is not answered before they have seen it.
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
    select r.turn into who where r.turn = p_caller and not exists (select 1 from oasis_messages where realm_id = r.id and status = 'draft');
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
