import { supabase } from "@/integrations/supabase/client";

/** Calls an Elite ability and returns the server's own words when it refuses. */
export async function elite(action: string, body: Record<string, unknown> = {}): Promise<{ error?: string; [k: string]: unknown }> {
  const { data, error } = await supabase.functions.invoke("navi-elite", { body: { action, ...body } });
  if (!error) return data ?? {};
  const detail = await (error as any).context?.json?.().catch(() => null);
  return { error: detail?.error ?? "Try again in a minute." };
}
