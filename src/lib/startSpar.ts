import { supabase } from "@/integrations/supabase/client";

/** Sends a spar challenge. Returns an error message, or null when it was sent. */
export async function startSpar(opponent: string, hours: number): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke("navi-spar", { body: { opponent, hours } });
  if (!error) return data?.error ?? null;
  const body = await (error as any).context?.json?.().catch(() => null);
  return body?.error ?? "Couldn't send the challenge. Try again.";
}
