// Web Push delivery to every device an operator has turned alerts on for.
import webpush from "npm:web-push@3.6.7";

// Subscriptions are written by the client, so only call real push services.
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)$/;

export async function sendToUser(db: any, userId: string, note: { title: string; body: string; url: string }) {
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
  if (!publicKey || !privateKey) return { sent: 0, reason: "vapid_not_configured" };
  const subject = Deno.env.get("VAPID_SUBJECT") ?? "admin@navi.exe";

  const { data: rows } = await db.from("push_subscriptions").select("id, subscription").eq("user_id", userId);
  let sent = 0;
  const failed: number[] = [];
  for (const row of rows ?? []) {
    try {
      const url = new URL(row.subscription?.endpoint ?? "");
      if (url.protocol !== "https:" || !PUSH_HOSTS.test(url.hostname)) continue;
      const req = webpush.generateRequestDetails(row.subscription, JSON.stringify(note), {
        vapidDetails: { subject: subject.startsWith("mailto:") ? subject : `mailto:${subject}`, publicKey, privateKey },
        TTL: 24 * 60 * 60,
      });
      const res = await fetch(req.endpoint, {
        method: req.method,
        headers: req.headers as Record<string, string>,
        body: req.body as BodyInit,
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) sent++;
      else {
        failed.push(res.status);
        // The browser dropped this subscription; stop trying it.
        if (res.status === 404 || res.status === 410) await db.from("push_subscriptions").delete().eq("id", row.id);
      }
    } catch (e) {
      console.error("[webpush]", e instanceof Error ? e.message : e);
    }
  }
  if (failed.length) console.error("[webpush] rejected with", failed.join(","));
  return { sent, reason: sent ? undefined : rows?.length ? "rejected" : "no_subscription" };
}
