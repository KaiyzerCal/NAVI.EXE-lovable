import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { triggerEmbed } from "../_shared/embedTrigger.ts";

type NaviAction = {
  type: string;
  params: Record<string, unknown>;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*", // Allow everything
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400", // Tell the browser to remember this for 24 hours
};

// Deliberately excludes xp_total/operator_xp/operator_level/codex_points/
// cali_coins/streak_freeze_count — those are the exact fields award_xp/
// complete_quest/purchase_shop_item validate and award. update_profile runs
// via service_role (bypasses the DB trigger that blocks direct writes to
// those columns for normal users), and this action list is whatever the
// request body says, with no check that it came from a real AI decision —
// so any authenticated user could previously set their own balance/level to
// anything by calling navi-actions directly with a crafted update_profile
// action. Verified live before this fix landed.
// current_streak/longest_streak were removed too: they aren't in Claude's
// update_profile tool schema (navi-chat/index.ts) — there's no legitimate
// reason for this action to ever set them — and leaving them here let any
// authenticated user set their own streak to an arbitrary multiple of 7 via
// a raw POST, which defeats the award_streak_freeze eligibility check below.
// navi_level removed — it's now an earned stat (award_xp computes it from
// xp_total), locked at the DB level by protect_privileged_profile_columns()
// the same as operator_level. Listing it here would just mean a non-admin
// write attempt fails at the trigger instead of never being offered.
// Boosts with real value are sold, not granted by chat.
const SHOP_ONLY_STATS = ["xp_multiplier", "quest_slots", "skin_trial"];

// Bond grows from activity (database triggers), so it is not settable here.
const profileAllowedKeys = [
  "display_name", "character_class", "mbti_type",
  "navi_name", "navi_personality", "equipped_skin", "subclass",
  "onboarding_done", "notification_settings", "user_navi_description", "last_active",
] as const;

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value === "string") return value.split(",").map(p => p.trim()).filter(Boolean);
  return [];
}

async function logActivity(sb: ReturnType<typeof createClient>, userId: string, eventType: string, description: string, xpAmount: number) {
  const { error } = await sb.from("activity_log").insert({
    user_id: userId, event_type: eventType, description, xp_amount: xpAmount,
  });
  if (error) console.error("[navi-actions] logActivity error:", error);
}

async function awardXP(sb: ReturnType<typeof createClient>, userId: string, amount: number) {
  // Delegates to the award_xp RPC — same validated, capped (0-200), atomic
  // path the client uses, instead of a separate uncapped inline update.
  // _user_id is only honored because this runs as service_role.
  const { error } = await sb.rpc("award_xp", { _amount: amount, _user_id: userId });
  if (error) console.error("[navi-actions] awardXP error:", error);
}

async function executeAction(sb: ReturnType<typeof createClient>, userId: string, action: NaviAction) {
  const params = action.params || {};
  console.log(`[navi-actions] Executing: ${action.type}`, JSON.stringify(params));

  switch (action.type) {
    case "create_quest": {
      const { data, error } = await sb.from("quests").insert({
        user_id: userId,
        name: String(params.name || "New Quest"),
        description: params.description ? String(params.description) : null,
        type: String(params.type || "Daily"),
        total: Number(params.total || 1),
        xp_reward: Number(params.xp_reward || 50),
        progress: Number(params.progress || 0),
        completed: false,
        linked_skill_id: params.linked_skill_id ? String(params.linked_skill_id) : null,
        loot_description: String(params.loot_description || ""),
        equipment_reward_id: params.equipment_reward_id ? String(params.equipment_reward_id) : null,
        buff_reward_id: params.buff_reward_id ? String(params.buff_reward_id) : null,
        debuff_penalty_id: params.debuff_penalty_id ? String(params.debuff_penalty_id) : null,
      }).select().single();
      if (error) throw error;
      console.log("[navi-actions] Quest created:", data?.id);
      await logActivity(sb, userId, "quest_created", `Quest created: ${String(params.name || "New Quest")}`, 0);
      triggerEmbed(userId, "quests");
      return;
    }

    case "update_quest": {
      if (!params.quest_id) throw new Error("Missing quest_id");
      const updates: Record<string, unknown> = {};
      for (const key of ["name", "description", "type", "total", "xp_reward", "progress", "linked_skill_id", "loot_description", "equipment_reward_id", "buff_reward_id", "debuff_penalty_id"]) {
        if (params[key] !== undefined) updates[key] = params[key];
      }
      // A description change invalidates the embedding — nulled so the stale
      // vector can't rank the quest by what it used to say. Other fields
      // (progress, completion, rewards) don't touch what got embedded.
      if (updates.description !== undefined) updates.embedding = null;
      const { error } = await sb.from("quests").update(updates).eq("id", String(params.quest_id)).eq("user_id", userId);
      if (error) throw error;
      await logActivity(sb, userId, "quest_updated", `Quest updated: ${String(params.quest_id)}`, 0);
      if (updates.description !== undefined) triggerEmbed(userId, "quests");
      return;
    }

    case "complete_quest": {
      if (!params.quest_id) throw new Error("Missing quest_id");
      // Same validated RPC the "mark complete" button uses — marks completed,
      // awards XP/codex/cali/quests_completed/skill XP, logs activity, and posts
      // to the feed, all in one transaction.
      const { error } = await sb.rpc("complete_quest", { p_quest_id: String(params.quest_id), p_user_id: userId });
      if (error) throw error;
      return;
    }

    case "update_quest_progress": {
      if (!params.quest_id) throw new Error("Missing quest_id");
      const { error } = await sb.from("quests")
        .update({ progress: Number(params.progress || 0) })
        .eq("id", String(params.quest_id)).eq("user_id", userId);
      if (error) throw error;
      return;
    }

    case "delete_quest": {
      if (!params.quest_id) throw new Error("Missing quest_id");
      const { error } = await sb.from("quests").delete().eq("id", String(params.quest_id)).eq("user_id", userId);
      if (error) throw error;
      await logActivity(sb, userId, "quest_deleted", "Quest deleted", 0);
      return;
    }

    case "award_xp": {
      const amount = Number(params.amount || 0);
      await awardXP(sb, userId, amount);
      await logActivity(sb, userId, "xp_gained", `Gained ${amount} XP`, amount);
      return;
    }

    case "create_skill": {
      const { data, error } = await sb.from("skills").insert({
        user_id: userId,
        name: String(params.name || "New Skill"),
        description: String(params.description || ""),
        category: String(params.category || "General"),
        max_level: Number(params.max_level || 10),
        level: Number(params.level || 1),
        xp: Number(params.xp || 0),
      }).select().single();
      if (error) throw error;
      console.log("[navi-actions] Skill created:", data?.id);
      await logActivity(sb, userId, "skill_created", `Skill created: ${String(params.name || "New Skill")}`, 0);
      return;
    }

    case "update_skill": {
      if (!params.skill_id) throw new Error("Missing skill_id");
      const updates: Record<string, unknown> = {};
      for (const key of ["name", "description", "category", "level", "max_level", "xp"]) {
        if (params[key] !== undefined) updates[key] = params[key];
      }
      const { error } = await sb.from("skills").update(updates).eq("id", String(params.skill_id)).eq("user_id", userId);
      if (error) throw error;
      return;
    }

    case "level_up_skill": {
      if (!params.skill_id) throw new Error("Missing skill_id");
      const { data: skill, error } = await sb.from("skills").select("level, max_level, name")
        .eq("id", String(params.skill_id)).eq("user_id", userId).single();
      if (error) throw error;
      if (skill && Number(skill.level) < Number(skill.max_level)) {
        const { error: ue } = await sb.from("skills").update({ level: Number(skill.level) + 1 })
          .eq("id", String(params.skill_id)).eq("user_id", userId);
        if (ue) throw ue;
        await logActivity(sb, userId, "skill_levelup", `${skill.name} leveled up to ${Number(skill.level) + 1}`, 0);
      }
      return;
    }

    case "delete_skill": {
      if (!params.skill_id) throw new Error("Missing skill_id");
      const { error } = await sb.from("skills").delete().eq("id", String(params.skill_id)).eq("user_id", userId);
      if (error) throw error;
      await logActivity(sb, userId, "skill_deleted", "Skill deleted", 0);
      return;
    }

    case "create_subskill": {
      if (!params.skill_id) throw new Error("Missing skill_id");
      const { error } = await sb.from("subskills").insert({
        user_id: userId,
        skill_id: String(params.skill_id),
        name: String(params.name || "New Subskill"),
        description: String(params.description || ""),
        level: Number(params.level || 1),
      });
      if (error) throw error;
      return;
    }

    case "update_subskill": {
      if (!params.subskill_id) throw new Error("Missing subskill_id");
      const updates: Record<string, unknown> = {};
      for (const key of ["name", "description", "level", "skill_id"]) {
        if (params[key] !== undefined) updates[key] = params[key];
      }
      const { error } = await sb.from("subskills").update(updates).eq("id", String(params.subskill_id)).eq("user_id", userId);
      if (error) throw error;
      return;
    }

    case "delete_subskill": {
      if (!params.subskill_id) throw new Error("Missing subskill_id");
      const { error } = await sb.from("subskills").delete().eq("id", String(params.subskill_id)).eq("user_id", userId);
      if (error) throw error;
      return;
    }

    case "update_profile": {
      const updates: Record<string, unknown> = {};
      for (const key of profileAllowedKeys) {
        if (params[key] !== undefined) updates[key] = params[key];
      }
      if (Object.keys(updates).length === 0) return;
      const { error } = await sb.from("profiles").update(updates).eq("id", userId);
      if (error) throw error;
      await logActivity(sb, userId, "profile_updated", `Profile updated: ${Object.keys(updates).join(", ")}`, 0);
      return;
    }

    case "create_reminder": {
      if (!params.text || !params.when) throw new Error("A reminder needs text and a time");
      const { error } = await sb.rpc("add_reminder", { p_text: String(params.text), p_when: String(params.when), p_user_id: userId });
      if (error) throw error;
      return;
    }

    case "create_journal": {
      const title = String(params.title || "New Entry");
      const xpEarned = Math.min(25, Math.max(0, Number(params.xp_earned) || 10));
      const { data, error } = await sb.from("journal_entries").insert({
        user_id: userId,
        title,
        content: String(params.content || ""),
        tags: asStringArray(params.tags),
        xp_earned: xpEarned,
        category: String(params.category || "personal"),
        importance: String(params.importance || "medium"),
      }).select().single();
      if (error) throw error;
      console.log("[navi-actions] Journal created:", data?.id);
      await awardXP(sb, userId, xpEarned);
      await logActivity(sb, userId, "journal_created", `Journal entry: ${title}`, xpEarned);
      triggerEmbed(userId, "journal");
      return;
    }

    case "update_journal": {
      if (!params.entry_id) throw new Error("Missing entry_id");
      const updates: Record<string, unknown> = {};
      if (params.title !== undefined) updates.title = params.title;
      if (params.content !== undefined) updates.content = params.content;
      if (params.tags !== undefined) updates.tags = asStringArray(params.tags);
      if (params.category !== undefined) updates.category = params.category;
      if (params.importance !== undefined) updates.importance = params.importance;
      // Content invalidates the embedding; title/tags/category/importance
      // don't touch what got embedded.
      if (updates.content !== undefined) updates.embedding = null;
      const { error } = await sb.from("journal_entries").update(updates).eq("id", String(params.entry_id)).eq("user_id", userId);
      if (error) throw error;
      if (updates.content !== undefined) triggerEmbed(userId, "journal");
      return;
    }

    case "delete_journal": {
      if (!params.entry_id) throw new Error("Missing entry_id");
      const { error } = await sb.from("journal_entries").delete().eq("id", String(params.entry_id)).eq("user_id", userId);
      if (error) throw error;
      await logActivity(sb, userId, "journal_deleted", "Journal entry deleted", 0);
      return;
    }

    case "create_equipment": {
      const { data, error } = await sb.from("equipment").insert({
        user_id: userId,
        name: String(params.name || "New Item"),
        description: String(params.description || ""),
        slot: String(params.slot || "accessory"),
        rarity: String(params.rarity || "common"),
        stat_bonuses: (params.stat_bonuses as Record<string, unknown>) || {},
        // Only a raid drop counts toward gear bonuses; it can't be claimed here.
        obtained_from: params.obtained_from === "raid" ? "manual" : String(params.obtained_from || "manual"),
        buff_id: params.buff_id ? String(params.buff_id) : null,
        is_equipped: Boolean(params.is_equipped || false),
      }).select().single();
      if (error) throw error;
      console.log("[navi-actions] Equipment created:", data?.id);
      await logActivity(sb, userId, "equipment_created", `Equipment created: ${String(params.name || "New Item")}`, 0);
      return;
    }

    case "update_equipment": {
      if (!params.item_id) throw new Error("Missing item_id");
      const updates: Record<string, unknown> = {};
      for (const key of ["name", "description", "slot", "rarity", "stat_bonuses", "buff_id", "is_equipped"]) {
        if (params[key] !== undefined) updates[key] = params[key];
      }
      const { data: current } = await sb.from("equipment").select("obtained_from").eq("id", String(params.item_id)).eq("user_id", userId).maybeSingle();
      if ((current as any)?.obtained_from === "raid") delete updates.stat_bonuses;
      const { error } = await sb.from("equipment").update(updates).eq("id", String(params.item_id)).eq("user_id", userId);
      if (error) throw error;
      return;
    }

    case "equip_item": {
      let itemId = params.item_id ? String(params.item_id) : null;
      let slot: string | null = null;
      let name = "Item";
      if (itemId) {
        const { data: item, error } = await sb.from("equipment").select("id, slot, name")
          .eq("id", itemId).eq("user_id", userId).single();
        if (error) throw error;
        if (!item) throw new Error("Item not found");
        slot = item.slot as string; name = item.name as string;
      } else if (params.name) {
        const { data: item, error } = await sb.from("equipment").select("id, slot, name")
          .eq("user_id", userId).ilike("name", String(params.name)).single();
        if (error) throw error;
        if (!item) throw new Error("Item not found");
        itemId = item.id as string; slot = item.slot as string; name = item.name as string;
      }
      if (!itemId || !slot) throw new Error("No item to equip");
      await sb.from("equipment").update({ is_equipped: false }).eq("user_id", userId).eq("slot", slot).eq("is_equipped", true);
      const { error } = await sb.from("equipment").update({ is_equipped: true }).eq("id", itemId).eq("user_id", userId);
      if (error) throw error;
      await logActivity(sb, userId, "item_equipped", `Equipped: ${name}`, 0);
      return;
    }

    case "unequip_item": {
      if (params.item_id) {
        const { error } = await sb.from("equipment").update({ is_equipped: false }).eq("id", String(params.item_id)).eq("user_id", userId);
        if (error) throw error;
      } else if (params.name) {
        const { error } = await sb.from("equipment").update({ is_equipped: false }).eq("user_id", userId).ilike("name", String(params.name));
        if (error) throw error;
      }
      return;
    }

    case "delete_equipment": {
      if (!params.item_id) throw new Error("Missing item_id");
      const { error } = await sb.from("equipment").delete().eq("id", String(params.item_id)).eq("user_id", userId);
      if (error) throw error;
      await logActivity(sb, userId, "equipment_deleted", "Equipment deleted", 0);
      return;
    }

    case "create_buff": {
      if (SHOP_ONLY_STATS.includes(String(params.stat_affected))) throw new Error("That boost can only come from the shop");
      const expiresAt = params.duration_hours ? new Date(Date.now() + Number(params.duration_hours) * 3600000).toISOString() : null;
      const effectType = String(params.effect_type || "buff");
      const { data, error } = await sb.from("buffs").insert({
        user_id: userId,
        name: String(params.name || "Buff"),
        description: String(params.description || ""),
        effect_type: effectType,
        stat_affected: String(params.stat_affected || ""),
        modifier_value: Number(params.modifier_value || 0),
        duration_hours: params.duration_hours ? Number(params.duration_hours) : null,
        source: String(params.source || "navi"),
        expires_at: expiresAt,
      }).select().single();
      if (error) throw error;
      console.log("[navi-actions] Buff created:", data?.id);
      await logActivity(sb, userId, effectType === "debuff" ? "debuff_applied" : "buff_applied", `${effectType === "debuff" ? "Debuff" : "Buff"}: ${String(params.name || "Buff")}`, 0);
      return;
    }

    case "update_buff": {
      if (!params.buff_id) throw new Error("Missing buff_id");
      const { data: current } = await sb.from("buffs").select("stat_affected").eq("id", String(params.buff_id)).eq("user_id", userId).maybeSingle();
      if (SHOP_ONLY_STATS.includes(String(params.stat_affected)) || SHOP_ONLY_STATS.includes(String((current as any)?.stat_affected))) throw new Error("That boost can only come from the shop");
      const updates: Record<string, unknown> = {};
      for (const key of ["name", "description", "effect_type", "stat_affected", "modifier_value", "duration_hours", "source", "expires_at"]) {
        if (params[key] !== undefined) updates[key] = params[key];
      }
      const { error } = await sb.from("buffs").update(updates).eq("id", String(params.buff_id)).eq("user_id", userId);
      if (error) throw error;
      return;
    }

    case "remove_buff": {
      if (params.buff_id) {
        const { error } = await sb.from("buffs").delete().eq("id", String(params.buff_id)).eq("user_id", userId);
        if (error) throw error;
      } else if (params.name) {
        const { error } = await sb.from("buffs").delete().eq("user_id", userId).ilike("name", String(params.name));
        if (error) throw error;
      }
      return;
    }

    // Only achievements NAVI made (source "navi") can be edited. Built-in ones
    // unlock from real activity, and none of these award XP.
    case "create_achievement": {
      const name = String(params.name ?? "").trim().slice(0, 80);
      if (!name) return;
      const { count } = await sb.from("achievements").select("id", { count: "exact", head: true })
        .eq("user_id", userId).eq("source", "navi");
      if ((count ?? 0) >= 50) return;
      const unlocked = params.unlocked === true;
      const { error } = await sb.from("achievements").insert({
        user_id: userId, name, description: String(params.description ?? "").slice(0, 280),
        category: "custom", source: "navi", xp: 0, unlocked,
        unlocked_at: unlocked ? new Date().toISOString() : null,
      });
      if (error) throw error;
      return;
    }

    case "update_achievement": {
      if (!params.achievement_id) return;
      const updates: Record<string, unknown> = {};
      if (params.name) updates.name = String(params.name).slice(0, 80);
      if (params.description !== undefined) updates.description = String(params.description).slice(0, 280);
      if (typeof params.unlocked === "boolean") {
        updates.unlocked = params.unlocked;
        updates.unlocked_at = params.unlocked ? new Date().toISOString() : null;
      }
      if (Object.keys(updates).length === 0) return;
      const { error } = await sb.from("achievements").update(updates)
        .eq("id", String(params.achievement_id)).eq("user_id", userId).eq("source", "navi");
      if (error) throw error;
      return;
    }

    // Freezes apply themselves on a missed day; "using" one by hand would only waste it.
    case "use_streak_freeze":
      return;

    case "award_streak_freeze": {
      // Validated server-side: award_streak_freeze_if_eligible re-checks
      // current_streak itself (not client-supplied) is a positive multiple
      // of 7 that hasn't already been paid out, so calling this action
      // repeatedly (or out of order) can't farm free copies of the item.
      const { data, error } = await sb.rpc("award_streak_freeze_if_eligible", { _user_id: userId });
      if (error) { console.error("[navi-actions] award_streak_freeze error:", error); return; }
      const row = Array.isArray(data) ? data[0] : data;
      if (row?.awarded) {
        await logActivity(sb, userId, "streak_freeze_earned", "Streak freeze earned (7-day milestone)", 0);
      }
      return;
    }

    default:
      console.warn(`[navi-actions] Unknown action type: ${action.type}`);
      return;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { 
      status: 200, 
      headers: corsHeaders 
    });
  }

  try {
    // Read the body FIRST (can only be read once)
    const bodyText = await req.text();
    console.log("[navi-actions] Request received, body length:", bodyText.length);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      console.error("[navi-actions] No auth header");
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    // Try both key names - SUPABASE_ANON_KEY is auto-provided by Supabase runtime
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    console.log("[navi-actions] Auth check - hasAnonKey:", Boolean(Deno.env.get("SUPABASE_ANON_KEY")), "hasPublishableKey:", Boolean(Deno.env.get("SUPABASE_PUBLISHABLE_KEY")));

    // Validate user token using the token directly with getUser
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData?.user?.id) {
      console.error("[navi-actions] Auth failed:", userError?.message || "No user data");
      return new Response(JSON.stringify({ error: "Unauthorized", detail: userError?.message }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;
    console.log("[navi-actions] Authenticated user:", userId);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    let body: { actions?: NaviAction[] };
    try {
      body = JSON.parse(bodyText);
    } catch {
      console.error("[navi-actions] Invalid JSON body");
      return new Response(JSON.stringify({ error: "Invalid JSON" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const actions = Array.isArray(body?.actions) ? (body.actions as NaviAction[]) : [];
    console.log("[navi-actions] Actions to execute:", actions.length, actions.map(a => a.type));

    if (actions.length === 0) {
      return new Response(JSON.stringify({ ok: true, results: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: Array<{ type: string; success: boolean; error?: string }> = [];
    for (const action of actions) {
      try {
        await executeAction(adminClient as any, userId, action);
        results.push({ type: action.type, success: true });
        console.log(`[navi-actions] ✓ ${action.type} succeeded`);
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        console.error(`[navi-actions] ✗ ${action.type} failed:`, errMsg);
        results.push({ type: action.type, success: false, error: errMsg });
      }
    }

    console.log("[navi-actions] Final results:", JSON.stringify(results));
    return new Response(JSON.stringify({ ok: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[navi-actions] Fatal error:", error instanceof Error ? error.message : error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
