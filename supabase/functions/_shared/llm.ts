// One chat-completion call with fallbacks, in the OpenAI request/response shape.
// If a provider is down, out of credit or unset, the next one answers.
type Provider = { name: string; url: string; key: string; model: string; vision: boolean; thinks?: boolean };

function providers(): Provider[] {
  const env = (k: string) => Deno.env.get(k) ?? "";
  return [
    { name: "groq", url: "https://api.groq.com/openai/v1/chat/completions", key: env("GROQ_API_KEY"), model: env("GROQ_MODEL") || "openai/gpt-oss-120b", vision: false, thinks: true },
    { name: "gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: env("GEMINI_API_KEY"), model: "gemini-flash-latest", vision: false, thinks: true },
    { name: "openai", url: "https://api.openai.com/v1/chat/completions", key: env("OPENAI_API") || env("OPENAI_API_KEY"), model: "gpt-4o-mini", vision: true },
    { name: "anthropic", url: "https://api.anthropic.com/v1/chat/completions", key: env("ANTHROPIC_API_KEY"), model: env("ANTHROPIC_MODEL") || "claude-haiku-4-5-20251001", vision: false },
    { name: "lovable", url: "https://ai.gateway.lovable.dev/v1/chat/completions", key: env("LOVABLE_API_KEY"), model: "google/gemini-2.5-flash", vision: true, thinks: true },
  ].filter((p) => p.key);
}

export const hasProvider = () => providers().length > 0;

/** Token counts per model for the admin view. Never gets in the way of the answer. */
async function logTokens(model: string, res: Response) {
  try {
    const usage = (await res.json()).usage;
    const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!usage || !url || !key) return;
    await fetch(`${url}/rest/v1/rpc/log_ai_tokens`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_model: model, p_in: usage.prompt_tokens ?? 0, p_out: usage.completion_tokens ?? 0 }),
      signal: AbortSignal.timeout(2_000),
    });
  } catch { /* counting is best effort */ }
}

/** Returns the first successful response; otherwise the last failure. `model` in the body is replaced. */
export async function chatCompletion(body: Record<string, unknown>, opts: { vision?: boolean; timeoutMs?: number } = {}): Promise<Response> {
  let last = new Response(JSON.stringify({ error: "No AI provider is configured" }), { status: 503 });
  for (const p of providers()) {
    if (opts.vision && !p.vision) continue;
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          ...body,
          model: p.model,
          // These models spend part of the limit thinking, which cut short answers off mid-sentence.
          ...(p.thinks && typeof body.max_tokens === "number" ? { max_tokens: body.max_tokens + 2000 } : {}),
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      });
      if (res.ok) {
        if (!body.stream) await logTokens(p.model, res.clone());
        return res;
      }
      console.error(`[llm] ${p.name} answered ${res.status}`);
      last = res;
    } catch (e) {
      console.error(`[llm] ${p.name} failed:`, e instanceof Error ? e.message : e);
    }
  }
  return last;
}

/** Parses a JSON reply even when a provider wraps it in a code fence or a sentence. */
export function parseJson(text: string): any {
  const bare = text.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  try {
    return JSON.parse(bare);
  } catch (e) {
    const from = bare.indexOf("{"), to = bare.lastIndexOf("}");
    if (from < 0 || to <= from) throw e;
    return JSON.parse(bare.slice(from, to + 1));
  }
}
