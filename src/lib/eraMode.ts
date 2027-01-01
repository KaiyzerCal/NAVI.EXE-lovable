// "Play this era as my Navi": the look follows you through the app and it opens on that world.
export type EraMode = 1 | 2 | null;
export const ERA_MODE_EVENT = "navi-era-mode";
const key = (userId: string) => `navi-era-mode-${userId}`;

export function eraMode(userId: string): EraMode {
  const v = localStorage.getItem(key(userId));
  return v === "1" ? 1 : v === "2" ? 2 : null;
}

export function setEraMode(userId: string, mode: EraMode) {
  if (mode) localStorage.setItem(key(userId), String(mode));
  else localStorage.removeItem(key(userId));
  window.dispatchEvent(new Event(ERA_MODE_EVENT));
}
