\set ON_ERROR_STOP on
\set QUIET on
-- Run from the repo root against an empty throwaway database.
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role bypassrls; exception when duplicate_object then null; end $$;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
grant usage on schema public to authenticated, service_role;
create table profiles(id uuid primary key, cali_coins int);
create function notify_operator(_user uuid,_type text,_title text,_body text,_url text,_key text,_quiet interval default '0') returns void language sql as $$ select $$;
\set A '00000000-0000-0000-0000-00000000000a'
insert into profiles values (:'A', 2);
\i supabase/pending/coins.sql
create function chk(c boolean, label text) returns text language sql as $$ select case when c then 'ok   ' else 'FAIL ' end || label $$;
set role authenticated;
do $$ begin perform credit_coins('s0', '00000000-0000-0000-0000-00000000000a', 'coins_25', 25, 199, 'pi0', 'test');
  raise notice 'FAIL a user credited themselves'; exception when insufficient_privilege then raise notice 'ok blocked'; end $$;
reset role; set role service_role;
select chk(credit_coins('s1', :'A', 'coins_25', 25, 199, 'pi1', 'test'), 'credited');
select chk(not credit_coins('s1', :'A', 'coins_25', 25, 199, 'pi1', 'test'), 'not credited twice');
reset role; select chk(cali_coins = 27, 'balance') from profiles;
update profiles set cali_coins = 10;
set role service_role; select reverse_coins('pi1'); select reverse_coins('pi1'); reset role;
select chk(cali_coins = 0, 'refund takes back what is left, once') from profiles;
