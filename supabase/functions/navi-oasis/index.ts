// Writes one Oasis draft for its owner to approve. The database decides whose it is, whether the
// realm may spend a call, and what the AI is allowed to see; this only asks the model and checks the answer.
import { chatCompletion, parseJson } from "../_shared/llm.ts";
import { getAuthedUser, serviceClient } from "../_shared/auth.ts";
import { naviVoice } from "../_shared/voice.ts";
import { oasisMessages, oasisOutput, type OasisContext } from "../_shared/oasisPrompt.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function write(c: OasisContext) {
  const res = await chatCompletion({
    model: "gpt-4o-mini",
    messages: oasisMessages(c),
    response_format: { type: "json_object" },
    temperature: 0.9,
    max_tokens: 900,
  }, { timeoutMs: 25_000 });
  if (!res.ok) return null;
  try {
    return oasisOutput(c, parseJson((await res.json()).choices?.[0]?.message?.content ?? ""));
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const user = await getAuthedUser(req);
    if (!user) return reply({ error: "Please sign in" }, 401);
    const { realm, action } = await req.json().catch(() => ({}));
    const db = serviceClient();

    // Gives your Navi a public personality to read, if it doesn't have one yet.
    if (action === "voice") {
      const { data: open } = await db.rpc("oasis_allowed", { p_user: user.id });
      if (!open) return reply({ error: "The Oasis is switched off" }, 403);
      return reply({ voice: await naviVoice(db, user.id, false) });
    }

    if (typeof realm !== "string" || !/^[0-9a-f-]{36}$/i.test(realm)) return reply({ error: "Which realm?" }, 400);
    const { data: job, error } = await db.rpc("oasis_begin", { p_realm: realm, p_caller: user.id });
    if (error) return reply({ error: error.message }, 400);
    if (!job) return reply({ nothing: true });

    let out: Record<string, unknown> | null = null;
    try {
      out = await write(job);
      if (!out && (await db.rpc("oasis_retry", { p_realm: realm })).data) out = await write(job);
    } finally {
      await db.rpc("oasis_save", { p_realm: realm, p_user: job.user_id, p_out: out });
    }
    if (!out) return reply({ error: "The Navi couldn't write just now. Nothing changed, so try again." }, 502);
    return reply({ ok: true });
  } catch (e) {
    console.error("[navi-oasis]", e instanceof Error ? e.message : e);
    return reply({ error: "Something went wrong" }, 500);
  }
});
