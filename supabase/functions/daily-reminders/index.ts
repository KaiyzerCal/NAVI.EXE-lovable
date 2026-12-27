import { createClient } from "npm:@supabase/supabase-js@2";
import { runOrder } from "../_shared/orders.ts";

// Runs every hour via Supabase cron. Navi speaks first, at the right local hour, at most
// once a day from here. Messages are stored as notifications, so they show in the app and
// follow the alert settings. Open missions and streak warnings are the evening check-in's job.
const DAY = 24 * 60 * 60 * 1000;

Deno.serve(async (_req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
  const now = new Date();

  const localHour = (zone: string | null) => {
    const options = { hour: "2-digit", hourCycle: "h23" } as const;
    try {
      return Number(new Intl.DateTimeFormat("en-US", { ...options, timeZone: zone || "America/New_York" }).format(now));
    } catch {
      return Number(new Intl.DateTimeFormat("en-US", { ...options, timeZone: "America/New_York" }).format(now));
    }
  };

  const { data: profiles } = await db
    .from("profiles")
    .select("id, navi_name, current_streak, last_active, timezone")
    .not("last_active", "is", null)
    .gt("last_active", new Date(now.getTime() - 15 * DAY).toISOString());

  let sent = 0;
  const say = async (p: any, type: string, body: string, url: string) => {
    const { error } = await db.rpc("notify_operator", {
      _user: p.id, _type: type, _title: p.navi_name || "NAVI", _body: body, _url: url, _key: "navi-daily", _quiet: "20 hours",
    });
    if (error) console.error("[daily-reminders]", error.message);
    else sent++;
  };

  for (const p of profiles ?? []) {
    const hour = localHour(p.timezone);
    const away = Math.floor((now.getTime() - new Date(p.last_active).getTime()) / DAY);

    // Away for 2, 4 or 7 days: a gentle nudge, then stop.
    if (hour === 18 && [2, 4, 7].includes(away)) {
      await say(p, "NAVI", away >= 7 ? "It's been a week. I kept your spot. One small mission to restart?"
        : "I miss you. Want one easy mission to get going again?", "/");
      continue;
    }
    if (away >= 2) continue;

    // A good day deserves to be noticed.
    if (hour === 15) {
      const { data: done } = await db.from("quests").select("id").eq("user_id", p.id).eq("completed", true)
        .gt("updated_at", new Date(now.getTime() - 15 * 60 * 60 * 1000).toISOString()).limit(5);
      if (done && done.length >= 3) await say(p, "NAVI", `${done.length} quests done already. I'm proud of you.`, "/");
    }

    // Nothing in the journal for four days.
    if (hour === 19) {
      const { data: recent } = await db.from("journal_entries").select("id").eq("user_id", p.id)
        .gt("created_at", new Date(now.getTime() - 4 * DAY).toISOString()).limit(1);
      if (!recent?.length) await say(p, "NAVI", "It's been a few days since you wrote. What's been happening?", "/journal");
    }
  }

  // Standing orders that have come due. Each is claimed once, so a second call runs nothing.
  const { data: orders, error: orderError } = await db.rpc("claim_due_orders", { p_limit: 20 });
  if (orderError) console.error("[daily-reminders]", orderError.message);
  const ran = await Promise.allSettled((orders ?? []).map((o: any) => runOrder(db, o)));

  return new Response(JSON.stringify({ processed: profiles?.length ?? 0, sent, orders: ran.length }), {
    headers: { "Content-Type": "application/json" },
  });
});
