\set ON_ERROR_STOP on
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table public.profiles (id uuid primary key, display_name text);
create table public.world_owners (user_id uuid primary key, materials int not null default 0 check (materials >= 0), shared boolean not null default false);
create table public.sent (user_id uuid);
create function public.navi_circle(_u uuid) returns setof uuid language sql as $$ select id from profiles where id <> '00000000-0000-0000-0000-00000000000c' $$;
create function public.notify_operator(_user uuid, _type text, _title text, _body text, _url text, _key text) returns void language sql as $$ insert into sent values (_user) $$;
\i supabase/pending/world_gifts.sql
insert into profiles values ('00000000-0000-0000-0000-00000000000a','Ann'), ('00000000-0000-0000-0000-00000000000b','Bo'), ('00000000-0000-0000-0000-00000000000c','Cy');
insert into world_owners values ('00000000-0000-0000-0000-00000000000a', 2, false), ('00000000-0000-0000-0000-00000000000b', 0, true), ('00000000-0000-0000-0000-00000000000c', 0, true);
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', false);
create function public.fails(q text, like_ text) returns text language plpgsql as $$
begin execute q; return 'FAIL ran: ' || q;
exception when others then return case when sqlerrm ilike '%' || like_ || '%' then 'ok   refused: ' || like_ else 'FAIL ' || sqlerrm end; end $$;
select world_gift('00000000-0000-0000-0000-00000000000b');
select case when (select materials from world_owners where user_id = '00000000-0000-0000-0000-00000000000a') = 1
  and (select materials from world_owners where user_id = '00000000-0000-0000-0000-00000000000b') = 1
  and (select count(*) from sent) = 1 then 'ok   one material moves and they are told' else 'FAIL move' end;
select fails($q$select world_gift('00000000-0000-0000-0000-00000000000b')$q$, 'already sent');
select fails($q$select world_gift('00000000-0000-0000-0000-00000000000c')$q$, 'private');
select fails($q$select world_gift('00000000-0000-0000-0000-00000000000a')$q$, 'private');
update world_owners set materials = 0 where user_id = '00000000-0000-0000-0000-00000000000a';
delete from world_gifts;
select fails($q$select world_gift('00000000-0000-0000-0000-00000000000b')$q$, 'no materials');
select case when (select count(*) from world_gifts) = 0 then 'ok   a refused gift uses nothing' else 'FAIL kept' end;
