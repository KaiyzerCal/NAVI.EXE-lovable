// Writes one Oasis draft for its owner to approve. The database decides whose it is, whether the
// realm may spend a call, and what the AI is allowed to see; this only asks the model and checks the answer.
import { chatCompletion, parseJson } from "../_shared/llm.ts";
import { getAuthedUser, serviceClient } from "../_shared/auth.ts";
import { naviVoice } from "../_shared/voice.ts";
import { oasisMessages, oasisOutput, type OasisContext } from "../_shared/oasisPrompt.ts";
import { picturePrompt } from "../_shared/oasisPicture.ts";

const ACCEPT = "__accept__";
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

/** Draws the picture. Returns null if it couldn't. */
async function paint(design: Record<string, string>): Promise<Uint8Array | null> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) return null;
  const content = picturePrompt(design);
  for (const model of ["google/gemini-2.5-flash-image", "google/gemini-2.5-flash-image-preview"]) {
    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages: [{ role: "user", content }], modalities: ["image", "text"] }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) { console.error(`[navi-oasis] picture ${model} answered ${res.status}`); continue; }
      const url: string = (await res.json()).choices?.[0]?.message?.images?.[0]?.image_url?.url ?? "";
      const b64 = url.startsWith("data:") ? url.split(",")[1] : "";
      if (b64) return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    } catch (e) {
      console.error("[navi-oasis] picture:", e instanceof Error ? e.message : e);
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const user = await getAuthedUser(req);
    if (!user) return reply({ error: "Please sign in" }, 401);
    const { realm, action, subject } = await req.json().catch(() => ({}));
    const db = serviceClient();

    // Gives your Navi a public personality to read, if it doesn't have one yet.
    if (action === "voice") {
      const { data: open } = await db.rpc("oasis_allowed", { p_user: user.id });
      if (!open) return reply({ error: "The Oasis is switched off" }, 403);
      return reply({ voice: await naviVoice(db, user.id, false) });
    }

    if (action === "paint") {
      if (typeof subject !== "string" || !/^[0-9a-f-]{36}$/i.test(subject)) return reply({ error: "Which design?" }, 400);
      const { data: job, error } = await db.rpc("oasis_paint_claim", { p_subject: subject, p_caller: user.id });
      if (error) return reply({ error: error.message }, 400);
      if (!job) return reply({ nothing: true });
      let url: string | null = null;
      try {
        const png = await paint(job.design);
        if (png) {
          const path = `oasis/${subject}.png`;
          const { error: up } = await db.storage.from("navi-skins").upload(path, png, { contentType: "image/png", upsert: true });
          if (up) console.error("[navi-oasis] upload:", up.message);
          else url = db.storage.from("navi-skins").getPublicUrl(path).data.publicUrl;
        }
      } finally {
        await db.rpc("oasis_paint_save", { p_subject: subject, p_url: url });
      }
      if (!url) return reply({ error: "The picture couldn't be drawn just now. Try again." }, 502);
      return reply({ url });
    }

    if (typeof realm !== "string" || !/^[0-9a-f-]{36}$/i.test(realm)) return reply({ error: "Which realm?" }, 400);
    const { data: job, error } = await db.rpc("oasis_begin", { p_realm: realm, p_caller: user.id });
    if (error) return reply({ error: error.message }, 400);
    if (!job) return reply({ nothing: true });

    const { data: built } = await db.from("oasis_landmarks").select("design").eq("realm_id", realm).order("n").limit(20);
    job.world = (built ?? []).map((l: any) => ({ look: l.design?.look, purpose: l.design?.purpose, location: l.design?.location }));

    // What this person asked their own Navi to change, if anything.
    const mine = (table: string) => db.from(table).select("*").eq("realm_id", realm).eq("user_id", job.user_id);
    const { data: me } = await mine("oasis_pioneers").maybeSingle();
    if (me?.note === ACCEPT) {
      // The "Accept this offer" button: the Navi writes the acceptance, and its owner still approves it.
      if (!job.can_accept) {
        await db.rpc("oasis_save", { p_realm: realm, p_user: job.user_id, p_out: null });
        await db.from("oasis_pioneers").update({ note: null }).eq("realm_id", realm).eq("user_id", job.user_id);
        return reply({ error: "That offer is no longer open" }, 409);
      }
      job.accept_only = true;
    } else if (me?.note) {
      const { data: last } = await mine(job.job === "design" ? "oasis_designs" : "oasis_messages")
        .eq("status", "rejected").order("created_at", { ascending: false }).limit(1).maybeSingle();
      job.note = me.note;
      job.previous = last?.design ?? null;
      job.can_accept = false; // a requested change is a new offer
    }

    let out: Record<string, unknown> | null = null;
    try {
      out = await write(job);
      if (!out && (await db.rpc("oasis_retry", { p_realm: realm })).data) out = await write(job);
    } finally {
      await db.rpc("oasis_save", { p_realm: realm, p_user: job.user_id, p_out: out });
    }
    if (out && me?.note) await db.from("oasis_pioneers").update({ note: null }).eq("realm_id", realm).eq("user_id", job.user_id);
    if (!out) return reply({ error: "The Navi couldn't write just now. Nothing changed, so try again." }, 502);
    return reply({ ok: true });
  } catch (e) {
    console.error("[navi-oasis]", e instanceof Error ? e.message : e);
    return reply({ error: "Something went wrong" }, 500);
  }
});
