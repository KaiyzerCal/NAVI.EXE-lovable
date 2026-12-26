-- Notifications for messages and social activity. Apply through Lovable.

-- 1. One push subscription per device instead of one per person -----------------
alter table public.push_subscriptions add column if not exists endpoint text generated always as (subscription->>'endpoint') stored;
alter table public.push_subscriptions drop constraint if exists push_subscriptions_user_id_key;
alter table public.push_subscriptions add constraint push_subscriptions_user_endpoint_key unique (user_id, endpoint);

-- A shared browser belongs to whoever turned alerts on last.
create or replace function public.claim_push_endpoint()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  delete from public.push_subscriptions where endpoint = new.subscription->>'endpoint' and user_id <> new.user_id;
  return new;
end;
$$;
create trigger trg_claim_push_endpoint before insert or update on public.push_subscriptions
  for each row execute function public.claim_push_endpoint();

-- 2. Every new notification is pushed; no secret lives in the database ----------
alter table public.notifications add column if not exists push_sent_at timestamptz;

create or replace function public.push_new_notification()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    if exists (select 1 from public.push_subscriptions s where s.user_id = new.user_id) then
      perform net.http_post(
        url := 'https://fjkkcrmhptrzobajjsqg.supabase.co/functions/v1/push-notify',
        headers := jsonb_build_object('Content-Type', 'application/json'),
        body := jsonb_build_object('notification_id', new.id),
        timeout_milliseconds := 15000
      );
    end if;
  exception when others then
    raise warning 'push failed: %', sqlerrm;  -- never block the action
  end;
  return new;
end;
$$;
create trigger trg_push_new_notification after insert on public.notifications
  for each row execute function public.push_new_notification();

-- 3. Helpers --------------------------------------------------------------------
create or replace function public.operator_name(_user uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce((select coalesce(nullif(btrim(display_name), ''), nullif(btrim(navi_name), '')) from public.profiles where id = _user), 'An operator');
$$;

-- _quiet: skip if the same thing was already announced this recently.
create or replace function public.notify_operator(
  _user uuid, _type text, _title text, _body text, _url text, _key text, _quiet interval default '0'
) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    if _user is null or not exists (select 1 from public.profiles where id = _user) then return; end if;
    if _quiet > interval '0' and exists (
      select 1 from public.notifications where user_id = _user and metadata->>'key' = _key and created_at > now() - _quiet
    ) then return; end if;
    insert into public.notifications (user_id, type, title, body, metadata)
      values (_user, _type, left(_title, 120), left(_body, 160), jsonb_build_object('url', _url, 'key', _key));
  exception when others then
    raise warning 'notify failed: %', sqlerrm;
  end;
end;
$$;
revoke execute on function public.operator_name(uuid), public.notify_operator(uuid, text, text, text, text, text, interval) from public, anon, authenticated;

-- 4. Who hears about what ------------------------------------------------------
-- Messages: the existing trigger on navi_messages now writes a notification.
create or replace function public.notify_new_navi_message()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_to uuid; v_key text := 'dm:' || new.thread_id;
begin
  begin
    select case when sender_user_id = new.sender_user_id then receiver_user_id else sender_user_id end
      into v_to from public.navi_message_threads where id = new.thread_id;
    if v_to is null or v_to = new.sender_user_id then return new; end if;
    -- One unread entry per conversation.
    update public.notifications set read = true where user_id = v_to and metadata->>'key' = v_key and not read;
    perform public.notify_operator(v_to, 'DM', public.operator_name(new.sender_user_id) || ' sent you a message',
      coalesce(nullif(new.content, ''), 'Attachment'), '/inbox', v_key);
  exception when others then
    raise warning 'message notify failed: %', sqlerrm;
  end;
  return new;
end;
$$;

create or replace function public.notify_social_activity()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_row jsonb := to_jsonb(new);
  v_who record;
  v_party uuid; v_title text; v_owner uuid; v_mission public.party_missions;
begin
  begin
    if tg_table_name = 'operator_follows' then
      perform public.notify_operator((v_row->>'following_id')::uuid, 'FOLLOW',
        public.operator_name((v_row->>'follower_id')::uuid) || ' followed you', 'Follow them back to connect.',
        '/social', 'follow:' || (v_row->>'follower_id'), interval '1 day');

    elsif tg_table_name = 'party_members' and v_row->>'role' = 'member' then
      for v_who in select user_id from public.party_members where party_id = (v_row->>'party_id')::uuid and user_id <> (v_row->>'user_id')::uuid loop
        perform public.notify_operator(v_who.user_id, 'PARTY_INVITE',
          public.operator_name((v_row->>'user_id')::uuid) || ' joined your party', '', '/party',
          'party-join:' || (v_row->>'user_id'), interval '1 hour');
      end loop;

    elsif tg_table_name = 'guild_members' and v_row->>'role' = 'member' then
      select created_by into v_owner from public.guilds where id = (v_row->>'guild_id')::uuid;
      if v_owner <> (v_row->>'user_id')::uuid then
        perform public.notify_operator(v_owner, 'GUILD_INVITE',
          public.operator_name((v_row->>'user_id')::uuid) || ' joined your guild', '', '/guild',
          'guild-join:' || (v_row->>'user_id'), interval '1 hour');
      end if;

    elsif tg_table_name = 'party_missions' then
      if tg_op = 'INSERT' then
        for v_who in select user_id from public.party_members where party_id = new.party_id and user_id <> new.created_by loop
          perform public.notify_operator(v_who.user_id, 'MISSION', 'New shared mission', new.title, '/party', 'mission:' || new.id);
        end loop;
      elsif new.status = 'completed' and old.status <> 'completed' then
        for v_who in select user_id from public.party_mission_checkins where mission_id = new.id loop
          perform public.notify_operator(v_who.user_id, 'MISSION', 'Mission complete',
            new.title || ' (+' || new.xp_reward || ' XP)', '/party', 'mission-done:' || new.id);
        end loop;
      end if;

    elsif tg_table_name = 'party_mission_checkins' then
      select * into v_mission from public.party_missions where id = (v_row->>'mission_id')::uuid;
      for v_who in select user_id from public.party_members where party_id = v_mission.party_id and user_id <> (v_row->>'user_id')::uuid loop
        perform public.notify_operator(v_who.user_id, 'MISSION',
          public.operator_name((v_row->>'user_id')::uuid) || ' did their part', v_mission.title, '/party',
          'checkin:' || v_mission.id || ':' || (v_row->>'user_id'));
      end loop;

    elsif tg_table_name = 'operator_feed' and v_row->>'content_type' = 'CHALLENGE' then
      if (v_row->'metadata'->>'challenged_id') <> (v_row->>'operator_id') then
        perform public.notify_operator((v_row->'metadata'->>'challenged_id')::uuid, 'CHALLENGE',
          public.operator_name((v_row->>'operator_id')::uuid) || ' challenged you', v_row->>'content', '/challenges',
          'challenge:' || (v_row->>'operator_id'), interval '10 minutes');
      end if;

    elsif tg_table_name = 'feed_replies' then
      select operator_id into v_owner from public.operator_feed where id = (v_row->>'post_id')::uuid;
      if v_owner <> (v_row->>'operator_id')::uuid then
        perform public.notify_operator(v_owner, 'FEED_REPLY',
          public.operator_name((v_row->>'operator_id')::uuid) || ' replied to your post', v_row->>'content', '/social',
          'reply:' || (v_row->>'post_id') || ':' || (v_row->>'operator_id'), interval '10 minutes');
      end if;

    elsif tg_table_name = 'navi_companion_threads' then
      for v_who in select unnest(new.participant_ids) as user_id loop
        perform public.notify_operator(v_who.user_id::uuid, 'HANGOUT', 'Your Navis hung out',
          'Open the Hangout tab to see what they said.', '/hangout', 'hangout:' || new.id, interval '5 hours');
      end loop;
    end if;
  exception when others then
    raise warning 'activity notify failed: %', sqlerrm;
  end;
  return new;
end;
$$;

create trigger trg_notify after insert on public.operator_follows for each row execute function public.notify_social_activity();
create trigger trg_notify after insert on public.party_members for each row execute function public.notify_social_activity();
create trigger trg_notify after insert on public.guild_members for each row execute function public.notify_social_activity();
create trigger trg_notify after insert or update of status on public.party_missions for each row execute function public.notify_social_activity();
create trigger trg_notify after insert on public.party_mission_checkins for each row execute function public.notify_social_activity();
create trigger trg_notify after insert on public.operator_feed for each row execute function public.notify_social_activity();
create trigger trg_notify after insert on public.feed_replies for each row execute function public.notify_social_activity();
create trigger trg_notify after update of last_message_at on public.navi_companion_threads for each row execute function public.notify_social_activity();

-- 5. Challenges and likes that the other person can actually see and use --------
create policy "Challenged operator sees the challenge" on public.operator_feed for select to authenticated
  using (content_type = 'CHALLENGE' and metadata->>'challenged_id' = auth.uid()::text);

create or replace function public.respond_to_challenge(p_post_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_post public.operator_feed;
begin
  select * into v_post from public.operator_feed where id = p_post_id for update;
  if v_post.id is null or v_post.content_type <> 'CHALLENGE'
     or v_post.metadata->>'challenged_id' is distinct from auth.uid()::text
     or v_post.metadata->>'status' is distinct from 'pending' then
    raise exception 'No pending challenge for you';
  end if;
  update public.operator_feed
    set metadata = metadata || jsonb_build_object('status', case when p_accept then 'active' else 'declined' end)
    where id = p_post_id;
  perform public.notify_operator(v_post.operator_id, 'CHALLENGE',
    public.operator_name(auth.uid()) || case when p_accept then ' accepted your challenge' else ' declined your challenge' end,
    v_post.content, '/challenges', 'challenge-answer:' || p_post_id);
end;
$$;

create or replace function public.toggle_feed_like(p_post_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_post public.operator_feed; v_me text := auth.uid()::text; v_likes jsonb;
begin
  if v_me is null then raise exception 'Not authenticated'; end if;
  select * into v_post from public.operator_feed where id = p_post_id for update;
  if v_post.id is null or not (v_post.is_public or v_post.operator_id = auth.uid()) then
    raise exception 'Post not found';
  end if;
  v_likes := coalesce(v_post.likes, '[]'::jsonb);
  if v_likes ? v_me then
    v_likes := v_likes - v_me;
  else
    v_likes := v_likes || to_jsonb(v_me);
    if v_post.operator_id <> auth.uid() then
      perform public.notify_operator(v_post.operator_id, 'FEED_LIKE', public.operator_name(auth.uid()) || ' liked your post',
        v_post.content, '/social', 'like:' || p_post_id || ':' || v_me, interval '1 day');
    end if;
  end if;
  update public.operator_feed set likes = v_likes where id = p_post_id;
  return v_likes;
end;
$$;
revoke execute on function public.respond_to_challenge(uuid, boolean), public.toggle_feed_like(uuid) from public, anon;
grant execute on function public.respond_to_challenge(uuid, boolean), public.toggle_feed_like(uuid) to authenticated;
