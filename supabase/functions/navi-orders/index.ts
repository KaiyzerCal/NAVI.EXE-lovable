// "Run now" for one of your own standing orders. The schedule itself runs inside daily-reminders.
import { getAuthedUser, serviceClient } from "../_shared/auth.ts";
import { corsHeadersFor } from "../_shared/cors.ts";
import { runOrder } from "../_shared/orders.ts";

Deno.serve(async (req) => {
  const corsHeaders = corsHeadersFor(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  const user = await getAuthedUser(req);
  if (!user) return reply({ error: "Please sign in" }, 401);
  const { id } = await req.json().catch(() => ({}));
  const db = serviceClient();
  const { data: profile } = await db.from("profiles").select("ai_consent_at").eq("id", user.id).maybeSingle();
  if (!profile?.ai_consent_at) return reply({ error: "Turn on AI features first" }, 403);
  const { data: order } = await db.from("navi_orders").select("id, user_id, ask, web, last_run")
    .eq("id", String(id ?? "")).eq("user_id", user.id).maybeSingle();
  if (!order) return reply({ error: "That order is gone" }, 404);
  if (order.last_run && Date.now() - Date.parse(order.last_run) < 60_000) return reply({ error: "Give it a minute, then try again" }, 429);
  await db.from("navi_orders").update({ last_run: new Date().toISOString() }).eq("id", order.id);
  return (await runOrder(db, order)) ? reply({ ok: true }) : reply({ error: "Navi couldn't finish that. Try again later." }, 502);
});
