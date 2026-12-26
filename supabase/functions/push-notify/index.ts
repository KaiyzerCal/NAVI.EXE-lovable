// Pushes one stored notification to its owner's devices.
//
// The database calls this with nothing but the notification id, so no secret
// lives there. It is safe without a login: text and recipient come from the
// stored row, each row is pushed at most once and only while fresh. GET returns
// the public key browsers need to subscribe.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendToUser } from "../_shared/webpush.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method === "GET") return reply({ publicKey: Deno.env.get("VAPID_PUBLIC_KEY") ?? "" });
  try {
    const { notification_id } = await req.json().catch(() => ({}));
    if (typeof notification_id !== "string" || !/^[0-9a-f-]{36}$/i.test(notification_id)) {
      return reply({ error: "notification_id required" }, 400);
    }
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // Claim the row in one statement so a repeat call cannot push twice.
    const { data: n } = await db
      .from("notifications")
      .update({ push_sent_at: new Date().toISOString() })
      .eq("id", notification_id)
      .is("push_sent_at", null)
      .gte("created_at", new Date(Date.now() - 2 * 60_000).toISOString())
      .select("user_id, title, body, metadata")
      .maybeSingle();
    if (!n) return reply({ sent: 0, reason: "not_pending" });
    const url = typeof n.metadata?.url === "string" && n.metadata.url.startsWith("/") ? n.metadata.url : "/notifications";
    return reply(await sendToUser(db, n.user_id, {
      title: String(n.title ?? "NAVI.EXE"),
      body: String(n.body ?? "").slice(0, 140),
      url,
    }));
  } catch (e) {
    console.error("[push-notify]", e instanceof Error ? e.message : e);
    return reply({ sent: 0, reason: "error" }, 500);
  }
});
