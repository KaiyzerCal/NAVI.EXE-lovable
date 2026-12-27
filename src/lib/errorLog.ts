// Crashes and unhandled errors are saved to the app's own database, so problems show up
// in the admin view without anyone having to report them.
import { supabase } from "@/integrations/supabase/client";

const seen = new Set<string>();

/** Links can carry tokens, so anything after a ? or # is dropped before saving. */
export const scrub = (text: string) => text.replace(/(https?:\/\/[^\s?#)]+)[?#][^\s)]*/g, "$1").slice(0, 2000);

export function logError(error: unknown) {
  const e = error as { message?: string; stack?: string } | string | null;
  const message = scrub(String((typeof e === "string" ? e : e?.message) ?? "Unknown error")).slice(0, 500);
  if (seen.has(message) || seen.size >= 10) return;
  seen.add(message);
  (supabase as any).rpc("log_client_error", {
    p_message: message,
    p_stack: typeof e === "object" && e?.stack ? scrub(e.stack) : null,
    p_path: window.location.pathname,
  }).then(() => {}, () => {});
}

export function watchErrors() {
  if (!import.meta.env.PROD) return;
  window.addEventListener("error", (ev) => ev.error && logError(ev.error));
  window.addEventListener("unhandledrejection", (ev) => logError(ev.reason));
}
