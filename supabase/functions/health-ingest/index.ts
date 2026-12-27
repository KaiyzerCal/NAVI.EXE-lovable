// A phone automation posts today's steps and workout minutes here with the person's own key.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "Send a POST" }, 405);
  const key = req.headers.get("x-navi-key")?.trim() ?? "";
  if (!/^[0-9a-f]{64}$/.test(key)) return reply({ error: "Missing or wrong key" }, 401);
  const body = await req.json().catch(() => ({}));
  // Shortcut apps often send numbers as text.
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await db.rpc("apply_health", { p_key_hash: hash, p_steps: num(body.steps), p_minutes: num(body.workout_minutes) });
  if (error) {
    if (/Unknown key/.test(error.message)) return reply({ error: "Missing or wrong key" }, 401);
    if (/Too fast/.test(error.message)) return reply({ error: "Try again in a few seconds" }, 429);
    console.error("[health-ingest]", error.message);
    return reply({ error: "Something went wrong" }, 500);
  }
  return reply(data);
});
