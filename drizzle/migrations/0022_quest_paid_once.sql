-- A quest pays its XP and coins once. Without this, reopening a finished quest and finishing it again paid again.
create table public.quest_paid (
  quest_id uuid primary key references public.quests(id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.quest_paid enable row level security;
revoke all on public.quest_paid from public, anon, authenticated;
grant all on public.quest_paid to service_role;

insert into public.quest_paid (quest_id) select id from public.quests where completed on conflict do nothing;

create or replace function public.complete_quest(p_quest_id uuid, p_user_id uuid default null::uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_user_id uuid; v_quest record; v_skill record; v_prof record;
  v_codex_map jsonb := '{"Daily":10,"Weekly":30,"Main":50,"Side":20,"Minor":5,"Epic":100}'::jsonb;
  v_cali_map  jsonb := '{"Daily":2,"Weekly":8,"Main":12,"Side":5,"Minor":1,"Epic":25}'::jsonb;
  v_skill_xp integer; v_skill_level integer; v_day date; v_rewarded integer;
begin
  if auth.role() = 'service_role' and p_user_id is not null then v_user_id := p_user_id;
  else v_user_id := auth.uid(); end if;
  if v_user_id is null then raise exception 'Not authenticated'; end if;

  update public.quests set completed = true, progress = total
    where id = p_quest_id and user_id = v_user_id and completed = false
    returning * into v_quest;
  if v_quest is null then raise exception 'Quest not found or already completed'; end if;

  -- Paid before (it was reopened): mark it done again, with no second reward.
  insert into public.quest_paid (quest_id) values (p_quest_id) on conflict do nothing;
  if not found then return; end if;

  perform public.award_xp(least(greatest(coalesce(v_quest.xp_reward, 0), 0), 200), v_user_id);

  v_day := public.operator_today(v_user_id);
  insert into public.xp_ledger (user_id, day) values (v_user_id, v_day) on conflict do nothing;
  update public.xp_ledger set quest_rewards = quest_rewards + 1
    where user_id = v_user_id and day = v_day returning quest_rewards into v_rewarded;

  perform set_config('app.bypass_economy_guard', 'on', true);
  update public.profiles set
    codex_points = coalesce(codex_points, 0) + case when v_rewarded <= 20 then coalesce((v_codex_map ->> coalesce(v_quest.type, 'Daily'))::integer, 10) else 0 end,
    cali_coins = coalesce(cali_coins, 0) + case when v_rewarded <= 20 then coalesce((v_cali_map ->> coalesce(v_quest.type, 'Daily'))::integer, 2) else 0 end,
    quests_completed = coalesce(quests_completed, 0) + 1
    where id = v_user_id;
  perform set_config('app.bypass_economy_guard', '', true);

  if v_quest.linked_skill_id is not null then
    select * into v_skill from public.skills where id = v_quest.linked_skill_id and user_id = v_user_id;
    if v_skill is not null then
      v_skill_xp := coalesce(v_skill.xp, 0) + 25;
      v_skill_level := coalesce(v_skill.level, 1);
      while v_skill_level < coalesce(v_skill.max_level, 10) and v_skill_xp >= v_skill_level * 100 loop
        v_skill_xp := v_skill_xp - v_skill_level * 100;
        v_skill_level := v_skill_level + 1;
      end loop;
      update public.skills set level = v_skill_level, xp = v_skill_xp where id = v_quest.linked_skill_id;
    end if;
  end if;

  insert into public.activity_log (user_id, event_type, description, xp_amount)
    values (v_user_id, 'quest_completed', 'Quest completed: ' || v_quest.name, coalesce(v_quest.xp_reward, 0));
  select display_name, navi_name, character_class, mbti_type, operator_level into v_prof
    from public.profiles where id = v_user_id;
  insert into public.operator_feed
    (operator_id, display_name, navi_name, character_class, mbti_type, operator_level, content_type, content, metadata, likes, is_public)
    values (v_user_id, v_prof.display_name, v_prof.navi_name, v_prof.character_class, v_prof.mbti_type, v_prof.operator_level,
      'QUEST_COMPLETE', coalesce(v_prof.display_name, 'Operator') || ' completed the quest: ' || v_quest.name,
      jsonb_build_object('quest_name', v_quest.name, 'quest_type', v_quest.type, 'xp_earned', v_quest.xp_reward), '[]'::jsonb, true);
end;
$$;
