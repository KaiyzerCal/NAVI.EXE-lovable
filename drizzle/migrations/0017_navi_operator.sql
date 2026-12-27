-- Navi can act on your social world, repeating reminders, and tighter message rules.

-- The people you can plan with, spar, message or invite from chat.
create or replace function public.my_circle()
returns table(id uuid, display_name text, navi_name text, username text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.navi_name, p.username
  from public.profiles p
  where p.id in (select public.navi_circle(auth.uid())) and p.id <> auth.uid()
$$;
revoke all on function public.my_circle() from public, anon;
grant execute on function public.my_circle() to authenticated, service_role;

-- What Navi needs to know to answer "what's waiting for me?". Never message text.
create or replace function public.navi_briefing(p_user uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare friends text; unread text; waiting text; upcoming text; rem text;
  tz text := public.operator_tz(p_user);
begin
  select string_agg(public.operator_name(c), ', ') into friends
    from (select c from public.navi_circle(p_user) c where c <> p_user limit 30) x;
  select string_agg(public.operator_name(other) || ' (' || n || ')', ', ') into unread from (
    select case when sender_user_id = p_user then receiver_user_id else sender_user_id end as other,
           case when sender_user_id = p_user then coalesce(sender_unread, 0) else coalesce(receiver_unread, 0) end as n
    from public.navi_message_threads where p_user in (sender_user_id, receiver_user_id)) t
    where n > 0 and not public.is_blocked(p_user, other);
  select string_agg(line, '; ') into waiting from (
    select 'shared mission "' || title || '" proposed by ' || public.operator_name(from_user)
           || ' for ' || public.plan_when(starts_at, p_user) as line
      from public.navi_plans where to_user = p_user and status = 'proposed' and starts_at > now()
    union all
    select 'spar challenge from ' || public.operator_name(challenger)
      from public.navi_spars where opponent = p_user and status = 'pending'
    union all
    select kind || ' invite from ' || public.operator_name(inviter)
      from public.group_invites where invitee = p_user and not public.is_blocked(p_user, inviter)
    limit 12) w;
  select string_agg('"' || title || '" with ' || public.operator_name(case when from_user = p_user then to_user else from_user end)
           || ', ' || public.plan_when(starts_at, p_user), '; ') into upcoming
    from public.navi_plans where p_user in (from_user, to_user) and status = 'accepted' and starts_at > now();
  select string_agg(line, '; ') into rem from (
    select '"' || text || '" at ' || to_char(due_at at time zone tz, 'Dy Mon DD HH12:MI AM')
           || coalesce(', repeats ' || repeat, '') || ' [id ' || id || ']' as line
    from public.reminders where user_id = p_user and sent_at is null order by due_at limit 10) r;
  return concat_ws(E'\n',
    'Friends, party and guild: ' || coalesce(friends, 'none yet'),
    'Unread messages from: ' || coalesce(unread, 'nobody'),
    'Waiting for their answer: ' || coalesce(waiting, 'nothing'),
    'Planned missions: ' || coalesce(upcoming, 'none'),
    'Open reminders: ' || coalesce(rem, 'none'));
end $$;
revoke all on function public.navi_briefing(uuid) from public, anon, authenticated;
grant execute on function public.navi_briefing(uuid) to service_role;

-- Repeating reminders: when one is sent, the next one is created.
alter table public.reminders add column if not exists repeat text
  check (repeat in ('daily', 'weekdays', 'weekly'));

create or replace function public.add_repeating_reminder(p_text text, p_when text, p_repeat text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_due timestamptz;
begin
  if p_repeat is null or p_repeat not in ('daily', 'weekdays', 'weekly') then
    raise exception 'Repeat must be daily, weekdays or weekly';
  end if;
  v_due := public.add_reminder(p_text, p_when);
  update public.reminders set repeat = p_repeat
   where id = (select id from public.reminders
               where user_id = auth.uid() and due_at = v_due and sent_at is null and repeat is null
                 and text = left(btrim(p_text), 160) limit 1);
  return v_due;
end $$;
revoke all on function public.add_repeating_reminder(text, text, text) from public, anon;
grant execute on function public.add_repeating_reminder(text, text, text) to authenticated;

create or replace function public.next_repeat_reminder()
returns trigger language plpgsql security definer set search_path = public as $$
declare tz text := public.operator_tz(new.user_id); local_due timestamp; nxt timestamptz;
begin
  local_due := new.due_at at time zone tz;
  loop
    local_due := local_due + case when new.repeat = 'weekly' then interval '7 days' else interval '1 day' end;
    nxt := local_due at time zone tz;
    exit when nxt > now() and (new.repeat <> 'weekdays' or extract(isodow from local_due) < 6);
  end loop;
  insert into public.reminders (user_id, text, due_at, repeat) values (new.user_id, new.text, nxt, new.repeat);
  return new;
end $$;
drop trigger if exists trg_next_repeat_reminder on public.reminders;
create trigger trg_next_repeat_reminder after update of sent_at on public.reminders
  for each row when (old.sent_at is null and new.sent_at is not null and new.repeat is not null)
  execute function public.next_repeat_reminder();

-- One conversation per pair of people.
create unique index if not exists navi_message_threads_one_per_pair
  on public.navi_message_threads (least(sender_user_id, receiver_user_id), greatest(sender_user_id, receiver_user_id));

-- A participant could rewrite the other person's message, or move a conversation to someone else.
create or replace function public.guard_message_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (to_jsonb(new) - 'deleted_by_sender' - 'deleted_by_recipient')
     is distinct from (to_jsonb(old) - 'deleted_by_sender' - 'deleted_by_recipient') then
    raise exception 'Sent messages can''t be changed';
  end if;
  if new.deleted_by_sender is distinct from old.deleted_by_sender and auth.uid() is distinct from old.sender_user_id then
    raise exception 'You can only remove your own copy';
  end if;
  if new.deleted_by_recipient is distinct from old.deleted_by_recipient and auth.uid() is not distinct from old.sender_user_id then
    raise exception 'You can only remove your own copy';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_message_update on public.navi_messages;
create trigger trg_guard_message_update before update on public.navi_messages
  for each row execute function public.guard_message_update();

create or replace function public.guard_thread_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and (new.sender_user_id is distinct from old.sender_user_id
      or new.receiver_user_id is distinct from old.receiver_user_id) then
    raise exception 'A conversation can''t be moved to someone else';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_thread_update on public.navi_message_threads;
create trigger trg_guard_thread_update before update on public.navi_message_threads
  for each row execute function public.guard_thread_update();
