// Outside apps: connect one, prepare an action, and run it only when its owner approves.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { composioReady, connectLink, planAction, runAction } from "../_shared/composio.ts";
import { aiLimit } from "../_shared/aiGate.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const limited = await aiLimit(req, "navi-tools", cors);
  if (limited) return limited;
  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: auth } = await asUser.auth.getUser();
  if (!auth.user) return reply({ error: "Please sign in" }, 401);
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const uid = auth.user.id;

  try {
    if (body.action === "cancel") {
      await db.from("composio_actions").update({ status: "cancelled" }).eq("id", String(body.id)).eq("user_id", uid).eq("status", "pending");
      return reply({ ok: true });
    }
    const { data: p } = await db.from("profiles").select("composio_enabled, ai_consent_at").eq("id", uid).single();
    if (!p?.composio_enabled) return reply({ error: "Turn on Real-World Tools in Settings first" }, 403);
    if (!p.ai_consent_at) return reply({ error: "Agree to AI processing first" }, 403);
    if (!composioReady()) return reply({ error: "Outside apps aren't set up on the server yet" }, 503);

    if (body.action === "connect") return reply({ connect_url: await connectLink(uid, String(body.toolkit ?? "").trim().toLowerCase()) });
    if (body.action === "plan") {
      let zone = "America/New_York";
      try { new Intl.DateTimeFormat("en-US", { timeZone: String(body.timezone) }); zone = String(body.timezone); } catch { /* keep default */ }
      return reply(await planAction(db, uid, String(body.request ?? "").slice(0, 2000), zone));
    }
    if (body.action === "run") return reply(await runAction(db, uid, String(body.id)));
    return reply({ error: "Unknown action" }, 400);
  } catch (e) {
    return reply({ error: e instanceof Error ? e.message : "Something went wrong" }, 400);
  }
});
