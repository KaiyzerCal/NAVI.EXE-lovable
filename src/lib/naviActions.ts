import { supabase } from "@/integrations/supabase/client";
import { triggerEmbed } from "@/lib/embedTrigger";

export interface NaviAction {
  type: string;
  params: Record<string, any>;
}

export interface NaviActionResult {
  type: string;
  success: boolean;
  message: string;
  affectedTables?: string[];
  affectedIds?: Record<string, string | number | null>;
  xpAwarded?: number;
  levelBefore?: number;
  levelAfter?: number;
  navigateTo?: string;
  refreshSections?: string[];
  error?: string;
}

const SUPPORTED_ROUTES = new Set([
  "/", "/navi", "/mavis", "/character", "/quests", "/journal", "/stats",
  "/party", "/settings", "/games", "/guild", "/social", "/inbox",
  "/agents", "/search", "/notifications", "/upgrade",
]);

const TAB_TO_ROUTE: Record<string, string> = {
  home: "/", dashboard: "/", index: "/",
  navi: "/navi", mavis: "/mavis", chat: "/mavis",
  character: "/character", profile: "/character",
  quests: "/quests", journal: "/journal", vault: "/journal",
  stats: "/stats", party: "/party", settings: "/settings",
  games: "/games", guild: "/guild", social: "/social",
  inbox: "/inbox", messages: "/inbox", agents: "/agents",
  search: "/search", notifications: "/notifications", upgrade: "/upgrade",
};

const VALID_REFRESH_SECTIONS = new Set([
  "profile", "quests", "skills", "journal", "equipment",
  "buffs", "activity_log", "achievements", "all",
]);

const DASHBOARD_DB_FIELDS: Record<string, string> = {
  display_name: "display_name", navi_name: "navi_name",
  current_streak: "current_streak", xp_total: "xp_total",
  operator_level: "operator_level", navi_level: "navi_level",
};

export function parseActions(text: string): { cleanText: string; actions: NaviAction[] } {
  // ── New format: ```actions ... ``` block ─────────────────────────────────
  const actionsBlockRegex = /```actions\s*([\s\S]*?)```/i;
  const blockMatch = actionsBlockRegex.exec(text);
  if (blockMatch) {
    const jsonStr = blockMatch[1].trim();
    const cleanText = text.slice(0, blockMatch.index) + text.slice(blockMatch.index + blockMatch[0].length);
    try {
      const parsed = JSON.parse(jsonStr) as { actions: NaviAction[] };
      const actions: NaviAction[] = Array.isArray(parsed.actions) ? parsed.actions : [];
      return { cleanText: stripJsonNoise(cleanText).trim(), actions };
    } catch (e) {
      console.error("Failed to parse actions block JSON:", jsonStr, e);
      return { cleanText: stripJsonNoise(cleanText).trim(), actions: [] };
    }
  }

  // ── Legacy fallback: :::ACTION{...}::: format ───────────────────────────
  const actions: NaviAction[] = [];
  let cleanText = text;
  const marker = ":::ACTION";

  let safety = 0;
  while (safety++ < 50) {
    const start = cleanText.indexOf(marker);
    if (start === -1) break;
    const jsonStart = start + marker.length;
    let depth = 0;
    let jsonEnd = -1;
    for (let i = jsonStart; i < cleanText.length; i++) {
      if (cleanText[i] === "{") depth++;
      else if (cleanText[i] === "}") {
        depth--;
        if (depth === 0) { jsonEnd = i; break; }
      }
    }
    if (jsonEnd === -1) break;
    const jsonStr = cleanText.slice(jsonStart, jsonEnd + 1);
    const afterJson = cleanText.indexOf(":::", jsonEnd + 1);
    const removeEnd = afterJson !== -1 ? afterJson + 3 : jsonEnd + 1;
    try {
      actions.push(JSON.parse(jsonStr));
    } catch (e) {
      console.error("Failed to parse action JSON:", jsonStr, e);
    }
    cleanText = cleanText.slice(0, start) + cleanText.slice(removeEnd);
  }

  return { cleanText: stripJsonNoise(cleanText).trim(), actions };
}

// Strip stray ```json ... ``` blocks that look like raw action payloads from user-visible text.
function stripJsonNoise(text: string): string {
  return text.replace(/```json\s*\{[\s\S]*?\}\s*```/gi, "").replace(/```actions[\s\S]*?```/gi, "");
}

async function logActivity(userId: string, eventType: string, description: string, xpAmount: number) {
  const { error } = await supabase.from("activity_log").insert({
    user_id: userId, event_type: eventType, description, xp_amount: xpAmount,
  });
  if (error) console.error("logActivity error:", error);
}

function fail(type: string, message: string, error?: string): NaviActionResult {
  return { type, success: false, message, error: error ?? message };
}
function ok(type: string, message: string, extra: Partial<NaviActionResult> = {}): NaviActionResult {
  return { type, success: true, message, ...extra };
}

// One canonical XP application path used by every action that grants XP.
// Delegates the actual write to the award_xp RPC — same validated, capped
// (0-200 per call), buff-multiplier-aware, atomic path navi-actions/
// index.ts (the primary server call this file only runs as a fallback for)
// uses. This used to be a hand-rolled duplicate: a raw, uncapped profile
// update with no buff support, using levelFromTotalXp's cumulative-XP curve
// to compute operator_level — a different formula than the RPC's actual
// per-level-reset model ((level+1)*500, resetting operator_xp to 0 each
// level-up — see award_xp in supabase/migrations/20260803070000_economy_
// rpcs.sql), so operator_level here could silently disagree with the level
// shown everywhere else in the app.
async function applyXpToProfile(
  userId: string,
  amount: number
): Promise<{ ok: true; levelBefore: number; levelAfter: number; xpTotal: number } | { ok: false; error: string }> {
  const { data: before, error: beforeErr } = await supabase
    .from("profiles")
    .select("operator_level")
    .eq("id", userId)
    .maybeSingle();
  if (beforeErr) return { ok: false, error: beforeErr.message };
  const levelBefore = (before as any)?.operator_level ?? 1;

  const { data: newXpTotal, error: rpcErr } = await supabase.rpc("award_xp", { _amount: amount });
  if (rpcErr) return { ok: false, error: rpcErr.message };

  const { data: after, error: afterErr } = await supabase
    .from("profiles")
    .select("operator_level")
    .eq("id", userId)
    .maybeSingle();
  if (afterErr) return { ok: false, error: afterErr.message };
  const levelAfter = (after as any)?.operator_level ?? levelBefore;

  return { ok: true, levelBefore, levelAfter, xpTotal: (newXpTotal as number) ?? 0 };
}

export async function executeAction(userId: string, action: NaviAction): Promise<NaviActionResult> {
  const { type, params } = action || ({} as NaviAction);
  if (!type) return fail("unknown", "Action missing 'type'");
  if (!userId) return fail(type, "Missing user id");
  const p = params || {};

  try {
    switch (type) {
      // ───────── QUESTS ─────────
      case "create_quest": {
        if (!p.name) return fail(type, "Missing required param: name");
        const { data, error } = await supabase.from("quests").insert({
          user_id: userId,
          name: p.name,
          description: p.description ?? null,
          type: p.type || "Daily",
          total: p.total || 1,
          xp_reward: p.xp_reward ?? 50,
          linked_skill_id: p.linked_skill_id ?? null,
        }).select("id").maybeSingle();
        if (error) return fail(type, `Failed to create quest`, error.message);
        await logActivity(userId, "quest_created", `Quest created: ${p.name}`, 0);
        triggerEmbed(userId, "quests");
        return ok(type, `Created quest "${p.name}".`, {
          affectedTables: ["quests", "activity_log"],
          affectedIds: { quest_id: data?.id ?? null },
        });
      }
      case "complete_quest": {
        if (!p.quest_id) return fail(type, "Missing required param: quest_id");
        const { data: quest, error: qErr } = await supabase
          .from("quests").select("xp_reward, name")
          .eq("id", p.quest_id).eq("user_id", userId).maybeSingle();
        if (qErr) return fail(type, "Quest lookup failed", qErr.message);
        if (!quest) return fail(type, `No quest found with id ${p.quest_id}`);
        const level = async () => ((await supabase.from("profiles").select("operator_level, xp_total").eq("id", userId).maybeSingle()).data ?? {}) as { operator_level?: number; xp_total?: number };
        const before = await level();
        // The same server call the Quests page uses: XP, coins, skill XP and feed, paid once.
        const { error: upErr } = await supabase.rpc("complete_quest", { p_quest_id: p.quest_id });
        if (upErr) return fail(type, "Failed to complete quest", upErr.message);
        const after = await level();
        const gained = Math.max(0, (after.xp_total ?? 0) - (before.xp_total ?? 0));
        return ok(type, `Completed "${(quest as any).name}"${gained ? `, +${gained} XP` : ""}.`, {
          affectedTables: ["quests", "profiles", "skills", "activity_log"],
          affectedIds: { quest_id: p.quest_id },
          xpAwarded: gained,
          levelBefore: before.operator_level,
          levelAfter: after.operator_level,
        });
      }
      case "complete_quest_by_name": {
        if (!p.quest_name) return fail(type, "Missing required param: quest_name");
        const { data: quests, error } = await supabase.from("quests")
          .select("id, name, xp_reward, total")
          .eq("user_id", userId).eq("completed", false).ilike("name", `%${p.quest_name}%`).limit(1);
        if (error) return fail(type, "Quest lookup failed", error.message);
        const quest = quests?.[0];
        if (!quest) return fail(type, `No active quest matching "${p.quest_name}".`);
        return executeAction(userId, { type: "complete_quest", params: { quest_id: (quest as any).id } });
      }
      case "update_quest_progress": {
        if (!p.quest_id) return fail(type, "Missing required param: quest_id");
        if (p.progress === undefined) return fail(type, "Missing required param: progress");
        const { error } = await supabase.from("quests")
          .update({ progress: p.progress })
          .eq("id", p.quest_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to update progress", error.message);
        return ok(type, `Updated quest progress to ${p.progress}.`, {
          affectedTables: ["quests"], affectedIds: { quest_id: p.quest_id },
        });
      }
      case "progress_quest": {
        // find by id or name
        let questId: string | null = p.quest_id ?? null;
        let quest: any = null;
        if (questId) {
          const { data } = await supabase.from("quests").select("id, name, progress, total, xp_reward, completed")
            .eq("id", questId).eq("user_id", userId).maybeSingle();
          quest = data;
        } else if (p.quest_name) {
          const { data } = await supabase.from("quests").select("id, name, progress, total, xp_reward, completed")
            .eq("user_id", userId).ilike("name", `%${p.quest_name}%`).limit(1);
          quest = data?.[0];
          questId = quest?.id ?? null;
        } else {
          return fail(type, "Missing required param: quest_id or quest_name");
        }
        if (!quest) return fail(type, "Quest not found");
        const newProgress = p.set_progress !== undefined
          ? Number(p.set_progress)
          : Math.min(quest.total, (quest.progress || 0) + Number(p.amount ?? 1));
        const shouldComplete = (p.complete_if_ready ?? true) && newProgress >= quest.total && !quest.completed;
        const updates: any = { progress: newProgress };
        if (shouldComplete) updates.completed = true;
        const { error } = await supabase.from("quests").update(updates).eq("id", questId).eq("user_id", userId);
        if (error) return fail(type, "Failed to progress quest", error.message);
        const tables = ["quests"];
        let xpAwarded = 0; let levelBefore: number | undefined; let levelAfter: number | undefined;
        if (shouldComplete) {
          xpAwarded = quest.xp_reward || 0;
          const xpRes = await applyXpToProfile(userId, xpAwarded);
          if (xpRes.ok) { levelBefore = xpRes.levelBefore; levelAfter = xpRes.levelAfter; tables.push("profiles"); }
          await logActivity(userId, "quest_completed", `Quest completed: ${quest.name}`, xpAwarded);
          tables.push("activity_log");
        }
        return ok(type, shouldComplete
          ? `Progressed and completed "${quest.name}" — +${xpAwarded} XP.`
          : `Progress: ${newProgress}/${quest.total} on "${quest.name}".`, {
          affectedTables: tables, affectedIds: { quest_id: questId },
          xpAwarded: shouldComplete ? xpAwarded : undefined, levelBefore, levelAfter,
        });
      }
      case "update_quest": {
        if (!p.quest_id) return fail(type, "Missing required param: quest_id");
        const updates: any = {};
        for (const key of ["name", "description", "type", "total", "xp_reward", "progress", "completed", "linked_skill_id", "loot_description"]) {
          if (p[key] !== undefined) updates[key] = p[key];
        }
        // Finishing goes through the reward path, never a plain field edit.
        if (updates.completed === true) {
          delete updates.completed;
          const done = await executeAction(userId, { type: "complete_quest", params: { quest_id: p.quest_id } });
          if (!done.success || !Object.keys(updates).length) return done;
        }
        if (!Object.keys(updates).length) return fail(type, "No updatable fields provided");
        // Description invalidates the embedding; other fields don't touch
        // what got embedded.
        if (updates.description !== undefined) updates.embedding = null;
        const { error } = await supabase.from("quests").update(updates).eq("id", p.quest_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to update quest", error.message);
        if (updates.description !== undefined) triggerEmbed(userId, "quests");
        return ok(type, `Updated quest.`, {
          affectedTables: ["quests"], affectedIds: { quest_id: p.quest_id },
        });
      }
      case "delete_quest": {
        if (!p.quest_id) return fail(type, "Missing required param: quest_id");
        const { error } = await supabase.from("quests").delete().eq("id", p.quest_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to delete quest", error.message);
        await logActivity(userId, "quest_deleted", `Quest deleted`, 0);
        return ok(type, `Deleted quest.`, {
          affectedTables: ["quests", "activity_log"], affectedIds: { quest_id: p.quest_id },
        });
      }
      case "create_or_update_quest": {
        if (!p.name) return fail(type, "Missing required param: name");
        const { data: existing } = await supabase.from("quests")
          .select("id").eq("user_id", userId).ilike("name", p.name).limit(1);
        const payload: any = {
          user_id: userId,
          name: p.name,
          description: p.description ?? null,
          type: p.type || "Daily",
          total: p.total ?? 1,
          xp_reward: p.xp_reward ?? 50,
          linked_skill_id: p.linked_skill_id ?? null,
        };
        if (p.progress !== undefined) payload.progress = p.progress;
        if (existing && existing[0]) {
          const { error } = await supabase.from("quests").update({ ...payload, embedding: null }).eq("id", (existing[0] as any).id);
          if (error) return fail(type, "Failed to update quest", error.message);
          triggerEmbed(userId, "quests");
          return ok(type, `Updated quest "${p.name}".`, {
            affectedTables: ["quests"], affectedIds: { quest_id: (existing[0] as any).id },
          });
        }
        const { data, error } = await supabase.from("quests").insert(payload).select("id").maybeSingle();
        if (error) return fail(type, "Failed to create quest", error.message);
        triggerEmbed(userId, "quests");
        return ok(type, `Created quest "${p.name}".`, {
          affectedTables: ["quests"], affectedIds: { quest_id: data?.id ?? null },
        });
      }

      // ───────── XP ─────────
      case "award_xp":
      case "apply_xp": {
        const amount = Number(p.amount ?? 0);
        if (!amount || Number.isNaN(amount)) return fail(type, "Missing or invalid param: amount");
        const xpRes = await applyXpToProfile(userId, amount);
        if (xpRes.ok !== true) return fail(type, "Failed to award XP", (xpRes as { ok: false; error: string }).error);
        const reason = p.reason || "Manual award";
        await logActivity(userId, "xp_gained", `+${amount} XP — ${reason}`, amount);
        const message = xpRes.levelAfter > xpRes.levelBefore
          ? `Applied ${amount} XP. Level ${xpRes.levelBefore}→${xpRes.levelAfter}.`
          : `Applied ${amount} XP.`;
        return ok(type, message, {
          affectedTables: ["profiles", "activity_log"],
          xpAwarded: amount,
          levelBefore: xpRes.levelBefore,
          levelAfter: xpRes.levelAfter,
          affectedIds: {
            linked_skill_id: p.linked_skill_id ?? null,
            linked_quest_id: p.linked_quest_id ?? null,
          },
        });
      }

      // ───────── SKILLS ─────────
      case "create_skill": {
        if (!p.name) return fail(type, "Missing required param: name");
        const { data, error } = await supabase.from("skills" as any).insert({
          user_id: userId,
          name: p.name,
          description: p.description || "",
          category: p.category || "General",
          max_level: p.max_level || 10,
          level: p.level ?? 1,
        }).select("id").maybeSingle();
        if (error) return fail(type, "Failed to create skill", error.message);
        await logActivity(userId, "skill_created", `Skill created: ${p.name}`, 0);
        return ok(type, `Created skill "${p.name}".`, {
          affectedTables: ["skills", "activity_log"],
          affectedIds: { skill_id: (data as any)?.id ?? null },
        });
      }
      case "level_up_skill": {
        if (!p.skill_id) return fail(type, "Missing required param: skill_id");
        const { data: skill, error } = await supabase.from("skills" as any)
          .select("level, max_level, name").eq("id", p.skill_id).maybeSingle();
        if (error) return fail(type, "Skill lookup failed", error.message);
        if (!skill) return fail(type, "Skill not found");
        const s = skill as any;
        if (s.level >= s.max_level) return fail(type, `${s.name} already at max level (${s.max_level}).`);
        const { error: upErr } = await supabase.from("skills" as any).update({ level: s.level + 1 }).eq("id", p.skill_id);
        if (upErr) return fail(type, "Failed to level up skill", upErr.message);
        await logActivity(userId, "skill_levelup", `${s.name} leveled up to ${s.level + 1}`, 0);
        return ok(type, `${s.name} leveled up to ${s.level + 1}.`, {
          affectedTables: ["skills", "activity_log"], affectedIds: { skill_id: p.skill_id },
        });
      }
      case "progress_skill": {
        let skill: any = null; let skillId: string | null = p.skill_id ?? null;
        if (skillId) {
          const { data } = await supabase.from("skills" as any).select("id, name, level, max_level, xp")
            .eq("id", skillId).eq("user_id", userId).maybeSingle();
          skill = data;
        } else if (p.skill_name) {
          const { data } = await supabase.from("skills" as any).select("id, name, level, max_level, xp")
            .eq("user_id", userId).ilike("name", `%${p.skill_name}%`).limit(1);
          skill = (data as any)?.[0];
          skillId = skill?.id ?? null;
        } else {
          return fail(type, "Missing required param: skill_id or skill_name");
        }
        if (!skill) return fail(type, `Skill not found.`);
        const levelInc = Number(p.levels ?? 0);
        const xpInc = Number(p.xp_amount ?? 0);
        const newLevel = Math.min(skill.max_level, skill.level + (levelInc || 0));
        const newXp = (skill.xp || 0) + (xpInc || 0);
        const { error } = await supabase.from("skills" as any)
          .update({ level: newLevel, xp: newXp }).eq("id", skillId).eq("user_id", userId);
        if (error) return fail(type, "Failed to progress skill", error.message);
        const tables = ["skills"];
        let xpAwarded: number | undefined;
        let levelBefore: number | undefined; let levelAfter: number | undefined;
        if (xpInc > 0) {
          const r = await applyXpToProfile(userId, xpInc);
          if (r.ok) { tables.push("profiles"); levelBefore = r.levelBefore; levelAfter = r.levelAfter; xpAwarded = xpInc; }
        }
        await logActivity(userId, "skill_progress", `${skill.name}: ${p.reason || "progressed"}`, xpInc || 0);
        tables.push("activity_log");
        return ok(type, `${skill.name}: L${skill.level}→L${newLevel}${xpInc ? ` (+${xpInc} XP)` : ""}.`, {
          affectedTables: tables, affectedIds: { skill_id: skillId },
          xpAwarded, levelBefore, levelAfter,
        });
      }
      case "create_subskill": {
        if (!p.skill_id) return fail(type, "Missing required param: skill_id");
        if (!p.name) return fail(type, "Missing required param: name");
        const { data, error } = await supabase.from("subskills" as any).insert({
          user_id: userId,
          skill_id: p.skill_id,
          name: p.name,
          description: p.description || "",
        }).select("id").maybeSingle();
        if (error) return fail(type, "Failed to create subskill", error.message);
        return ok(type, `Created subskill "${p.name}".`, {
          affectedTables: ["subskills"], affectedIds: { subskill_id: (data as any)?.id ?? null },
        });
      }
      // update_subskill/delete_subskill are in MavisChat.tsx's
      // CLIENT_FALLBACK_ACTION_TYPES with no matching case here — this
      // fallback path runs whenever the server-side navi-actions call fails,
      // so the missing case silently no-op'd after chat had already told
      // the user the update succeeded. Mirrors navi-actions/index.ts's
      // update_subskill exactly.
      case "update_subskill": {
        if (!p.subskill_id) return fail(type, "Missing required param: subskill_id");
        const updates: any = {};
        for (const key of ["name", "description", "level", "skill_id"]) {
          if (p[key] !== undefined) updates[key] = p[key];
        }
        if (!Object.keys(updates).length) return fail(type, "No updatable fields provided");
        const { error } = await supabase.from("subskills" as any).update(updates).eq("id", p.subskill_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to update subskill", error.message);
        return ok(type, `Updated subskill.`, {
          affectedTables: ["subskills"], affectedIds: { subskill_id: p.subskill_id },
        });
      }
      case "delete_subskill": {
        if (!p.subskill_id) return fail(type, "Missing required param: subskill_id");
        const { error } = await supabase.from("subskills" as any).delete().eq("id", p.subskill_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to delete subskill", error.message);
        return ok(type, `Deleted subskill.`, {
          affectedTables: ["subskills"], affectedIds: { subskill_id: p.subskill_id },
        });
      }
      case "update_skill": {
        if (!p.skill_id) return fail(type, "Missing required param: skill_id");
        const updates: any = {};
        for (const key of ["name", "description", "category", "level", "max_level", "xp"]) {
          if (p[key] !== undefined) updates[key] = p[key];
        }
        if (!Object.keys(updates).length) return fail(type, "No updatable fields provided");
        const { error } = await supabase.from("skills" as any).update(updates).eq("id", p.skill_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to update skill", error.message);
        return ok(type, `Updated skill.`, {
          affectedTables: ["skills"], affectedIds: { skill_id: p.skill_id },
        });
      }
      case "create_or_update_skill": {
        if (!p.name) return fail(type, "Missing required param: name");
        const { data: existing } = await supabase.from("skills" as any)
          .select("id").eq("user_id", userId).ilike("name", p.name).limit(1);
        const payload: any = {
          user_id: userId,
          name: p.name,
          description: p.description ?? "",
          category: p.category || "General",
          max_level: p.max_level || 10,
        };
        if (p.level !== undefined) payload.level = p.level;
        if (existing && (existing as any)[0]) {
          const id = (existing as any)[0].id;
          const { error } = await supabase.from("skills" as any).update(payload).eq("id", id);
          if (error) return fail(type, "Failed to update skill", error.message);
          return ok(type, `Updated skill "${p.name}".`, {
            affectedTables: ["skills"], affectedIds: { skill_id: id },
          });
        }
        const { data, error } = await supabase.from("skills" as any).insert(payload).select("id").maybeSingle();
        if (error) return fail(type, "Failed to create skill", error.message);
        return ok(type, `Created skill "${p.name}".`, {
          affectedTables: ["skills"], affectedIds: { skill_id: (data as any)?.id ?? null },
        });
      }
      case "delete_skill": {
        if (!p.skill_id) return fail(type, "Missing required param: skill_id");
        const { error } = await supabase.from("skills" as any).delete().eq("id", p.skill_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to delete skill", error.message);
        await logActivity(userId, "skill_deleted", `Skill deleted`, 0);
        return ok(type, `Deleted skill.`, {
          affectedTables: ["skills", "activity_log"], affectedIds: { skill_id: p.skill_id },
        });
      }

      // ───────── PROFILE ─────────
      case "update_profile": {
        // update_profile isn't in CLIENT_FALLBACK_ACTION_TYPES today, so
        // this path is currently unreachable from chat — but it's a
        // client-writable code path with no server-side validation, so it
        // must never be able to touch anything with real economic value in
        // case that ever changes. xp_total/codex_points/cali_coins/
        // operator_level/operator_xp (currency/XP) and current_streak/
        // longest_streak (not in Claude's update_profile tool schema in
        // navi-chat/index.ts — no legitimate reason for this action to set
        // them) are deliberately excluded. Kept in sync with
        // navi-actions/index.ts's profileAllowedKeys.
        const allowed = ["display_name", "character_class", "mbti_type", "navi_name", "navi_personality", "equipped_skin", "subclass", "onboarding_done", "notification_settings", "user_navi_description"];
        const updates: any = {};
        for (const key of allowed) if (p[key] !== undefined) updates[key] = p[key];
        if (!Object.keys(updates).length) return fail(type, "No updatable profile fields provided");
        const { error } = await supabase.from("profiles").update(updates).eq("id", userId);
        if (error) return fail(type, "Failed to update profile", error.message);
        await logActivity(userId, "profile_updated", `Profile updated: ${Object.keys(updates).join(", ")}`, 0);
        return ok(type, `Profile updated: ${Object.keys(updates).join(", ")}.`, {
          affectedTables: ["profiles", "activity_log"],
        });
      }

      // ───────── REMINDERS ─────────
      case "create_reminder": {
        if (!p.text || !p.when) return fail(type, "A reminder needs text and a time");
        const repeat = ["daily", "weekdays", "weekly"].includes(p.repeat) ? p.repeat : null;
        const { error } = repeat
          ? await supabase.rpc("add_repeating_reminder" as any, { p_text: p.text, p_when: p.when, p_repeat: repeat })
          : await supabase.rpc("add_reminder" as any, { p_text: p.text, p_when: p.when });
        if (error) return fail(type, "Failed to set reminder", error.message);
        return ok(type, `Reminder set: ${p.text}${repeat ? ` (${repeat})` : ""}`, { affectedTables: ["reminders"] });
      }

      case "add_habit": case "check_habit": case "log_health": case "set_health_goal":
      case "log_spend": case "set_budget": case "add_savings_goal": case "add_to_savings": {
        const calls: Record<string, [Record<string, unknown>, string]> = {
          add_habit: [{ p_name: p.name, ...(Array.isArray(p.days) && p.days.length ? { p_days: p.days } : {}) }, `Now tracking ${p.name}.`],
          check_habit: [{ p_name: p.name, p_done: p.done !== false }, p.done === false ? `${p.name} unchecked.` : `${p.name} done for today.`],
          log_health: [{ p_kind: p.kind, p_value: Number(p.value) }, `Logged ${p.kind}: ${p.value}.`],
          set_health_goal: [{ p_kind: p.kind, p_target: Number(p.target) }, `${p.kind} goal set to ${p.target}.`],
          log_spend: [{ p_amount: Number(p.amount), p_category: p.category, p_note: p.note ?? null }, `Logged ${p.amount} on ${p.category}.`],
          set_budget: [{ p_category: p.category, p_monthly: Number(p.amount) }, `${p.category} budget set to ${p.amount} a month.`],
          add_savings_goal: [{ p_name: p.name, p_target: Number(p.target) }, `Savings goal "${p.name}" started.`],
          add_to_savings: [{ p_name: p.name, p_amount: Number(p.amount) }, `Updated "${p.name}".`],
        };
        const [args, done] = calls[type];
        const { error } = await supabase.rpc(type as any, args as any);
        if (error) return fail(type, error.message);
        window.dispatchEvent(new Event("navi-life"));
        return ok(type, done);
      }

      case "add_trigger": {
        const { data, error } = await supabase.rpc("add_trigger" as any, {
          p_kind: p.kind, p_threshold: p.threshold ?? null, p_category: p.category ?? null, p_hour: p.hour ?? null,
        });
        if (error) return fail(type, error.message);
        return ok(type, `I'll warn you ${data}.`);
      }

      case "set_standing_order": {
        const { error } = await supabase.rpc("create_order" as any, {
          p_ask: p.ask, p_cadence: p.cadence, p_hour: Number(p.hour), p_weekday: Number(p.weekday ?? 1), p_web: !!p.web,
        });
        if (error) return fail(type, error.message);
        return ok(type, "Standing order set. It's on the Abilities page.");
      }

      case "cancel_reminder": {
        if (!p.reminder_id) return fail(type, "Which reminder?");
        const { data, error } = await (supabase as any).from("reminders").delete()
          .eq("id", p.reminder_id).eq("user_id", userId).select("text");
        if (error || !data?.length) return fail(type, "Couldn't cancel that reminder", error?.message);
        return ok(type, `Reminder cancelled: ${data[0].text}`, { affectedTables: ["reminders"] });
      }

      // ───────── JOURNAL ─────────
      case "create_journal": {
        if (!p.title) return fail(type, "Missing required param: title");
        const xpEarned = Math.min(25, Math.max(0, Math.round(Number(p.xp_earned ?? 10)) || 10));
        const { data, error } = await supabase.from("journal_entries").insert({
          user_id: userId,
          title: p.title,
          content: p.content || "",
          tags: p.tags || [],
          xp_earned: xpEarned,
          category: p.category || "personal",
          importance: p.importance || "medium",
        }).select("id").maybeSingle();
        if (error) return fail(type, "Failed to create journal entry", error.message);
        const xpRes = await applyXpToProfile(userId, xpEarned);
        const xpResOk = xpRes.ok;
        await logActivity(userId, "journal_created", `Journal entry: ${p.title}`, xpEarned);
        triggerEmbed(userId, "journal");
        return ok(type, `Saved entry "${p.title}" (+${xpEarned} XP).`, {
          affectedTables: ["journal_entries", "profiles", "activity_log"],
          affectedIds: { entry_id: data?.id ?? null },
          xpAwarded: xpEarned,
          levelBefore: xpResOk ? xpRes.levelBefore : undefined,
          levelAfter: xpResOk ? xpRes.levelAfter : undefined,
        });
      }
      case "update_journal": {
        if (!p.entry_id) return fail(type, "Missing required param: entry_id");
        const updates: any = {};
        for (const key of ["title", "content", "tags", "category", "importance"]) {
          if (p[key] !== undefined) updates[key] = p[key];
        }
        if (!Object.keys(updates).length) return fail(type, "No updatable fields provided");
        // Content invalidates the embedding; title/tags/category/importance
        // don't touch what got embedded.
        if (updates.content !== undefined) updates.embedding = null;
        const { error } = await supabase.from("journal_entries").update(updates).eq("id", p.entry_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to update journal", error.message);
        if (updates.content !== undefined) triggerEmbed(userId, "journal");
        return ok(type, `Updated journal entry.`, {
          affectedTables: ["journal_entries"], affectedIds: { entry_id: p.entry_id },
        });
      }
      case "delete_journal": {
        if (!p.entry_id) return fail(type, "Missing required param: entry_id");
        const { error } = await supabase.from("journal_entries").delete().eq("id", p.entry_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to delete journal", error.message);
        await logActivity(userId, "journal_deleted", `Journal entry deleted`, 0);
        return ok(type, `Deleted journal entry.`, {
          affectedTables: ["journal_entries", "activity_log"], affectedIds: { entry_id: p.entry_id },
        });
      }

      // ───────── EQUIPMENT ─────────
      case "create_equipment": {
        if (!p.name) return fail(type, "Missing required param: name");
        const { data, error } = await supabase.from("equipment" as any).insert({
          user_id: userId,
          name: p.name,
          description: p.description || "",
          slot: p.slot || "accessory",
          rarity: p.rarity || "common",
          stat_bonuses: p.stat_bonuses || {},
          obtained_from: p.obtained_from || "manual",
        }).select("id").maybeSingle();
        if (error) return fail(type, "Failed to create equipment", error.message);
        await logActivity(userId, "equipment_created", `Equipment created: ${p.name}`, 0);
        return ok(type, `Created equipment "${p.name}".`, {
          affectedTables: ["equipment", "activity_log"],
          affectedIds: { item_id: (data as any)?.id ?? null },
        });
      }
      // In CLIENT_FALLBACK_ACTION_TYPES with no matching case, same class of
      // bug as update_subskill/delete_subskill above. Mirrors
      // navi-actions/index.ts's update_equipment exactly.
      case "update_equipment": {
        if (!p.item_id) return fail(type, "Missing required param: item_id");
        const updates: any = {};
        for (const key of ["name", "description", "slot", "rarity", "stat_bonuses", "obtained_from", "buff_id", "is_equipped"]) {
          if (p[key] !== undefined) updates[key] = p[key];
        }
        if (!Object.keys(updates).length) return fail(type, "No updatable fields provided");
        const { error } = await supabase.from("equipment" as any).update(updates).eq("id", p.item_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to update equipment", error.message);
        return ok(type, `Updated equipment.`, {
          affectedTables: ["equipment"], affectedIds: { item_id: p.item_id },
        });
      }
      case "equip_item": {
        let itemId = p.item_id ?? null;
        let item: any = null;
        if (itemId) {
          const { data } = await supabase.from("equipment" as any)
            .select("id, slot, name").eq("id", itemId).eq("user_id", userId).maybeSingle();
          item = data;
        } else if (p.name) {
          const { data } = await supabase.from("equipment" as any)
            .select("id, slot, name").eq("user_id", userId).ilike("name", p.name).limit(1);
          item = (data as any)?.[0];
          itemId = item?.id ?? null;
        } else {
          return fail(type, "Missing required param: item_id or name");
        }
        if (!item) return fail(type, "Item not found");
        const { error: e1 } = await supabase.from("equipment" as any)
          .update({ is_equipped: false }).eq("user_id", userId).eq("slot", item.slot).eq("is_equipped", true);
        if (e1) return fail(type, "Failed to swap equipment", e1.message);
        const { error: e2 } = await supabase.from("equipment" as any)
          .update({ is_equipped: true }).eq("id", itemId);
        if (e2) return fail(type, "Failed to equip item", e2.message);
        await logActivity(userId, "item_equipped", `Equipped: ${item.name}`, 0);
        return ok(type, `Equipped "${item.name}".`, {
          affectedTables: ["equipment", "activity_log"], affectedIds: { item_id: itemId },
        });
      }
      case "unequip_item": {
        if (p.item_id) {
          const { error } = await supabase.from("equipment" as any)
            .update({ is_equipped: false }).eq("id", p.item_id).eq("user_id", userId);
          if (error) return fail(type, "Failed to unequip", error.message);
          return ok(type, "Unequipped item.", { affectedTables: ["equipment"], affectedIds: { item_id: p.item_id } });
        }
        if (p.name) {
          const { error } = await supabase.from("equipment" as any)
            .update({ is_equipped: false }).eq("user_id", userId).ilike("name", p.name);
          if (error) return fail(type, "Failed to unequip", error.message);
          return ok(type, `Unequipped "${p.name}".`, { affectedTables: ["equipment"] });
        }
        return fail(type, "Missing required param: item_id or name");
      }
      case "delete_equipment": {
        if (!p.item_id) return fail(type, "Missing required param: item_id");
        const { error } = await supabase.from("equipment" as any).delete().eq("id", p.item_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to delete equipment", error.message);
        await logActivity(userId, "equipment_deleted", `Equipment deleted`, 0);
        return ok(type, `Deleted equipment.`, {
          affectedTables: ["equipment", "activity_log"], affectedIds: { item_id: p.item_id },
        });
      }

      // ───────── BUFFS ─────────
      case "create_buff": {
        if (!p.name) return fail(type, "Missing required param: name");
        const expiresAt = p.duration_hours ? new Date(Date.now() + p.duration_hours * 3600000).toISOString() : null;
        const { data, error } = await supabase.from("buffs" as any).insert({
          user_id: userId,
          name: p.name,
          description: p.description || "",
          effect_type: p.effect_type || "buff",
          stat_affected: p.stat_affected || "",
          modifier_value: p.modifier_value || 0,
          duration_hours: p.duration_hours || null,
          source: p.source || "navi",
          expires_at: expiresAt,
        }).select("id").maybeSingle();
        if (error) return fail(type, "Failed to apply effect", error.message);
        await logActivity(userId, p.effect_type === "debuff" ? "debuff_applied" : "buff_applied",
          `${p.effect_type === "debuff" ? "Debuff" : "Buff"}: ${p.name}`, 0);
        return ok(type, `${p.effect_type === "debuff" ? "Debuff" : "Buff"} "${p.name}" applied.`, {
          affectedTables: ["buffs", "activity_log"], affectedIds: { buff_id: (data as any)?.id ?? null },
        });
      }
      // In CLIENT_FALLBACK_ACTION_TYPES with no matching case, same class of
      // bug as update_subskill/update_equipment above. Mirrors
      // navi-actions/index.ts's update_buff exactly.
      case "update_buff": {
        if (!p.buff_id) return fail(type, "Missing required param: buff_id");
        const updates: any = {};
        for (const key of ["name", "description", "effect_type", "stat_affected", "modifier_value", "duration_hours", "source", "expires_at"]) {
          if (p[key] !== undefined) updates[key] = p[key];
        }
        if (!Object.keys(updates).length) return fail(type, "No updatable fields provided");
        const { error } = await supabase.from("buffs" as any).update(updates).eq("id", p.buff_id).eq("user_id", userId);
        if (error) return fail(type, "Failed to update buff", error.message);
        return ok(type, `Updated buff.`, {
          affectedTables: ["buffs"], affectedIds: { buff_id: p.buff_id },
        });
      }
      case "remove_buff": {
        if (p.buff_id) {
          const { error } = await supabase.from("buffs" as any).delete().eq("id", p.buff_id).eq("user_id", userId);
          if (error) return fail(type, "Failed to remove buff", error.message);
          return ok(type, "Removed buff.", { affectedTables: ["buffs"], affectedIds: { buff_id: p.buff_id } });
        }
        if (p.name) {
          const { error } = await supabase.from("buffs" as any).delete().eq("user_id", userId).ilike("name", p.name);
          if (error) return fail(type, "Failed to remove buff", error.message);
          return ok(type, `Removed buff "${p.name}".`, { affectedTables: ["buffs"] });
        }
        return fail(type, "Missing required param: buff_id or name");
      }

      // ───────── NAVIGATION / REFRESH ─────────
      case "set_active_tab": {
        let route = p.route ?? null;
        if (!route && p.tab) {
          const key = String(p.tab).toLowerCase().trim();
          route = TAB_TO_ROUTE[key] ?? null;
        }
        if (!route) return fail(type, "Missing or unknown param: tab/route");
        if (!SUPPORTED_ROUTES.has(route)) return fail(type, `Route "${route}" is not a supported tab.`);
        return ok(type, `Switching to ${route}.`, { navigateTo: route });
      }
      case "refresh_app_data": {
        const sections: string[] = Array.isArray(p.sections) && p.sections.length > 0
          ? p.sections.filter((s: string) => VALID_REFRESH_SECTIONS.has(s))
          : ["all"];
        return ok(type, `Refreshing: ${sections.join(", ")}.`, { refreshSections: sections });
      }
      case "update_dashboard_section": {
        const section = p.section;
        if (!section) return fail(type, "Missing required param: section");
        const dbField = DASHBOARD_DB_FIELDS[section];
        if (!dbField) return fail(type, `Section "${section}" is display-only and cannot be mutated directly.`);
        if (p.value === undefined) return fail(type, "Missing required param: value");
        const { error } = await supabase.from("profiles").update({ [dbField]: p.value } as any).eq("id", userId);
        if (error) return fail(type, "Failed to update dashboard section", error.message);
        return ok(type, `Updated ${section}.`, { affectedTables: ["profiles"] });
      }

      // Only the server may write achievements.
      case "create_achievement":
      case "update_achievement": {
        const { data, error } = await supabase.functions.invoke("navi-actions", { body: { actions: [action] } });
        const done = (data as any)?.results?.[0];
        if (error || !done?.success) return fail(type, "Failed to save the achievement", error?.message ?? done?.error);
        return ok(type, type === "create_achievement" ? `Added the achievement "${p.name}".` : "Updated the achievement.", {
          affectedTables: ["achievements"],
        });
      }

      default:
        return fail(type, `Unknown Navi action: ${type}`);
    }
  } catch (err: any) {
    return fail(type, "Action threw exception", err?.message ?? String(err));
  }
}
