// A daily AI allowance per person, by plan. Calls made by the server's own jobs have no user and pass.
import { getAuthedUser, serviceClient } from "./auth.ts";

export async function aiLimit(req: Request, fn: string, cors: Record<string, string>): Promise<Response | null> {
  try {
    const user = await getAuthedUser(req);
    if (!user) return null; // the function's own sign-in check decides what happens next
    const { data, error } = await serviceClient().rpc("use_ai", { p_user: user.id, p_fn: fn });
    if (error || data !== false) return null; // never block someone because counting failed
    return new Response(JSON.stringify({ error: "You've reached today's limit for Navi's AI. It resets tomorrow." }),
      { status: 429, headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("[ai-gate]", e instanceof Error ? e.message : e);
    return null;
  }
}
