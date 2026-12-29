// Designs and draws one piece of a person's own world, for them to approve. The database decides
// whether they may (materials, building spot, today's allowance) before any AI is called.
import { chatCompletion, parseJson } from "../_shared/llm.ts";
import { getAuthedUser, serviceClient } from "../_shared/auth.ts";
import { naviVoice } from "../_shared/voice.ts";
import { worldMessages, worldOutput } from "../_shared/worldPrompt.ts";
import { paint } from "../_shared/paint.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function design(c: Parameters<typeof worldMessages>[0]) {
  const res = await chatCompletion({
    model: "gpt-4o-mini",
    messages: worldMessages(c),
    response_format: { type: "json_object" },
    temperature: 0.9,
    max_tokens: 700,
  }, { timeoutMs: 25_000 });
  if (!res.ok) return null;
  try {
    return worldOutput(parseJson((await res.json()).choices?.[0]?.message?.content ?? ""));
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const user = await getAuthedUser(req);
    if (!user) return reply({ error: "Please sign in" }, 401);
    const { idea } = await req.json().catch(() => ({}));
    const db = serviceClient();

    const { data: job, error } = await db.rpc("world_begin", { p_user: user.id });
    if (error) return reply({ error: error.message }, 400);

    let made: Record<string, string> | null = null;
    let url: string | null = null;
    try {
      made = await design({
        navi_name: job.navi_name,
        personality: await naviVoice(db, user.id, false),
        built: job.built ?? [],
        idea: typeof idea === "string" ? idea.trim().slice(0, 300) : "",
      });
      const png = made && await paint(made);
      if (png) {
        const path = `world/${job.id}.png`;
        const { error: up } = await db.storage.from("navi-skins").upload(path, png, { contentType: "image/png", upsert: true });
        if (up) console.error("[navi-world] upload:", up.message);
        else url = db.storage.from("navi-skins").getPublicUrl(path).data.publicUrl;
      }
    } finally {
      await db.rpc("world_save", { p_id: job.id, p_design: made, p_picture: url });
    }
    if (!url) return reply({ error: "Your Navi couldn't finish it just now. No materials were used." }, 502);
    return reply({ ok: true });
  } catch (e) {
    console.error("[navi-world]", e instanceof Error ? e.message : e);
    return reply({ error: "Something went wrong" }, 500);
  }
});
