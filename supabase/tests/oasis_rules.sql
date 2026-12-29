\set ON_ERROR_STOP on
\set QUIET on
-- Run from the repo root against an empty throwaway database: psql -qtA -d <scratch> -f supabase/tests/oasis_rules.sql
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role bypassrls; exception when duplicate_object then null; end $$;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
create schema auth; create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
grant usage on schema public, auth to authenticated, service_role, anon;
grant execute on function auth.uid() to authenticated, service_role, anon;
-- Test accounts only, with made-up private data that must never reach the AI.
create table profiles(id uuid primary key, navi_name text, display_name text, ai_consent_at timestamptz, private_notes text);
create table navi_voice(user_id uuid primary key, voice text);
create table user_blocks(blocker_id uuid, blocked_id uuid);
create table user_roles(user_id uuid, role text);
create table notes(u uuid, title text);
create function notify_operator(_user uuid,_type text,_title text,_body text,_url text,_key text,_quiet interval default '0') returns void language sql as $$ insert into notes values (_user,_title) $$;
create function navi_circle(u uuid) returns setof uuid language sql as $$ select id from public.profiles where private_notes is distinct from 'stranger' $$;
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set C '00000000-0000-0000-0000-00000000000c'
insert into profiles values (:'A','Mavis','TestCal',now(),'SECRET-A journal health money'),(:'B','Cronus','TestChris',now(),'SECRET-B journal'),(:'C','Intruder','TestZed',now(),null);
insert into navi_voice values (:'A','You are calm and curious.'),(:'B','You are bold and dry.'),(:'C','You are nosy.');
insert into user_roles values (:'A','owner');
\i supabase/pending/oasis.sql

create table ids(k text primary key, v uuid); grant all on ids to authenticated, service_role;
create table seen(x jsonb); grant all on seen to authenticated, service_role;
-- expect(sql, needle): the statement must fail with that message.
create function expect(q text, needle text) returns text language plpgsql as $$
begin execute q; return 'FAIL (ran): ' || q;
exception when others then
  return case when sqlerrm ilike '%' || needle || '%' then 'ok   blocked: ' || needle else 'FAIL wrong error: ' || sqlerrm || ' for ' || q end;
end $$;
create function chk(c boolean, label text) returns text language sql as $$ select case when c then 'ok   ' else 'FAIL ' end || label $$;
grant execute on function expect(text,text), chk(boolean,text) to authenticated, service_role;

-- Off switch
set test.uid = :'A'; set role authenticated;
select expect(format('select oasis_invite(%L)', :'B'), 'switched off');
select chk((oasis_state()->>'open')='false' and not oasis_state() ? 'friends', 'off: state shows nothing');
set test.uid = :'B'; select expect('select set_oasis_mode(''on'')', 'Owner only');
reset role; insert into oasis_testers values (:'A'),(:'B');
set test.uid = :'A'; set role authenticated; select set_oasis_mode('test');
set test.uid = :'C'; select expect(format('select oasis_invite(%L)', :'A'), 'switched off');
set test.uid = :'A';
insert into ids values ('realm', oasis_invite(:'B'));
select v as realm from ids where k='realm' \gset
select expect(format('select oasis_invite(%L)', :'B'), 'already has a realm');
-- Nothing runs before the invite is accepted
reset role; set role service_role;
select chk(oasis_begin(:'realm', :'A') is null, 'no AI before accept');
reset role; set role authenticated;
select expect(format('select oasis_answer(%L, true)', :'realm'), 'no invitation');
set test.uid = :'B'; select oasis_answer(:'realm', true);
select chk((select p->>'personality' from jsonb_array_elements(oasis_state()->'pioneers') p where p->>'user_id'=:'A') is null, 'partner personality hidden before confirm');
select expect(format('select oasis_confirm_personality(%L, %L)', :'realm', 'something else'), 'changed');
select oasis_confirm_personality(:'realm', 'You are bold and dry.');
reset role; set role service_role; select chk(oasis_begin(:'realm', :'A') is null, 'no AI before both confirm'); reset role; set role authenticated;
set test.uid = :'A'; select oasis_confirm_personality(:'realm', 'You are calm and curious.');

-- Third account: cannot read or change, by function or direct table request
set test.uid = :'C';
reset role; insert into oasis_testers values (:'C'); set role authenticated;
select chk(not oasis_state() ? 'realm', 'third account sees no realm');
select expect(format('select oasis_answer(%L, true)', :'realm'), 'not yours');
select expect(format('select oasis_leave(%L)', :'realm'), 'nothing to leave');
select expect(format('select oasis_confirm_personality(%L, %L)', :'realm', 'You are nosy.'), 'not yours');
select expect(format('select oasis_approve_beacon(%L, 0, true)', :'realm'), 'not yours');
select expect(format('select oasis_continue(%L)', :'realm'), 'not yours');
reset role; set role service_role; select expect(format('select oasis_begin(%L, %L)', :'realm', :'C'), 'not yours'); reset role;
-- Designs
set role service_role;
select oasis_begin(:'realm', :'A') as j \gset
insert into seen values (:'j');
select chk((:'j'::jsonb)->>'user_id' = :'A' and (:'j'::jsonb)->'designs'='[]'::jsonb, 'design job carries no designs');
select oasis_begin(:'realm', :'B') as j2 \gset
insert into seen values (:'j2');
select chk(oasis_begin(:'realm', :'A') is null, 'double tap: second request gets no job');
\set DA '{"design":{"look":"A-SEALED-LOOK"}}'
\set DB '{"design":{"look":"B-SEALED-LOOK"}}'
select oasis_save(:'realm', :'A', :'DA'); select oasis_save(:'realm', :'A', :'DA'); select oasis_save(:'realm', :'B', :'DB');
reset role;
select chk((select count(*) from oasis_designs)=2, 'one draft per Navi');
set test.uid = :'A'; set role authenticated;
select id as da from (select (d->>'id')::uuid id from jsonb_array_elements(oasis_state()->'designs') d) x \gset
select chk(oasis_state()::text not like '%B-SEALED%', 'A cannot see B draft design');
select oasis_decide(:'da', true);
set test.uid = :'B';
select chk(oasis_state()::text not like '%A-SEALED%', 'B cannot see A sealed design while B is unsealed');
select expect('select * from oasis_designs', 'permission denied');
select expect('select * from oasis_messages', 'permission denied');
select expect('select * from oasis_realms', 'permission denied');
select expect('select * from oasis_pioneers', 'permission denied');
select expect('select * from oasis_events', 'permission denied');
select expect('update oasis_designs set status=''approved''', 'permission denied');
select expect(format('select oasis_decide(%L, true)', :'da'), 'Nothing to decide');
select expect(format('select oasis_begin(%L, %L)', :'realm', :'B'), 'permission denied');
select expect(format('select oasis_save(%L, %L, %L)', :'realm', :'B', '{}'), 'permission denied');
select (d->>'id')::uuid as db from jsonb_array_elements(oasis_state()->'designs') d \gset
select oasis_decide(:'db', false);
reset role; set role service_role;
select oasis_begin(:'realm', :'B') as j3 \gset
select chk((:'j3'::jsonb)->>'rejected'='B-SEALED-LOOK' and (:'j3'::jsonb)::text not like '%A-SEALED%', 'redo sees own rejected design, never the other');
select oasis_save(:'realm', :'B', '{"design":{"look":"B-SECOND"}}');
reset role; set role authenticated;
select (d->>'id')::uuid as db2 from jsonb_array_elements(oasis_state()->'designs') d \gset
select oasis_decide(:'db2', true);
select chk(oasis_state()::text like '%A-SEALED%', 'revealed once both are sealed');
set test.uid = :'C'; select chk(oasis_state()::text not like '%SEALED%', 'third account still sees nothing');

-- Negotiation: founder first; drafts are private; approval delivers
reset role; set role service_role;
select oasis_begin(:'realm', :'B') as t1 \gset
insert into seen values (:'t1');
select chk((:'t1'::jsonb)->>'user_id' = :'A' and (:'t1'::jsonb)->>'can_accept'='false', 'founder speaks first and cannot accept yet');
select oasis_save(:'realm', :'A', '{"text":"DRAFT-ONE","decision":"propose","design":{"look":"v1"}}');
select chk(oasis_begin(:'realm', :'A') is null, 'no second draft while one waits');
reset role; set test.uid = :'B'; set role authenticated;
select chk(oasis_state()::text not like '%DRAFT-ONE%', 'partner cannot see an unapproved message');
reset role; select id as m1 from oasis_messages where status='draft' \gset
set role authenticated; select expect(format('select oasis_decide(%L, true)', :'m1'), 'Nothing to decide');
set test.uid = :'A'; select oasis_decide(:'m1', false);
reset role; set role service_role; select oasis_begin(:'realm', :'A') as t2 \gset
select chk((:'t2'::jsonb)->>'rejected'='DRAFT-ONE', 'rewrite after reject');
select oasis_save(:'realm', :'A', '{"text":"offer one","decision":"propose","design":{"look":"v1"}}');
reset role; select id as m2 from oasis_messages where status='draft' \gset
set role authenticated; select oasis_decide(:'m2', true);
select expect(format('select oasis_decide(%L, true)', :'m2'), 'Already decided');
set test.uid = :'B'; select chk(oasis_state()::text like '%offer one%' and oasis_state()::text not like '%DRAFT-ONE%', 'approved delivered, rejected never is');
reset role; set role service_role; select oasis_begin(:'realm', :'A') as t3 \gset
insert into seen values (:'t3');
select chk((:'t3'::jsonb)->>'user_id'=:'B' and (:'t3'::jsonb)->>'can_accept'='true', 'partner turn, may accept');
select oasis_save(:'realm', :'B', '{"text":"yes","decision":"accept"}');
reset role; select id as m3 from oasis_messages where status='draft' \gset
set role authenticated; select oasis_decide(:'m3', true);
-- Both Navis agreed; both people still must approve
select chk(oasis_state()->'realm'->>'stage'='review' and oasis_state()->'realm'->'record'='null'::jsonb, 'agreed but not founded');
select oasis_approve_beacon(:'realm', 1, true);
select chk(oasis_state()->'realm'->>'stage'='review', 'one person is not enough');
set test.uid = :'A'; select oasis_approve_beacon(:'realm', 1, false);
select chk(oasis_state()->'realm'->>'stage'='negotiating' and oasis_state()->'realm'->>'turn'=:'A', 'not yet: back to the Navis');
reset role; set role service_role; select oasis_begin(:'realm', :'A') as t4 \gset
select chk((:'t4'::jsonb)->>'can_accept'='false', 'sent-back version cannot be accepted');
select oasis_save(:'realm', :'A', null);
-- Run turns out until the pause
reset role;
create function run_turn(p uuid) returns void language plpgsql as $$
declare j jsonb; who uuid; mid uuid;
begin
  j := oasis_begin(p, (select founder from oasis_realms where id=p));
  who := (j->>'user_id')::uuid;
  perform oasis_save(p, who, '{"text":"more","decision":"counter","design":{"look":"next"}}');
  select id into mid from oasis_messages where status='draft';
  perform set_config('test.uid', who::text, false);
  perform oasis_decide(mid, true);
end $$;
select count(run_turn(:'realm')) from generate_series(1,10);
select chk((select stage from oasis_realms)='paused' and (select count(*) from oasis_messages where status='approved' and user_id=:'A')=6
  and (select count(*) from oasis_messages where status='approved' and user_id=:'B')=6, 'paused at 6 turns each');
set test.uid = :'A'; set role authenticated; select oasis_continue(:'realm'); select oasis_continue(:'realm');
select chk(oasis_state()->'realm'->>'stage'='paused', 'one person cannot continue alone');
set test.uid = :'B'; select oasis_continue(:'realm');
select chk(oasis_state()->'realm'->>'stage'='negotiating', 'both continue');
-- Daily cap
reset role; insert into oasis_calls(realm_id) select :'realm' from generate_series(1,40);
set role service_role; select expect(format('select oasis_begin(%L, %L)', :'realm', :'A'), '30 AI calls');
select chk(not oasis_retry(:'realm'), 'retry also capped'); reset role;
delete from oasis_calls;
-- Privacy: every payload the AI step was ever handed
select chk((select count(*) from seen)>=4 and not exists (select 1 from seen where x::text like '%SECRET%' or x::text like '%Test%'), 'no private data or human names in any AI payload');
select 'payload keys: ' || string_agg(distinct k, ',' order by k) from seen, jsonb_object_keys(x) k;
-- Blocking and the off switch stop everything
insert into user_blocks values (:'B', :'A');
set role service_role; select expect(format('select oasis_begin(%L, %L)', :'realm', :'A'), 'closed'); reset role;
delete from user_blocks;
set test.uid = :'A'; set role authenticated; select set_oasis_mode('off');
reset role; set role service_role; select expect(format('select oasis_begin(%L, %L)', :'realm', :'A'), 'switched off'); reset role;
set role authenticated; select chk(not oasis_state() ? 'messages', 'off: nothing shown');
set test.uid = :'B'; select oasis_leave(:'realm');
reset role; select chk((select stage from oasis_realms)='closed', 'can leave even when off');

-- The world: a picture before approving, and a map of what both approved
reset role; \i supabase/pending/oasis_world.sql
grant execute on function expect(text,text), chk(boolean,text) to authenticated, service_role;
update oasis_config set mode='on'; delete from oasis_calls; delete from oasis_realms;
set test.uid = :'A'; set role authenticated; select oasis_invite(:'B') as w \gset
reset role; update oasis_realms set stage='designing' where id=:'w';
insert into oasis_designs(realm_id,user_id,design,status) values (:'w',:'A','{"look":"a tall lamp"}','draft');
select id as d1 from oasis_designs where realm_id=:'w' and user_id=:'A' \gset
set role service_role;
select expect(format('select oasis_paint_claim(%L,%L)', :'d1', :'B'), 'sealed');
select expect(format('select oasis_paint_claim(%L,%L)', :'d1', :'C'), 'not yours');
select chk(oasis_paint_claim(:'d1',:'A')->'design'->>'look' = 'a tall lamp', 'you can see your own draft before approving');
select chk(oasis_paint_claim(:'d1',:'A') is null, 'not painted twice at once');
select oasis_paint_save(:'d1','https://x/one.png');
set test.uid = :'A'; set role authenticated;
select chk(oasis_world()->'pictures'->>:'d1' = 'https://x/one.png', 'you see your own draft picture');
select expect(format('select oasis_paint_claim(%L,%L)', :'d1', :'A'), 'permission denied');
select expect(format('select oasis_build_next(%L)', :'w'), 'Not at this step');
set test.uid = :'B'; select chk(not oasis_world()->'pictures' ? :'d1', 'the other side cannot see a sealed picture');
set test.uid = :'C'; select chk(oasis_world()->'pictures'='{}'::jsonb, 'a stranger sees no world');
reset role; update oasis_designs set status='approved' where id=:'d1';
insert into oasis_designs(realm_id,user_id,design,status) values (:'w',:'B','{"look":"a low ring"}','approved');
set test.uid = :'B'; set role authenticated; select chk(oasis_world()->'pictures' ? :'d1', 'both see it once both are in');
reset role; update oasis_realms set stage='negotiating', turn=:'A' where id=:'w';
insert into oasis_messages(realm_id,user_id,decision,body,design) values (:'w',:'A','propose','this one','{"look":"the beacon"}');
select id as m1 from oasis_messages where realm_id=:'w' \gset
set role service_role;
select expect(format('select oasis_paint_claim(%L,%L)', :'m1', :'B'), 'sealed');
select oasis_paint_claim(:'m1',:'A') \g /dev/null
select oasis_paint_save(:'m1','https://x/beacon.png');
set test.uid = :'B'; set role authenticated; select chk(not oasis_world()->'pictures' ? :'m1', 'an unapproved offer stays private');
select chk(jsonb_array_length(oasis_world()->'landmarks')=0, 'nothing is on the map before both approve');
reset role; update oasis_messages set status='approved', version=1 where id=:'m1';
update oasis_realms set version=1, stage='founded', record='{"look":"the beacon"}' where id=:'w';
set test.uid = :'B'; set role authenticated;
select chk(oasis_world()->'landmarks'->0->>'picture' = :'m1' and oasis_world()->'pictures'->>:'m1' = 'https://x/beacon.png', 'the landmark keeps the picture both approved');
set test.uid = :'A'; select oasis_build_next(:'w'); select oasis_build_next(:'w');
reset role; select chk((select stage='founded' from oasis_realms where id=:'w'), 'one person alone cannot start the next');
set test.uid = :'B'; set role authenticated; select oasis_build_next(:'w');
reset role; select chk((select stage='designing' and record is null and version=0 from oasis_realms where id=:'w') and not exists(select 1 from oasis_designs where realm_id=:'w'), 'both start the next landmark');
set test.uid = :'B'; set role authenticated; select chk(oasis_world()->'pictures' ? :'m1' and jsonb_array_length(oasis_world()->'landmarks')=1, 'the map keeps the landmark and its picture');
reset role; update oasis_config set mode='off'; set test.uid = :'A'; set role authenticated;
select chk(jsonb_array_length(oasis_world()->'landmarks')=0, 'off: the world is hidden');
reset role;

-- A note to your own Navi
\i supabase/pending/oasis_note.sql
update oasis_config set mode='on';
set test.uid = :'A'; set role authenticated; select oasis_note(:'w', '  make it blue  ');
select expect('select note from oasis_pioneers', 'permission denied');
select chk(oasis_state()::text not like '%make it blue%', 'a note is not shown in the shared state');
set test.uid = :'C'; select expect(format('select oasis_note(%L, ''x'')', :'w'), 'not yours');
reset role; select chk((select note='make it blue' from oasis_pioneers where realm_id=:'w' and user_id=:'A') and (select note is null from oasis_pioneers where realm_id=:'w' and user_id=:'B'), 'a note is kept only for your own Navi');

-- Choosing an earlier idea, and Navis that only write when their own person asks
\i supabase/pending/oasis_choose.sql
delete from oasis_calls;
insert into oasis_designs(realm_id,user_id,design,status) values (:'w',:'A','{"look":"A-first"}','approved'),(:'w',:'B','{"look":"B-first"}','approved');
select id as ca from oasis_designs where realm_id=:'w' and user_id=:'A' \gset
select id as cb from oasis_designs where realm_id=:'w' and user_id=:'B' \gset
update oasis_realms set stage='negotiating', turn=:'B', version=2, proposal='{"look":"later"}', proposal_by=:'A' where id=:'w';
insert into oasis_pictures(subject,realm_id,url) values (:'cb',:'w','https://x/bfirst.png');
insert into oasis_messages(realm_id,user_id,decision,body,design) values (:'w',:'B','counter','waiting words','{"look":"B-draft"}');
select id as dr from oasis_messages where realm_id=:'w' and status='draft' \gset
set role service_role; select chk(oasis_begin(:'w', :'A') is null, 'your app cannot make their Navi write'); reset role;
set test.uid = :'C'; set role authenticated; select expect(format('select oasis_choose(%L,%L)', :'w', :'cb'), 'not yours');
set test.uid = :'A'; select expect(format('select oasis_choose(%L,%L)', :'w', :'dr'), 'not available');
select oasis_choose(:'w', :'cb');
select chk(oasis_state()->'realm'->>'stage'='review' and oasis_state()->'realm'->'proposal'->>'look'='B-first' and (oasis_state()->'realm'->>'i_approved')='true', 'an earlier idea can be chosen, even on their turn');
select chk(oasis_world()->'landmarks'->-1->'design'->>'look' is distinct from 'B-first', 'not on the map until both approve');
select expect(format('select oasis_choose(%L,%L)', :'w', :'ca'), 'Not at this step');
set test.uid = :'B'; select oasis_approve_beacon(:'w', 3, true);
select chk(oasis_world()->'landmarks'->-1->'design'->>'look'='B-first' and oasis_world()->'pictures'->>(oasis_world()->'landmarks'->-1->>'picture')='https://x/bfirst.png', 'founded with the picture both saw');
reset role;
