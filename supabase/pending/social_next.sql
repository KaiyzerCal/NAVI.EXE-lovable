-- Party and guild invites, invite-only groups, boss fight updates, people to meet, approved outside actions.

alter table public.parties add column if not exists invite_only boolean not null default false;
alter table public.guilds add column if not exists invite_only boolean not null default false;

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('party', 'guild')),
  group_id uuid not null,
  inviter uuid not null,
  invitee uuid not null,
  created_at timestamptz not null default now(),
  unique (kind, group_id, invitee)
);
create index on public.group_invites (invitee);
grant select, delete on public.group_invites to authenticated;
grant all on public.group_invites to service_role;
alter table public.group_invites enable row level security;
create policy "See your invites" on public.group_invites for select to authenticated using (auth.uid() in (inviter, invitee));
create policy "Decline or withdraw" on public.group_invites for delete to authenticated using (auth.uid() in (inviter, invitee));

-- A shareable code. Redeeming it only creates an invite; the person still chooses to join.
create table public.group_links (
  code text primary key,
  kind text not null check (kind in ('party', 'guild')),
  group_id uuid not null,
  created_by uuid not null,
  expires_at timestamptz not null default now() + interval '7 days'
);
grant all on public.group_links to service_role;
alter table public.group_links enable row level security;

-- The group's name, if this person may invite others to it.
create or replace function public.invitable_group(p_kind text, p_group uuid, p_user uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare v_name text;
begin
  if p_kind = 'party' then
    select p.name into v_name from parties p where p.id = p_group and p.status <> 'disbanded'
      and (p.created_by = p_user or (not p.invite_only and exists (select 1 from party_members m where m.party_id = p.id and m.user_id = p_user)));
  elsif p_kind = 'guild' then
    select g.name into v_name from guilds g where g.id = p_group
      and (g.created_by = p_user or (not g.invite_only and exists (select 1 from guild_members m where m.guild_id = g.id and m.user_id = p_user)));
  end if;
  return v_name;
end; $$;
revoke all on function public.invitable_group(text, uuid, uuid) from public, anon, authenticated;

create or replace function public.invite_to_group(p_kind text, p_group uuid, p_user uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_name text; n integer;
begin
  if me is null then raise exception 'Not signed in'; end if;
  v_name := invitable_group(p_kind, p_group, me);
  if v_name is null then raise exception 'You can''t invite people to that group'; end if;
  if p_user = me or not exists (select 1 from profiles where id = p_user) or is_blocked(me, p_user) then
    raise exception 'You can''t invite that person';
  end if;
  if (select count(*) from group_invites where inviter = me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'That''s a lot of invites for one day. Try again tomorrow.';
  end if;
  insert into group_invites (kind, group_id, inviter, invitee) values (p_kind, p_group, me, p_user) on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    perform notify_operator(p_user, case p_kind when 'party' then 'PARTY_INVITE' else 'GUILD_INVITE' end,
      operator_name(me) || ' invited you to their ' || p_kind, v_name, '/' || p_kind,
      'invite:' || p_kind || ':' || p_group, interval '1 day');
  end if;
end; $$;

create or replace function public.group_link(p_kind text, p_group uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_code text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if invitable_group(p_kind, p_group, me) is null then raise exception 'You can''t invite people to that group'; end if;
  select code into v_code from group_links where kind = p_kind and group_id = p_group and created_by = me and expires_at > now() + interval '1 day';
  if v_code is null then
    v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 20);
    insert into group_links (code, kind, group_id, created_by) values (v_code, p_kind, p_group, me);
  end if;
  return v_code;
end; $$;

create or replace function public.redeem_group_link(p_code text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); l group_links; v_name text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select * into l from group_links where code = p_code and expires_at > now();
  if l.code is null then return null; end if;
  v_name := invitable_group(l.kind, l.group_id, l.created_by);
  if v_name is null or l.created_by = me or is_blocked(me, l.created_by) then return null; end if;
  insert into group_invites (kind, group_id, inviter, invitee) values (l.kind, l.group_id, l.created_by, me) on conflict do nothing;
  return l.kind;
end; $$;

create or replace function public.my_invites()
returns table (id uuid, kind text, group_id uuid, group_name text, inviter_name text)
language sql stable security definer set search_path to 'public' as $$
  select i.id, i.kind, i.group_id, coalesce(p.name, g.name), operator_name(i.inviter)
  from group_invites i
  left join parties p on i.kind = 'party' and p.id = i.group_id and p.status <> 'disbanded'
  left join guilds g on i.kind = 'guild' and g.id = i.group_id
  where i.invitee = auth.uid() and coalesce(p.id, g.id) is not null and not is_blocked(i.inviter, i.invitee)
  order by i.created_at desc limit 20;
$$;

-- Invite-only groups take only their creator and people holding an invite.
create or replace function public.can_join_party(_party_id uuid, _user_id uuid, _role text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.parties p
    where p.id = _party_id
      and (select count(*) from public.party_members m where m.party_id = p.id) < p.max_members
      and (
        (p.created_by = _user_id and _role in ('leader', 'member'))
        or (p.status = 'open' and _role = 'member' and (not p.invite_only or exists (
          select 1 from public.group_invites i where i.kind = 'party' and i.group_id = p.id and i.invitee = _user_id)))
      )
  );
$$;

create or replace function public.can_join_guild(_guild_id uuid, _user_id uuid, _role text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.guilds g
    where g.id = _guild_id
      and ((_role = 'leader' and g.created_by = _user_id)
        or (_role = 'member' and (not g.invite_only or g.created_by = _user_id or exists (
          select 1 from public.group_invites i where i.kind = 'guild' and i.group_id = g.id and i.invitee = _user_id))))
  );
$$;

-- A used invite is gone, so leaving or being removed doesn't allow walking back in.
create or replace function public.use_invite()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v jsonb := to_jsonb(new);
begin
  delete from group_invites where invitee = new.user_id
    and group_id = coalesce(v->>'party_id', v->>'guild_id')::uuid;
  return new;
end; $$;
create trigger trg_use_invite after insert on public.party_members for each row execute function public.use_invite();
create trigger trg_use_invite after insert on public.guild_members for each row execute function public.use_invite();

-- Navi tells the rest of the group when the boss takes a hit, is nearly down, or falls.
create or replace function public.raid_update()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare b jsonb; m jsonb; v_left integer; v_who text; v_title text; v_body text; v_key text; v_quiet interval;
begin
  begin
    v_who := operator_name(new.user_id);
    for b in select * from jsonb_array_elements(raid_boards(new.user_id)) loop
      v_left := (b->>'hp')::integer - (b->>'damage')::integer;
      v_key := (b->>'group_id') || ':' || raid_week();
      if (b->>'defeated')::boolean then
        v_title := (b->>'boss') || ' is down!'; v_body := 'Your ' || (b->>'kind') || ' won. Claim your reward.';
        v_key := 'raid-down:' || v_key; v_quiet := interval '8 days';
      elsif v_left between 1 and 3 then
        v_title := (b->>'boss') || ' is nearly down'; v_body := v_left || ' HP left. One finished quest is one hit.';
        v_key := 'raid-near:' || v_key; v_quiet := interval '8 days';
      else
        v_title := v_who || ' hit ' || (b->>'boss'); v_body := greatest(v_left, 0) || ' HP left.';
        v_key := 'raid-hit:' || v_key; v_quiet := interval '3 hours';
      end if;
      for m in select * from jsonb_array_elements(b->'members') loop
        if (m->>'user_id')::uuid <> new.user_id and not is_blocked((m->>'user_id')::uuid, new.user_id) then
          perform notify_operator((m->>'user_id')::uuid, 'RAID', v_title, v_body,
            case b->>'kind' when 'party' then '/party' else '/' end, v_key, v_quiet);
        end if;
      end loop;
    end loop;
  exception when others then
    raise warning 'raid update failed: %', sqlerrm;
  end;
  return new;
end; $$;
create trigger trg_raid_update after insert on public.raid_hits for each row execute function public.raid_update();

create or replace function public.people_to_meet()
returns table (id uuid, display_name text, navi_name text, character_class text, operator_level integer)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.display_name, p.navi_name, p.character_class, p.operator_level
  from profiles p, profiles me
  where me.id = auth.uid() and p.id <> me.id and p.onboarding_done
    and coalesce(p.last_active, p.created_at) > now() - interval '30 days'
    and not exists (select 1 from operator_follows f where f.follower_id = me.id and f.following_id = p.id)
    and not is_blocked(me.id, p.id)
  order by (p.character_class is not distinct from me.character_class) desc,
    abs(coalesce(p.operator_level, 1) - coalesce(me.operator_level, 1)), coalesce(p.last_active, p.created_at) desc
  limit 8;
$$;

-- Something Navi wants to do in an outside app. Nothing runs until its owner approves it.
create table public.composio_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  toolkit text not null,
  tool_slug text not null,
  arguments jsonb not null default '{}',
  summary text not null default '',
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed', 'cancelled')),
  result text,
  created_at timestamptz not null default now()
);
create index on public.composio_actions (user_id, created_at desc);
grant select on public.composio_actions to authenticated;
grant all on public.composio_actions to service_role;
alter table public.composio_actions enable row level security;
create policy "Read own actions" on public.composio_actions for select to authenticated using (auth.uid() = user_id);

revoke all on function public.invite_to_group(text, uuid, uuid), public.group_link(text, uuid), public.redeem_group_link(text),
  public.my_invites(), public.people_to_meet() from public, anon;
grant execute on function public.invite_to_group(text, uuid, uuid), public.group_link(text, uuid), public.redeem_group_link(text),
  public.my_invites(), public.people_to_meet() to authenticated;

create or replace function public.delete_account_data(p_user_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare t text;
begin
  -- Everything that belongs to one person.
  foreach t in array array['achievements','activity_log','agent_tasks','beta_feedback','buffs','chat_messages','chat_conversations',
    'equipment','journal_entries','media','mini_game_scores','navi_core_memory','notifications','operator_quest_packs','post_reactions',
    'quests','skills','social_posts','subskills','user_roles','user_unlocked_skins','reminders','rhythm_log','xp_ledger',
    'season_progress','push_subscriptions','navi_chat_diagnostics','party_mission_checkins','party_members','guild_members','navi_persona','navi_hangout_memories','navi_offers','navi_routines','navi_events','navi_relations','navi_style','navi_diary','xp_grants','navi_availability','calendar_links','calendar_events','campaigns','away_missions','quest_proofs','health_keys','health_days','raid_hits','raid_claims','composio_actions'] loop
    execute format('delete from public.%I where user_id = $1', t) using p_user_id;
  end loop;

  delete from public.direct_messages where sender_id = p_user_id or recipient_id = p_user_id;
  delete from public.feed_replies where operator_id = p_user_id;
  delete from public.user_blocks where blocker_id = p_user_id or blocked_id = p_user_id;
  delete from public.reported_content where reporter_id = p_user_id;
  -- Includes challenges others sent to this person, which carry their name.
  delete from public.operator_feed where operator_id = p_user_id
    or (content_type = 'CHALLENGE' and metadata->>'challenged_id' = p_user_id::text);
  delete from public.operator_follows where follower_id = p_user_id or following_id = p_user_id;

  delete from public.navi_messages where thread_id in (
    select id from public.navi_message_threads where sender_user_id = p_user_id or receiver_user_id = p_user_id);
  delete from public.navi_message_threads where sender_user_id = p_user_id or receiver_user_id = p_user_id;
  delete from public.navi_companion_messages where thread_id in (
    select id from public.navi_companion_threads where p_user_id = any(participant_ids));
  delete from public.navi_companion_threads where p_user_id = any(participant_ids);

  delete from public.party_mission_checkins where mission_id in (select id from public.party_missions where created_by = p_user_id);
  delete from public.party_missions where created_by = p_user_id;

  delete from public.parties p where p.created_by = p_user_id
    and not exists (select 1 from public.party_members pm where pm.party_id = p.id);
  delete from public.guild_quests where guild_id in (
    select g.id from public.guilds g where g.created_by = p_user_id
      and not exists (select 1 from public.guild_members gm where gm.guild_id = g.id));
  delete from public.guilds g where g.created_by = p_user_id
    and not exists (select 1 from public.guild_members gm where gm.guild_id = g.id);

  -- What other Navis noted about this person.
  delete from public.navi_hangout_memories where p_user_id = any(about_ids);

  delete from public.navi_offers where from_user = p_user_id;
  delete from public.navi_relations where other_id = p_user_id;
  delete from public.navi_plans where from_user = p_user_id or to_user = p_user_id;
  delete from public.navi_spars where challenger = p_user_id or opponent = p_user_id;
  -- Routines others learned stay theirs, without this person's name on them.
  update public.navi_routines set learned_from = null, learned_from_navi = null where learned_from = p_user_id;

  delete from public.group_invites where inviter = p_user_id or invitee = p_user_id;
  delete from public.group_links where created_by = p_user_id;

  delete from public.profiles where id = p_user_id;
end;
$$;
