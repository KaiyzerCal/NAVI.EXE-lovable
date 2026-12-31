\set ON_ERROR_STOP on
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table public.profiles (id uuid primary key, navi_personality text);
create function public.navi_circle(_u uuid) returns setof uuid language sql as $$ select '00000000-0000-0000-0000-00000000000b'::uuid $$;
\i supabase/pending/navi_lines.sql
insert into profiles values ('00000000-0000-0000-0000-00000000000a','HYPE'), ('00000000-0000-0000-0000-00000000000b','SAGE'), ('00000000-0000-0000-0000-00000000000c','ROGUE');
insert into navi_lines (user_id, lines) values ('00000000-0000-0000-0000-00000000000b', '{"idle":["hm"]}');
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', false);
select case when string_agg(personality, ',' order by personality) = 'HYPE,SAGE' then 'ok   yourself and your circle, nobody else' else 'FAIL ' || string_agg(personality, ',') end
  from navi_speech(array['00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000c']::uuid[]);
select set_config('test.uid', '', false);
select case when count(*) = 0 then 'ok   signed out sees nothing' else 'FAIL open' end from navi_speech(array['00000000-0000-0000-0000-00000000000b']::uuid[]);
