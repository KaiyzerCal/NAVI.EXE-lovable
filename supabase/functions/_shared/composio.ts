// Outside apps through Composio. Planning only ever stores a pending action;
// runAction is the one place that acts, and it needs the owner's approval first.
import { chatCompletion, parseJson } from "./llm.ts";

const BASE = "https://backend.composio.dev/api/v3.1";
const KEY = Deno.env.get("COMPOSIO_API_KEY") ?? "";
export const composioReady = () => !!KEY;
export const TOOLKITS = ["gmail", "googlecalendar", "googletasks", "googledrive", "googlesheets", "notion", "slack"];

export async function composio(path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "x-api-key": KEY, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let data: any;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) {
    console.error(`[composio] ${path.split("?")[0]} ${res.status}`, text.slice(0, 300));
    throw new Error(res.status === 401 ? "Composio rejected the app's key" : `Composio couldn't do that (${res.status})`);
  }
  return data;
}

/** A link where this person signs in to the outside app. */
export async function connectLink(userId: string, toolkit: string): Promise<string> {
  if (!TOOLKITS.includes(toolkit)) throw new Error(`Choose one of: ${TOOLKITS.join(", ")}`);
  const found = await composio(`/auth_configs?toolkit_slug=${toolkit}`);
  let id = found?.items?.[0]?.id;
  if (!id) {
    const made = await composio("/auth_configs", { method: "POST", body: JSON.stringify({ toolkit: { slug: toolkit } }) });
    id = made?.auth_config?.id;
  }
  if (!id) throw new Error("Composio has no sign-in set up for that app");
  const link = await composio("/connected_accounts/link", { method: "POST", body: JSON.stringify({ auth_config_id: id, user_id: userId }) });
  if (!link?.redirect_url) throw new Error("No sign-in link came back");
  return link.redirect_url;
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

async function ask(system: string, user: string): Promise<any> {
  const res = await chatCompletion({
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    response_format: { type: "json_object" }, temperature: 0, max_tokens: 1200,
  }, { timeoutMs: 40_000 });
  if (!res.ok) throw new Error("Navi can't think that through right now");
  return parseJson((await res.json()).choices?.[0]?.message?.content ?? "");
}

/** Turn a request into one exact action and store it for approval. */
export async function planAction(db: any, userId: string, request: string, timezone = "America/New_York") {
  if (!composioReady()) throw new Error("Outside apps aren't set up on the server yet");
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await db.from("composio_actions").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since);
  if ((count ?? 0) >= 30) throw new Error("That's the limit of outside actions for today");

  const pick = await ask(
    `Choose the outside app for a request. Reply with JSON {"toolkit": one of ${JSON.stringify(TOOLKITS)} or null, "query": "3 to 6 words naming the operation"}.`,
    request,
  );
  const toolkit = String(pick?.toolkit ?? "");
  if (!TOOLKITS.includes(toolkit)) throw new Error("I can't do that in the apps I know yet");

  const list = await composio(`/tools?toolkit_slug=${toolkit}&query=${encodeURIComponent(String(pick.query ?? request).slice(0, 80))}&limit=8`);
  const tools = (list?.items ?? []).map((t: any) => ({ slug: t.slug, description: String(t.description ?? "").slice(0, 300), input: t.input_parameters }));
  if (!tools.length) throw new Error("That app has no matching action");

  const now = new Date().toLocaleString("sv-SE", { timeZone: timezone });
  const plan = await ask(
    `Pick one tool and fill its arguments for the person's request. Their local time is ${now} (${timezone}).
Use only facts in the request. Never invent an email address, a person, an id or a time. If something required is missing, set "missing" to a short question instead.
Reply with JSON {"tool_slug": string, "arguments": object, "summary": "one plain sentence saying exactly what will happen", "missing": string or null}.`,
    `Request: ${request}\n\nTools:\n${JSON.stringify(tools).slice(0, 12000)}`,
  );
  if (plan?.missing) throw new Error(String(plan.missing).slice(0, 200));
  if (!tools.some((t: any) => t.slug === plan?.tool_slug)) throw new Error("I couldn't match that to an action");
  const args = plan.arguments && typeof plan.arguments === "object" && !Array.isArray(plan.arguments) ? plan.arguments : {};

  const asked = new Set((request.match(EMAIL) ?? []).map((e) => e.toLowerCase()));
  if ((JSON.stringify(args).match(EMAIL) ?? []).some((e) => !asked.has(e.toLowerCase()))) {
    throw new Error("Tell me the exact email address to use");
  }
  const summary = String(plan.summary ?? "").slice(0, 300);
  const { data, error } = await db.from("composio_actions")
    .insert({ user_id: userId, toolkit, tool_slug: plan.tool_slug, arguments: args, summary })
    .select("id").single();
  if (error) throw new Error("Couldn't save that action");
  return { id: data.id as string, summary };
}

/** Run an action its owner just approved. The status change makes a second tap do nothing. */
export async function runAction(db: any, userId: string, actionId: string) {
  const { data: a } = await db.from("composio_actions").update({ status: "running" })
    .eq("id", actionId).eq("user_id", userId).eq("status", "pending")
    .gte("created_at", new Date(Date.now() - 86_400_000).toISOString())
    .select("tool_slug, arguments, toolkit").maybeSingle();
  if (!a) throw new Error("That action already ran or has expired");
  let ok = false;
  let result = "";
  try {
    const out = await composio(`/tools/execute/${encodeURIComponent(a.tool_slug)}`, {
      method: "POST", body: JSON.stringify({ user_id: userId, arguments: a.arguments }),
    });
    ok = out?.successful === true;
    result = ok ? JSON.stringify(out.data ?? {}).slice(0, 1500) : String(out?.error ?? "It didn't go through").slice(0, 300);
  } catch (e) {
    result = `${e instanceof Error ? e.message : e}. Check ${a.toolkit} before trying again.`;
  }
  await db.from("composio_actions").update({ status: ok ? "done" : "failed", result }).eq("id", actionId);
  return { ok, result };
}
