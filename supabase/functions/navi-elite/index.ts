// The Elite abilities. The plan is checked here, never taken from the request.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { calendarUrl, syncCalendar } from "../_shared/calendar.ts";
import { advanceCampaigns, startCampaign } from "../_shared/campaign.ts";
import { runAwayMission } from "../_shared/away.ts";
import { aiLimit } from "../_shared/aiGate.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const limited = await aiLimit(req, "navi-elite", cors);
  if (limited) return limited;
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: auth } = await asUser.auth.getUser();
    if (!auth.user) return reply({ error: "Please sign in" }, 401);
    const uid = auth.user.id;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));

    // Leaving is always allowed, whatever the plan.
    if (body.action === "calendar_disconnect") {
      await db.from("calendar_events").delete().eq("user_id", uid);
      await db.from("calendar_links").delete().eq("user_id", uid);
      return reply({ ok: true });
    }
    if (body.action === "campaign_stop") {
      await db.from("campaigns").update({ status: "stopped" }).eq("id", String(body.id)).eq("user_id", uid);
      await db.from("quests").delete().eq("campaign_id", String(body.id)).eq("user_id", uid).eq("completed", false);
      return reply({ ok: true });
    }

    const { data: p } = await db.from("profiles").select("subscription_tier, ai_consent_at, navi_name").eq("id", uid).single();
    if (p?.subscription_tier !== "elite") return reply({ error: "This is an Elite ability" }, 403);

    if (body.action === "calendar_connect") {
      const link = typeof body.url === "string" ? calendarUrl(body.url) : null;
      if (!link) return reply({ error: "Paste the private iCal link from Google, Apple or Outlook" }, 400);
      const { error } = await db.from("calendar_links").upsert({ user_id: uid, url: link, synced_at: null, error: null });
      if (error) throw error;
      const problem = await syncCalendar(db, uid, link);
      if (problem) {
        await db.from("calendar_links").delete().eq("user_id", uid);
        return reply({ error: problem }, 400);
      }
      return reply({ ok: true });
    }
    if (body.action === "calendar_sync") {
      const { data: link } = await db.from("calendar_links").select("url, synced_at").eq("user_id", uid).maybeSingle();
      if (!link) return reply({ ok: true });
      if (link.synced_at && Date.now() - Date.parse(link.synced_at) < 5 * 60_000) return reply({ ok: true });
      const problem = await syncCalendar(db, uid, link.url);
      return reply(problem ? { error: problem } : { ok: true });
    }

    // Everything below sends what you wrote to an AI provider.
    if (!p.ai_consent_at) return reply({ error: "Agree to AI processing first" }, 403);

    if (body.action === "campaign_start") {
      const goal = String(body.goal ?? "").trim().slice(0, 300);
      if (goal.length < 3) return reply({ error: "Tell me the goal" }, 400);
      const { count } = await db.from("campaigns").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("status", "active");
      if ((count ?? 0) >= 2) return reply({ error: "You're already running 2 campaigns. Stop or finish one first." }, 400);
      const out = await startCampaign(db, uid, goal);
      return reply(out, out.error ? 502 : 200);
    }
    if (body.action === "campaign_next") return reply({ moved: await advanceCampaigns(db, uid) });

    if (body.action === "away_start") {
      const ask = String(body.ask ?? "").trim().slice(0, 400);
      if (ask.length < 5) return reply({ error: "Tell me what to find out" }, 400);
      const { count } = await db.from("away_missions").select("id", { count: "exact", head: true }).eq("user_id", uid)
        .gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
      if ((count ?? 0) >= 5) return reply({ error: "Your Navi has done 5 away missions today. Try again tomorrow." }, 429);
      const { data: m, error } = await db.from("away_missions").insert({ user_id: uid, ask }).select("id, user_id, ask").single();
      if (error) throw error;
      // Keeps working after the reply is sent, so the app can be closed.
      const job = runAwayMission(db, m, p.navi_name ?? "NAVI");
      const runtime = (globalThis as any).EdgeRuntime;
      if (runtime?.waitUntil) runtime.waitUntil(job);
      else await job;
      return reply({ id: m.id });
    }
    return reply({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("[navi-elite]", e instanceof Error ? e.message : (e as any)?.message ?? e);
    return reply({ error: "Something went wrong" }, 500);
  }
});
