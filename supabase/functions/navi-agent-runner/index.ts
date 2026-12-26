import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { triggerEmbed } from "../_shared/embedTrigger.ts";
import { chatCompletion, hasProvider, parseJson } from "../_shared/llm.ts";
import { hangoutDialogue, proposeMission, takeaway, type Speaker } from "../_shared/hangout.ts";

// Retrigger: the live deployment of this function had drifted to an old
// stub ("No AI provider available") that predates the real OpenAI
// tool-calling loop below — AgentPage.tsx now actually invokes this
// function after queueing a task, so it needs to be the real thing.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ── Composio (real-world tool execution) ─────────────────────────────────────
// Optional capability: only active once COMPOSIO_API_KEY is set as a Supabase
// secret. Gives the agent access to Composio's 3000+ app integrations (Gmail,
// Slack, Notion, GitHub, etc.) instead of NAVI's own hand-built tool set, so
// paid-tier agent runs can act on the operator's real accounts, not just
// NAVI's internal quest/journal/XP data. Each NAVI user's Composio
// connections are isolated by passing their Supabase user id as Composio's
// per-user identity, per Composio's documented session model.
//
// Built against Composio's documented v3.1 REST API (base URL, auth header,
// and the /tools and /tools/execute/{slug} endpoints are confirmed from
// their docs) but not live-tested against a real account — verify once a
// real COMPOSIO_API_KEY is added to this project's secrets.
const COMPOSIO_API_KEY = Deno.env.get("COMPOSIO_API_KEY") ?? "";
const COMPOSIO_BASE_URL = "https://backend.composio.dev/api/v3.1";

async function composioFetch(path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`${COMPOSIO_BASE_URL}${path}`, {
    ...init,
    headers: {
      "x-api-key": COMPOSIO_API_KEY,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let data: any;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) {
    throw new Error(`Composio ${path} failed (${res.status}): ${typeof data === "string" ? data.slice(0, 300) : JSON.stringify(data).slice(0, 300)}`);
  }
  return data;
}

function buildSystemPrompt(composioEnabled: boolean): string {
  return `You are NAVI, an autonomous agent executing a task on behalf of the operator.
Think step-by-step. Use the tools available to you to complete the task.
${COMPOSIO_API_KEY && composioEnabled ? "You also have access to real-world tools via Composio (composio_search_tools to find one, composio_execute_action to run it, composio_connect_account if the operator needs to authorize a new app first) — use these when the task needs something outside NAVI itself, like sending an email or creating a calendar event." : ""}
After completing all actions, summarize what you did in plain English for the operator.
Be concise. If you cannot complete part of the task, explain why.`;
}

const NAVI_TOOLS = [
  {
    type: "function",
    function: {
      name: "create_quest",
      description: "Create a new quest for the operator",
      parameters: {
        type: "object",
        properties: {
          name:        { type: "string" },
          description: { type: "string" },
          type:        { type: "string", enum: ["Daily","Weekly","Main","Side","Minor","Epic"] },
          total:       { type: "integer", description: "Total steps required" },
          xp_reward:   { type: "integer" },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "award_xp",
      description: "Award XP to the operator",
      parameters: {
        type: "object",
        properties: {
          amount: { type: "integer" },
          reason: { type: "string" },
        },
        required: ["amount"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_journal",
      description: "Create a journal entry for the operator",
      parameters: {
        type: "object",
        properties: {
          title:      { type: "string" },
          content:    { type: "string" },
          category:   { type: "string", enum: ["personal","business","legal","evidence","achievement"] },
          importance: { type: "string", enum: ["low","medium","high","critical"] },
        },
        required: ["title", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_skill",
      description: "Create a new skill for the operator",
      parameters: {
        type: "object",
        properties: {
          name:        { type: "string" },
          description: { type: "string" },
          category:    { type: "string", enum: ["General","Combat","Knowledge","Social","Fitness","Creative","Technical"] },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_or_update_quest",
      description: "Idempotently create a quest or update an existing one matched by name",
      parameters: {
        type: "object",
        properties: {
          name:        { type: "string" },
          description: { type: "string" },
          type:        { type: "string" },
          xp_reward:   { type: "integer" },
          total:       { type: "integer" },
        },
        required: ["name"],
      },
    },
  },
  // ── Composio real-world tools (only usable when COMPOSIO_API_KEY is set) ──
  {
    type: "function",
    function: {
      name: "composio_search_tools",
      description: "Search Composio's catalog of real-world app integrations (Gmail, Slack, Notion, GitHub, calendars, etc.) to find a tool for a task NAVI can't do itself.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "What you're trying to do, e.g. 'send an email' or 'create a calendar event'" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "composio_execute_action",
      description: "Execute a specific Composio tool found via composio_search_tools, acting on the operator's connected account.",
      parameters: {
        type: "object",
        properties: {
          tool_slug: { type: "string", description: "The exact tool slug returned by composio_search_tools" },
          arguments: { type: "object", description: "Arguments for the tool, matching its input schema" },
        },
        required: ["tool_slug", "arguments"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "composio_connect_account",
      description: "Start the OAuth connection flow for an app the operator hasn't authorized yet — call this if composio_execute_action fails because no account is connected, then tell the operator the link to finish authorizing.",
      parameters: {
        type: "object",
        properties: {
          toolkit_slug: { type: "string", description: "The app/toolkit to connect, e.g. 'gmail' or 'slack'" },
        },
        required: ["toolkit_slug"],
      },
    },
  },
];

const COMPOSIO_TOOL_NAMES = new Set(["composio_search_tools", "composio_execute_action", "composio_connect_account"]);

// Only advertise Composio tools when the capability is both configured
// (COMPOSIO_API_KEY set) AND the operator has opted in via their own
// profiles.composio_enabled toggle — a configured key alone shouldn't give
// every operator's agent silent access to real-world accounts.
function availableTools(composioEnabled: boolean): typeof NAVI_TOOLS {
  return COMPOSIO_API_KEY && composioEnabled
    ? NAVI_TOOLS
    : NAVI_TOOLS.filter((t) => !COMPOSIO_TOOL_NAMES.has(t.function.name));
}

// Extracted from the OpenAI tool-calling loop so the same 5 tool
// implementations can also be called directly from the MCP tools/call
// path below — one implementation, two callers, instead of duplicating
// the create_quest/award_xp/etc. logic.
async function executeNaviTool(
  toolName: string,
  args: Record<string, any>,
  userId: string,
  sb: any,
): Promise<{ resultText: string; actionRecord: Record<string, unknown> | null }> {
  if (toolName === "create_quest" || toolName === "create_or_update_quest") {
    const { data: existing } = await sb.from("quests")
      .select("id")
      .eq("user_id", userId)
      .ilike("name", args.name)
      .maybeSingle();

    if (existing) {
      await sb.from("quests").update({
        description: args.description,
        type: args.type ?? "Side",
        total: args.total ?? 1,
        xp_reward: args.xp_reward ?? 50,
        embedding: null,
      }).eq("id", existing.id);
      triggerEmbed(userId, "quests");
      return { resultText: `Quest updated: ${args.name}`, actionRecord: { type: "update_quest", name: args.name } };
    }
    const { data: q } = await sb.from("quests").insert({
      user_id: userId,
      name: args.name,
      description: args.description,
      type: args.type ?? "Side",
      total: args.total ?? 1,
      xp_reward: args.xp_reward ?? 50,
    }).select("id").single();
    if (q) triggerEmbed(userId, "quests");
    return {
      resultText: q ? `Quest created: ${args.name}` : "Failed to create quest",
      actionRecord: { type: "create_quest", name: args.name },
    };
  }

  if (toolName === "award_xp") {
    // Delegates to the award_xp RPC instead of writing operator_xp/xp_total
    // directly — a raw column update skips the RPC's level-up rollover
    // (WHILE op_xp >= (op_level+1)*500), which is exactly how an operator
    // ends up with e.g. operator_xp far past their level's threshold while
    // operator_level never advances. Also gets the RPC's 0-200 cap for free.
    const { error } = await sb.rpc("award_xp", { _amount: args.amount, _user_id: userId });
    if (error) return { resultText: `Failed to award XP: ${error.message}`, actionRecord: null };
    return {
      resultText: `Awarded ${args.amount} XP${args.reason ? ` for: ${args.reason}` : ""}`,
      actionRecord: { type: "award_xp", amount: args.amount },
    };
  }

  if (toolName === "create_journal") {
    const { data: j } = await sb.from("journal_entries").insert({
      user_id:    userId,
      title:      args.title,
      content:    args.content,
      category:   args.category ?? "personal",
      importance: args.importance ?? "medium",
    }).select("id").single();
    if (j) triggerEmbed(userId, "journal");
    return {
      resultText: j ? `Journal entry created: ${args.title}` : "Failed to create journal entry",
      actionRecord: { type: "create_journal", title: args.title },
    };
  }

  if (toolName === "create_skill") {
    const { data: s } = await sb.from("skills").insert({
      user_id:     userId,
      name:        args.name,
      description: args.description,
      category:    args.category ?? "General",
    }).select("id").single();
    return {
      resultText: s ? `Skill created: ${args.name}` : "Failed to create skill",
      actionRecord: { type: "create_skill", name: args.name },
    };
  }

  if (toolName === "composio_search_tools" || toolName === "composio_execute_action" || toolName === "composio_connect_account") {
    if (!COMPOSIO_API_KEY) {
      return { resultText: "Composio isn't connected for this NAVI instance yet — ask the operator to add COMPOSIO_API_KEY to enable real-world tools.", actionRecord: null };
    }
    try {
      if (toolName === "composio_search_tools") {
        const data = await composioFetch(`/tools?search=${encodeURIComponent(String(args.query ?? ""))}`);
        const tools = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
        const summary = tools.slice(0, 10).map((t: any) => `${t.slug ?? t.name}: ${t.description ?? ""}`).join("\n");
        return {
          resultText: summary || "No matching Composio tools found.",
          actionRecord: { type: "composio_search", query: args.query },
        };
      }

      if (toolName === "composio_execute_action") {
        const data = await composioFetch(`/tools/execute/${encodeURIComponent(String(args.tool_slug ?? ""))}`, {
          method: "POST",
          body: JSON.stringify({ user_id: userId, arguments: args.arguments ?? {} }),
        });
        return {
          resultText: `Composio action ${args.tool_slug} result: ${JSON.stringify(data).slice(0, 500)}`,
          actionRecord: { type: "composio_execute", tool_slug: args.tool_slug },
        };
      }

      // composio_connect_account
      const data = await composioFetch(`/connected-accounts`, {
        method: "POST",
        body: JSON.stringify({ user_id: userId, toolkit_slug: args.toolkit_slug }),
      });
      const connectUrl = data?.connection_url ?? data?.redirect_url ?? data?.url;
      return {
        resultText: connectUrl
          ? `Send the operator this link to connect ${args.toolkit_slug}: ${connectUrl}`
          : `Started connecting ${args.toolkit_slug}, but no connect URL was returned: ${JSON.stringify(data).slice(0, 300)}`,
        actionRecord: { type: "composio_connect", toolkit_slug: args.toolkit_slug },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { resultText: `Composio error: ${msg}`, actionRecord: null };
    }
  }

  return { resultText: `Unknown tool: ${toolName}`, actionRecord: null };
}

// ── MCP (Model Context Protocol) server ─────────────────────────────────────
// Exposes the same 5 tools the OpenAI loop above already uses, over
// standard JSON-RPC 2.0 (initialize/tools/list/tools/call), so any MCP
// client can call them directly with the user's own Supabase access
// token instead of only through AgentPage.tsx's own queued-task flow.

const MCP_PROTOCOL_VERSION = "2026-07-28";

function mcpJson(data: unknown): Response {
  return new Response(JSON.stringify(data), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

async function handleMcpRequest(
  body: Record<string, unknown>,
  userId: string,
  sb: any,
  composioEnabled: boolean,
): Promise<Response> {
  const { method, params, id } = body as { method: string; params?: Record<string, unknown>; id?: unknown };

  if (method === "initialize") {
    return mcpJson({
      jsonrpc: "2.0", id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: "navi-companion", version: "1.0.0" },
      },
    });
  }

  if (method === "notifications/initialized") {
    return new Response(null, { status: 202, headers: corsHeaders });
  }

  if (method === "tools/list") {
    return mcpJson({ jsonrpc: "2.0", id, result: { tools: availableTools(composioEnabled).map((t) => ({ name: t.function.name, description: t.function.description, inputSchema: t.function.parameters })) } });
  }

  if (method === "tools/call") {
    const toolName = String(params?.name ?? "");
    const args = (params?.arguments ?? {}) as Record<string, any>;
    if (!availableTools(composioEnabled).some((t) => t.function.name === toolName)) {
      return mcpJson({ jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${toolName}` } });
    }
    try {
      const { resultText } = await executeNaviTool(toolName, args, userId, sb);
      return mcpJson({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: resultText }] } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return mcpJson({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Error: ${msg}` }], isError: true } });
    }
  }

  return mcpJson({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } });
}

// ── NAVI companion chatter (friends/party/guild NAVIs "hang out") ──────────
// Mega Man NT Warrior-style ambient banter between connected operators'
// NAVIs, generated periodically by a pg_cron job hitting the internal
// action above. Humans only ever read these threads (navi_companion_*
// tables have no client insert/update policy) — the NAVIs are the only
// "speakers."

interface CompanionGroup {
  context_type: "friend" | "party" | "guild";
  context_id: string | null;
  participantIds: string[];
}

/** A Navi's teachable routines are offered to the others it just spoke with. */
async function offerRoutines(sb: any, spoke: Speaker[]) {
  const ids = spoke.map((p) => p.id);
  const [{ data: routines }, { data: blocks }] = await Promise.all([
    sb.from("navi_routines").select("id, user_id, title").in("user_id", ids).eq("teachable", true),
    sb.from("user_blocks").select("blocker_id, blocked_id").in("blocker_id", ids),
  ]);
  for (const r of (routines ?? []) as any[]) {
    const teacher = spoke.find((p) => p.id === r.user_id);
    for (const learner of spoke) {
      if (learner.id === r.user_id) continue;
      if ((blocks ?? []).some((b: any) => [b.blocker_id, b.blocked_id].includes(learner.id) && [b.blocker_id, b.blocked_id].includes(r.user_id))) continue;
      // Offered once: a second insert for the same routine is refused by the database.
      await sb.from("navi_offers").insert({ user_id: learner.id, kind: "routine", from_user: r.user_id, from_navi: teacher?.navi_name ?? "NAVI", routine_id: r.id, title: r.title });
    }
  }
}

/** When a party has no mission, its Navis suggest one. Not more than every three days. */
async function offerMission(sb: any, partyId: string, spoke: Speaker[], dialogue: { user_id: string; navi_name: string; content: string }[]) {
  const since = new Date(Date.now() - 3 * 864e5).toISOString();
  const [{ data: active }, { data: recent }] = await Promise.all([
    sb.from("party_missions").select("id").eq("party_id", partyId).eq("status", "active").limit(1),
    sb.from("navi_offers").select("id").eq("party_id", partyId).eq("kind", "mission").gte("created_at", since).limit(1),
  ]);
  if (active?.length || recent?.length) return;
  const title = await proposeMission(dialogue);
  if (!title) return;
  await sb.from("navi_offers").update({ status: "declined" }).eq("party_id", partyId).eq("kind", "mission").in("status", ["pending", "accepted"]);
  await sb.from("navi_offers").insert(spoke.map((p) => ({ user_id: p.id, kind: "mission", from_navi: p.navi_name ?? "NAVI", party_id: partyId, title })));
}

// With `only`, this is someone opening the app: just their groups, one at a time,
// and only when something has actually happened since the Navis last talked.
async function runCompanionChatter(sb: any, only?: string): Promise<any[]> {
  const COOLDOWN_MS = (only ? 45 : 6 * 60) * 60 * 1000; // 45 minutes on demand, 6 hours on the schedule
  const MAX_GROUPS_PER_RUN = only ? 1 : 8; // bound OpenAI cost/latency per cron tick
  const results: any[] = [];

  const groups: CompanionGroup[] = [];

  // Friends = mutual follows (both directions), deduped by sorted pair.
  const { data: follows } = await sb.from("operator_follows").select("follower_id, following_id");
  if (follows) {
    const pairSet = new Set((follows as any[]).map((f) => `${f.follower_id}:${f.following_id}`));
    const seen = new Set<string>();
    for (const f of follows as any[]) {
      if (pairSet.has(`${f.following_id}:${f.follower_id}`)) {
        const pair = [f.follower_id, f.following_id].sort();
        const key = pair.join(":");
        if (!seen.has(key)) {
          seen.add(key);
          groups.push({ context_type: "friend", context_id: null, participantIds: pair });
        }
      }
    }
  }

  const { data: partyRows } = await sb.from("party_members").select("party_id, user_id");
  if (partyRows) {
    const byParty = new Map<string, string[]>();
    for (const r of partyRows as any[]) {
      if (!byParty.has(r.party_id)) byParty.set(r.party_id, []);
      byParty.get(r.party_id)!.push(r.user_id);
    }
    for (const [partyId, members] of byParty) {
      if (members.length >= 2) groups.push({ context_type: "party", context_id: partyId, participantIds: members.sort() });
    }
  }

  const { data: guildRows } = await sb.from("guild_members").select("guild_id, user_id");
  if (guildRows) {
    const byGuild = new Map<string, string[]>();
    for (const r of guildRows as any[]) {
      if (!byGuild.has(r.guild_id)) byGuild.set(r.guild_id, []);
      byGuild.get(r.guild_id)!.push(r.user_id);
    }
    for (const [guildId, members] of byGuild) {
      if (members.length < 2) continue;
      // Every member can read the thread; only up to four speak each time (below).
      groups.push({ context_type: "guild", context_id: guildId, participantIds: members.sort() });
    }
  }

  // Readers of a party or guild thread are whoever is in it now, so leaving ends access.
  const { data: shared } = await sb.from("navi_companion_threads").select("id, context_type, context_id, participant_ids").in("context_type", ["party", "guild"]);
  for (const t of (shared ?? []) as any[]) {
    const rows = ((t.context_type === "party" ? partyRows : guildRows) ?? []) as any[];
    const now = rows.filter((r) => (r.party_id ?? r.guild_id) === t.context_id).map((r) => r.user_id).sort();
    if (now.join() !== [...(t.participant_ids ?? [])].sort().join()) {
      await sb.from("navi_companion_threads").update({ participant_ids: now }).eq("id", t.id);
    }
  }

  const started = Date.now();
  let generated = 0;
  for (const g of groups) {
    if (generated >= MAX_GROUPS_PER_RUN || Date.now() - started > 80_000) break;
    if (only && !g.participantIds.includes(only)) continue;

    let thread: any = null;
    if (g.context_type === "friend") {
      const { data } = await sb.from("navi_companion_threads").select("*")
        .eq("context_type", "friend")
        .eq("participant_ids", `{${g.participantIds.join(",")}}`)
        .maybeSingle();
      thread = data;
    } else {
      const { data } = await sb.from("navi_companion_threads").select("*")
        .eq("context_type", g.context_type)
        .eq("context_id", g.context_id)
        .maybeSingle();
      thread = data;
    }

    if (thread && Date.now() - new Date(thread.last_message_at).getTime() < COOLDOWN_MS) continue;

    const lastTalk = thread ? new Date(thread.last_message_at).getTime() : 0;
    const since = new Date(Math.max(lastTalk, Date.now() - 864e5)).toISOString();
    const { data: events } = await sb.from("navi_events").select("user_id, body")
      .in("user_id", g.participantIds).gt("created_at", since).order("created_at", { ascending: false }).limit(12);
    if (only && thread) {
      if (!events?.length) continue;
      // At most about five watched-on-demand talks a day per group.
      const { count } = await sb.from("navi_companion_messages").select("id", { count: "exact", head: true })
        .eq("thread_id", thread.id).gte("created_at", new Date(Date.now() - 864e5).toISOString());
      if ((count ?? 0) >= 30) continue;
    }

    if (!thread) {
      const { data: created } = await sb.from("navi_companion_threads")
        .insert({ context_type: g.context_type, context_id: g.context_id, participant_ids: g.participantIds })
        .select("*").single();
      thread = created;
    }
    if (!thread) continue;

    const { data: profiles } = await sb.from("profiles")
      .select("id, navi_name, character_class, mbti_type, subclass, bond_affection, bond_trust, bond_loyalty, navi_level, current_streak")
      .in("id", g.participantIds)
      // Only people who agreed to AI processing take part.
      .not("ai_consent_at", "is", null);
    if (!profiles || (profiles as any[]).length < 2) continue;

    let mission = "";
    if (g.context_type === "party") {
      const { data: m } = await sb.from("party_missions").select("id, title")
        .eq("party_id", g.context_id).eq("status", "active")
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (m) {
        const { data: checks } = await sb.from("party_mission_checkins").select("user_id").eq("mission_id", m.id);
        const done = new Set((checks ?? []).map((c: any) => c.user_id));
        const who = (profiles as Speaker[]).map((p) => `${p.navi_name ?? "NAVI"}'s operator ${done.has(p.id) ? "has done their part" : "has not checked in yet"}`);
        mission = `Mission: ${JSON.stringify(m.title)}. ${who.join("; ")}.`;
      }
    }

    const speakers = [...(profiles as Speaker[])].sort(() => Math.random() - 0.5).slice(0, 4);
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    for (const p of speakers) {
      const { count } = await sb.from("quests").select("id", { count: "exact", head: true })
        .eq("user_id", p.id).eq("completed", true).gte("updated_at", weekAgo);
      p.quests_done_week = count ?? 0;
      const [{ data: card }, { data: notes }] = await Promise.all([
        sb.from("navi_persona").select("content").eq("user_id", p.id).eq("shared", true).maybeSingle(),
        sb.from("navi_hangout_memories").select("content").eq("user_id", p.id).order("created_at", { ascending: false }).limit(8),
      ]);
      p.card = card?.content ?? "";
      p.news = (events ?? []).filter((e: any) => e.user_id === p.id).slice(0, 2).map((e: any) => e.body);
      const { data: rel } = await sb.from("navi_relations").select("other_id, talks, joke").eq("user_id", p.id);
      p.relations = Object.fromEntries((rel ?? []).map((x: any) => [x.other_id, x]));
      const { data: teach } = await sb.from("navi_routines").select("title").eq("user_id", p.id).eq("teachable", true).limit(3);
      p.teaches = (teach ?? []).map((t: any) => t.title);
      p.notes = (notes ?? []).map((n: any) => n.content).reverse();
    }
    // Memory: the end of the last conversation in this thread.
    const { data: past } = await sb.from("navi_companion_messages").select("speaker_navi_name, content")
      .eq("thread_id", thread.id).order("created_at", { ascending: false }).limit(12);

    // Claim the group first, so two people opening the app can't start the same talk twice.
    if (lastTalk) {
      const { data: claimed } = await sb.from("navi_companion_threads").update({ last_message_at: new Date().toISOString() })
        .eq("id", thread.id).eq("last_message_at", thread.last_message_at).select("id");
      if (!claimed?.length) continue;
    }

    const dialogue = await hangoutDialogue(speakers, mission, (past ?? []).reverse(), async (line) => {
      await sb.from("navi_companion_messages").insert({
        thread_id: thread.id,
        speaker_user_id: line.user_id,
        speaker_navi_name: line.navi_name,
        content: line.content,
      });
    });
    if (!dialogue) continue;
    await sb.from("navi_companion_threads").update({ last_message_at: new Date().toISOString() }).eq("id", thread.id);

    // Each Navi keeps a note, may message its operator, and may offer what it saw.
    const spoke = speakers.filter((p) => dialogue.some((l) => l.user_id === p.id));
    await Promise.all(spoke.map(async (p) => {
      const { note, message, joke } = await takeaway(p, dialogue);
      for (const o of spoke.filter((x) => x.id !== p.id)) {
        const known = p.relations?.[o.id];
        await sb.from("navi_relations").upsert({
          user_id: p.id, other_id: o.id, talks: (known?.talks ?? 0) + 1,
          joke: joke || known?.joke || "", updated_at: new Date().toISOString(),
        }, { onConflict: "user_id,other_id" });
      }
      if (note) await sb.from("navi_hangout_memories").insert({ user_id: p.id, about_ids: spoke.filter((o) => o.id !== p.id).map((o) => o.id), content: note });
      // At most one message a day.
      if (message) await sb.rpc("notify_operator", { _user: p.id, _type: "NAVI", _title: `${p.navi_name ?? "NAVI"} has an idea`, _body: message, _url: "/hangout", _key: "navi-idea", _quiet: "20 hours" });
    }));
    await offerRoutines(sb, spoke);
    if (g.context_type === "party" && !mission) await offerMission(sb, g.context_id!, spoke, dialogue);

    generated++;
    results.push({ thread_id: thread.id, context_type: g.context_type, lines: dialogue.length });
  }

  return results;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL      = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ── Internal cron entrypoint (NAVI companion chatter) ───────────────────
    // Service-role callers only — mirrors send-push-notification's
    // caller-token-must-equal-service-role-key gate exactly, so this never
    // resolves through the per-user auth.getUser() path below.
    // Internal = bearer equals the service role key, OR the bearer is the
    // managed scheduling credential (pg_cron via Lovable Cloud's managed HTTP
    // schedule), verified by the generated authenticateCronRequest helper.
    const bearerToken = authHeader.replace("Bearer ", "");
    const isInternal =
      (!!SUPABASE_SERVICE_KEY && bearerToken === SUPABASE_SERVICE_KEY) ||
      authenticateCronRequest(req) === null;
    if (isInternal) {
      const internalBody = await req.json().catch(() => ({}));
      if (internalBody?.action === "run_companion_chatter") {
        const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
        await sb.rpc("settle_spars");
        const results = await runCompanionChatter(sb);
        return new Response(JSON.stringify({ ok: true, results }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ error: "Unknown internal action" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: { user }, error: authError } = await userClient.auth.getUser(authHeader.replace("Bearer ", ""));
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    const body = await req.json();

    // Opening the Net or the hangout: if something just happened, the Navis talk now.
    if (body?.direct_action === "wake_navis") {
      const { data: me } = await sb.from("profiles").select("ai_consent_at").eq("id", user.id).maybeSingle();
      const results = me?.ai_consent_at && hasProvider() ? await runCompanionChatter(sb, user.id) : [];
      return new Response(JSON.stringify({ ok: true, talked: results.length }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: callerProfile } = await sb.from("profiles").select("composio_enabled").eq("id", user.id).maybeSingle();
    const composioEnabled = !!(callerProfile as any)?.composio_enabled;

    // ── Direct settings-page action (not the agentic loop) ─────────────────
    // The Composio "Connect an app" button in Settings needs a plain
    // request/response, not a queued task run through the OpenAI loop.
    if (body?.direct_action === "composio_connect") {
      if (!COMPOSIO_API_KEY || !composioEnabled) {
        return new Response(JSON.stringify({ error: "Composio isn't enabled for this operator." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const toolkitSlug = String(body?.toolkit_slug ?? "").trim();
      if (!toolkitSlug) {
        return new Response(JSON.stringify({ error: "toolkit_slug is required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      try {
        const data = await composioFetch(`/connected-accounts`, {
          method: "POST",
          body: JSON.stringify({ user_id: user.id, toolkit_slug: toolkitSlug }),
        });
        const connectUrl = data?.connection_url ?? data?.redirect_url ?? data?.url ?? null;
        return new Response(JSON.stringify({ connect_url: connectUrl }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return new Response(JSON.stringify({ error: msg }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // ── MCP (Model Context Protocol) requests ──────────────────────────────
    // Auth (user) is already resolved above, so this reuses the exact same
    // trust boundary as the existing queued-task path below.
    if (body?.jsonrpc === "2.0" && typeof body?.method === "string") {
      return await handleMcpRequest(body, user.id, sb, composioEnabled);
    }

    const { task_id } = body;
    if (!task_id) {
      return new Response(JSON.stringify({ error: "Missing task_id" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: task, error: taskError } = await sb
      .from("agent_tasks")
      .select("*")
      .eq("id", task_id)
      .eq("user_id", user.id)
      .single();

    if (taskError || !task) {
      return new Response(JSON.stringify({ error: "Task not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Mark in-progress
    await sb.from("agent_tasks").update({ status: "in_progress" }).eq("id", task_id);

    if (!hasProvider()) {
      await sb.from("agent_tasks").update({ status: "failed", result: { error: "no AI provider" } }).eq("id", task_id);
      return new Response(JSON.stringify({ error: "no AI provider" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const messages: any[] = [
      { role: "system", content: buildSystemPrompt(composioEnabled) },
      { role: "user",   content: `Task: ${(task as any).title}\n\n${(task as any).description ?? ""}` },
    ];

    const actionsExecuted: any[] = [];
    let finalSummary = "";

    // Agentic loop — up to 5 tool call rounds
    for (let i = 0; i < 5; i++) {
      const res = await chatCompletion({ model: "gpt-4o-mini", messages, tools: availableTools(composioEnabled), tool_choice: "auto" });

      if (!res.ok) break;
      const data = await res.json();
      const choice = data.choices?.[0];
      const msg = choice?.message;

      if (!msg) break;
      messages.push(msg);

      if (choice.finish_reason === "stop" || !msg.tool_calls?.length) {
        finalSummary = msg.content ?? "Task complete.";
        break;
      }

      // Execute each tool call — reuses executeNaviTool, the same
      // implementation the MCP tools/call path below calls.
      for (const tc of msg.tool_calls) {
        let args: any = {};
        try { args = JSON.parse(tc.function.arguments ?? "{}"); } catch { /* ignore */ }

        const { resultText, actionRecord } = await executeNaviTool(tc.function.name, args, user.id, sb);
        if (actionRecord) actionsExecuted.push(actionRecord);

        messages.push({ role: "tool", tool_call_id: tc.id, content: resultText });
      }
    }

    await sb.from("agent_tasks").update({
      status:       "completed",
      completed_at: new Date().toISOString(),
      result:       { summary: finalSummary, actions: actionsExecuted },
    }).eq("id", task_id);

    return new Response(JSON.stringify({ ok: true, summary: finalSummary, actions: actionsExecuted }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("[navi-agent-runner] error:", err);
    const errMsg = err instanceof Error ? err.message : String(err);
    try {
      const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { task_id } = await (req.clone().json().catch(() => ({ task_id: null })));
      if (task_id) await sb.from("agent_tasks").update({ status: "failed", result: { error: errMsg } }).eq("id", task_id);
    } catch { /* ignore cleanup errors */ }
    return new Response(JSON.stringify({ error: errMsg }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
