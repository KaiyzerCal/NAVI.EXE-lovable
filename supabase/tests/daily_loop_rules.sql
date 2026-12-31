\set ON_ERROR_STOP on
\set QUIET on
-- Run from the repo root against an empty throwaway database.
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role bypassrls; exception when duplicate_object then null; end $$;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
grant usage on schema public to authenticated, service_role;
create schema auth;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to authenticated;
create table profiles(id uuid primary key, navi_name text, codex_points int, created_at timestamptz default now());
create table quests(id uuid primary key default gen_random_uuid(), user_id uuid, type text, completed boolean default false);
create table world_owners(user_id uuid primary key, materials int not null default 0);
create table activity_log(user_id uuid, event_type text, description text, xp_amount int, created_at timestamptz default now());
create table xp_ledger(user_id uuid, day date);
create table notes(k text);
create function operator_today(_user uuid) returns date language sql as $$ select current_date $$;
create function is_admin(u uuid) returns boolean language sql as $$ select u = '00000000-0000-0000-0000-00000000000a' $$;
create function notify_operator(_user uuid,_type text,_title text,_body text,_url text,_key text,_quiet interval default '0') returns void language sql as $$ insert into notes values (_key) $$;
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
insert into profiles(id, navi_name, codex_points) values (:'A', 'Cronus', 0), (:'B', 'Mavis', 0);
\i supabase/pending/daily_loop.sql
create function chk(c boolean, label text) returns text language sql as $$ select case when c then 'ok   ' else 'FAIL ' end || label $$;
insert into quests(id, user_id, type) values
 ('11111111-0000-0000-0000-000000000001', :'A', 'Daily'), ('11111111-0000-0000-0000-000000000002', :'A', 'Main'),
 ('11111111-0000-0000-0000-000000000003', :'A', 'Daily');
update quests set completed = true where id = '11111111-0000-0000-0000-000000000001';
update quests set completed = false where id = '11111111-0000-0000-0000-000000000001';
update quests set completed = true where id = '11111111-0000-0000-0000-000000000001';
select chk(damage = 1 and cleared_at is null, 'a reopened quest strikes once') from net_runs;
update quests set completed = true where id = '11111111-0000-0000-0000-000000000002';
select chk(damage = 3 and cleared_at is not null, 'a main quest hits twice and clears') from net_runs;
update quests set completed = true where id = '11111111-0000-0000-0000-000000000003';
select chk((select materials from world_owners) = 1 and (select codex_points from profiles where navi_name='Cronus') = 20 and (select count(*) from notes) = 1, 'rewarded once a day');
set test.uid = '00000000-0000-0000-0000-00000000000a'; set role authenticated;
select chk((net_run_today()->>'cleared')::boolean and net_run_today()->>'damage' = '3', 'today reads back');
select chk(admin_retention()->>'people' = '2', 'admin sees numbers');
set test.uid = '00000000-0000-0000-0000-00000000000b';
do $$ begin perform admin_retention(); raise notice 'FAIL non-admin saw numbers'; exception when raise_exception then raise notice 'ok blocked'; end $$;
select chk(net_run_today()->>'damage' = '0', 'others start fresh');
reset role;
-- a broken reward never blocks the quest
drop table world_owners;
insert into quests(id, user_id, type) values ('22222222-0000-0000-0000-000000000001', :'B', 'Epic'), ('22222222-0000-0000-0000-000000000002', :'B', 'Epic');
update quests set completed = true where user_id = :'B';
select chk(count(*) = 2, 'quests still finish') from quests where user_id = :'B' and completed;
