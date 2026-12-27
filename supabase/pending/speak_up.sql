-- Alert categories people can switch off, a streak warning in the evening check-in,
-- and letting people delete what Navi remembers about them.

create or replace function public.push_new_notification()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_group text;
begin
  begin
    -- Each kind of alert can be switched off in Settings. It still shows inside the app.
    v_group := case
      when new.type = 'DM' then 'messages'
      when new.type in ('NAVI', 'HANGOUT', 'CHECKIN') then 'navi'
      when new.type in ('REMINDER', 'QUEST_DUE') then 'questReminders'
      when new.type = 'STREAK' then 'streakWarnings'
      when new.type in ('LOOT', 'RAID', 'ACHIEVEMENT', 'CHALLENGE', 'MISSION') then 'game'
      when new.type in ('FOLLOW', 'FEED_LIKE', 'FEED_REPLY', 'PARTY_INVITE', 'GUILD_INVITE') then 'social'
    end;
    if v_group is not null and exists (select 1 from public.profiles p where p.id = new.user_id and p.notification_settings ->> v_group = 'false') then
      return new;
    end if;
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

create or replace function public.evening_checkins()
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  for r in
    select p.id, count(q.id) as open, operator_today(p.id) as day,
      max(case when p.streak_last_date = operator_today(p.id) - 1 then p.current_streak else 0 end) as at_risk from profiles p
      join quests q on q.user_id = p.id and q.type = 'Daily' and not coalesce(q.completed, false)
    where extract(hour from now() at time zone operator_tz(p.id)) = 20
      and coalesce(p.last_active, p.created_at) > now() - interval '7 days'
      and not exists (select 1 from notifications n where n.user_id = p.id and n.metadata->>'key' = 'evening:' || operator_today(p.id))
    group by p.id limit 200
  loop
    perform notify_operator(r.id, 'CHECKIN', 'Evening check-in',
      r.open || case when r.open = 1 then ' mission is still open.' else ' missions are still open.' end || case when r.at_risk >= 3 then ' One quest keeps your ' || r.at_risk || '-day streak.' else ' Finish up or plan tomorrow.' end, '/?checkin=1', 'evening:' || r.day);
  end loop;
end; $$;

-- The daily Navi message is sent by a server function through this.
grant execute on function public.notify_operator(uuid, text, text, text, text, text, interval) to service_role;

grant delete on public.navi_core_memory to authenticated;
create policy "Delete own memories" on public.navi_core_memory for delete to authenticated using (auth.uid() = user_id);
grant delete on public.navi_diary, public.navi_hangout_memories to authenticated;
