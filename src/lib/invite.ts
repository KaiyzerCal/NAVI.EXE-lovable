/** The address people can open anywhere; the phone app's own origin is not shareable. */
export const WEB_URL = "https://mavislitenavi.lovable.app";

const KEY = "navi_invited_by";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const inviteLink = (userId: string) => `${WEB_URL}/?invite=${userId}`;

/** Remember who invited this visitor until they have an account. */
export function captureInvite(search = window.location.search) {
  const id = new URLSearchParams(search).get("invite");
  if (id && UUID.test(id)) localStorage.setItem(KEY, id);
}

export function pendingInvite(metadata?: Record<string, unknown>): string | null {
  const id = String(localStorage.getItem(KEY) ?? metadata?.invited_by ?? "");
  return UUID.test(id) ? id : null;
}

export const clearInvite = () => localStorage.removeItem(KEY);
