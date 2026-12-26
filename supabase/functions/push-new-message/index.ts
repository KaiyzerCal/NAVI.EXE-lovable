// Sends a phone/browser notification for one new inbox message.
//
// Called by the database trigger with nothing but the message id, so no secret
// has to live in the database. It is safe to call without a login: the text and
// recipient come from the stored row, a message is pushed at most once, and
// only while it is fresh.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "https://esm.sh/web-push@3.6.7";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  try {
    const { message_id } = await req.json().catch(() => ({}));
    if (typeof message_id !== "string" || !/^[0-9a-f-]{36}$/i.test(message_id)) {
      return reply({ error: "message_id required" }, 400);
    }

    const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
    const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
    if (!publicKey || !privateKey) return reply({ sent: false, reason: "vapid_not_configured" });

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Claim the message in one statement so a repeat call cannot push twice.
    const { data: msg } = await db
      .from("navi_messages")
      .update({ push_sent_at: new Date().toISOString() })
      .eq("id", message_id)
      .is("push_sent_at", null)
      .gte("created_at", new Date(Date.now() - 2 * 60_000).toISOString())
      .select("thread_id, sender_user_id, sender_navi_name, content")
      .maybeSingle();
    if (!msg) return reply({ sent: false, reason: "not_pending" });

    const { data: thread } = await db
      .from("navi_message_threads")
      .select("sender_user_id, receiver_user_id")
      .eq("id", msg.thread_id)
      .single();
    if (!thread) return reply({ sent: false, reason: "no_thread" });
    const recipient = thread.sender_user_id === msg.sender_user_id ? thread.receiver_user_id : thread.sender_user_id;

    const { data: sub } = await db
      .from("push_subscriptions")
      .select("subscription")
      .eq("user_id", recipient)
      .maybeSingle();
    if (!sub?.subscription) return reply({ sent: false, reason: "no_subscription" });

    const subject = Deno.env.get("VAPID_SUBJECT") ?? "admin@navi.exe";
    webpush.setVapidDetails(subject.startsWith("mailto:") ? subject : `mailto:${subject}`, publicKey, privateKey);
    await webpush.sendNotification(
      sub.subscription,
      JSON.stringify({
        title: `NAVI.EXE — ${msg.sender_navi_name ?? "A fellow operator"}`,
        body: String(msg.content ?? "sent you a message").slice(0, 120),
        url: "/inbox",
      }),
    );
    return reply({ sent: true });
  } catch (e) {
    console.error("[push-new-message]", e instanceof Error ? e.message : e);
    return reply({ sent: false, reason: "error" }, 500);
  }
});
