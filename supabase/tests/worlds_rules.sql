\set ON_ERROR_STOP on
\set QUIET on
-- Run from the repo root against an empty throwaway database: psql -qtA -d <scratch> -f supabase/tests/worlds_rules.sql
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role bypassrls; exception when duplicate_object then null; end $$;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
create schema auth; create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
grant usage on schema public, auth to authenticated, service_role, anon;
grant execute on function auth.uid() to authenticated, service_role, anon;
create table profiles(id uuid primary key, navi_name text, display_name text, ai_consent_at timestamptz, navi_level int, quests_completed int,
  subscription_tier text, codex_points int, cali_coins int, streak_freeze_count int, custom_title text, has_premium_frame boolean);
create table buffs(user_id uuid, name text, description text, effect_type text, stat_affected text, modifier_value int, duration_hours int, source text, expires_at timestamptz);
create table navi_core_memory(user_id uuid);
create table oasis_realms(id uuid primary key, founder uuid, partner uuid, stage text);
create table oasis_landmarks(realm_id uuid);
create function oasis_blocked(a uuid, b uuid) returns boolean language sql as $$ select false $$;
create function navi_circle(u uuid) returns setof uuid language sql as $$ select id from public.profiles where display_name is distinct from 'stranger' or u = id $$;
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set F '00000000-0000-0000-0000-00000000000f'
\set E '00000000-0000-0000-0000-00000000000e'
\set S '00000000-0000-0000-0000-000000000005'
insert into profiles values (:'A','Mavis','Cal',now(),4,9,'free',120,7),(:'B','Cronus','Chris',now(),1,0,'free',0,0),
  (:'F','Free','Founder',now(),1,0,'free',0,0),(:'E','Elly','Elite',now(),1,0,'elite',1000,0),(:'S','Sly','stranger',now(),1,0,'free',0,0);
insert into oasis_realms values (gen_random_uuid(), :'F', :'B', 'negotiating');
update oasis_realms set partner = :'F';
\i supabase/pending/worlds.sql
create function expect(q text, needle text) returns text language plpgsql as $$
begin execute q; return 'FAIL (ran): ' || q;
exception when others then
  return case when sqlerrm ilike '%' || needle || '%' then 'ok   blocked: ' || needle else 'FAIL wrong error: ' || sqlerrm || ' for ' || q end;
end $$;
create function chk(c boolean, label text) returns text language sql as $$ select case when c then 'ok   ' else 'FAIL ' end || label $$;
-- One finished try, as the server would do it.
create function make(u uuid) returns uuid language plpgsql as $$
declare i uuid; begin i := (world_begin(u)->>'id')::uuid; perform world_save(i, '{"look":"a tower"}', 'https://x/' || i); return i; end $$;
grant execute on function expect(text,text), chk(boolean,text), make(uuid) to authenticated, service_role;

select chk((select count(*) from world_free_builders)=1, 'the Oasis pair are free builders');
select chk((world_rules(:'A')->>'spots')::int = 1 and (world_rules(:'A')->>'builds_per_day')::int = 2, 'a new builder: 1 spot, 2 builds a day');
select chk(world_rules(:'E')->>'spots' is null and (world_rules(:'E')->>'builds_per_day')::int = 5, 'elite: no spot needed, 5 a day');
set role service_role; select expect(format('select world_begin(%L)', :'A'), 'materials'); reset role;
set test.uid = :'A'; set role authenticated;
select expect('select * from world_builds', 'permission denied');
select expect(format('select world_begin(%L)', :'A'), 'permission denied');
select expect('select world_save(gen_random_uuid(), ''{}'', ''x'')', 'permission denied');
select purchase_shop_item('build_materials');
select purchase_shop_item('build_materials_cali');
select chk((world_state()->>'materials')::int=2, 'materials bought with both currencies');
reset role; select chk(codex_points=70 and cali_coins=2, 'and paid for') from profiles where id=:'A';
set role authenticated; select expect('select purchase_shop_item(''build_materials_cali'')', 'Insufficient');
reset role; set role service_role; select make(:'A') as d1 \gset
reset role; set role authenticated;
select chk(world_state()->'draft'->>'id' = :'d1' and jsonb_array_length(world_state()->'places')=0, 'a draft is not built yet');
set test.uid = :'B'; select expect(format('select world_build(%L)', :'d1'), 'not waiting');
set test.uid = :'A'; select world_build(:'d1');
select chk((world_state()->>'materials')::int=1 and jsonb_array_length(world_state()->'places')=1, 'approving builds it and uses one material');
select expect(format('select world_build(%L)', :'d1'), 'not waiting');
reset role; set role service_role; select expect(format('select world_begin(%L)', :'A'), 'building spot'); reset role;
update profiles set quests_completed=30 where id=:'A';
set role service_role; select make(:'A') as d2 \gset
reset role; set role authenticated; select world_build(:'d2');
select purchase_shop_item('build_materials') \g /dev/null
reset role; set role service_role; select expect(format('select world_begin(%L)', :'A'), 'today''s builds'); reset role;
-- Elite needs no spot but does use materials. Tries are limited too.
set role service_role; select expect(format('select world_begin(%L)', :'E'), 'materials'); reset role;
insert into world_owners(user_id,materials) values (:'E',3);
set test.uid = :'E'; set role service_role;
select count(make(:'E')) from generate_series(1,1);
reset role; insert into world_builds(user_id,status) select :'E','failed' from generate_series(1,20);
set role service_role; select expect(format('select world_begin(%L)', :'E'), 'AI allowance'); reset role;
-- Free builder: no spot, no materials
set role service_role; select make(:'F') as f1 \gset
reset role; set test.uid = :'F'; set role authenticated; select world_build(:'f1');
select chk((world_state()->>'materials')::int=0 and jsonb_array_length(world_state()->'places')=1, 'a free builder needs no materials');
-- Sharing and visiting
set test.uid = :'B'; select expect(format('select world_visit(%L)', :'A'), 'private');
select chk(world_state()->'others'='[]'::jsonb, 'private worlds are not listed');
set test.uid = :'A'; select world_share(true);
set test.uid = :'B'; select chk(jsonb_array_length(world_visit(:'A'))=2 and world_state()->'others'->0->>'id'=:'A', 'a shared world can be visited by the circle');
reset role; update profiles set display_name='stranger' where id=:'S';
set test.uid = :'A'; set role authenticated; select world_share(false);
set test.uid = :'B'; select expect(format('select world_visit(%L)', :'A'), 'private');
reset role;
