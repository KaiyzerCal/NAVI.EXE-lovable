// Era 1 after the opening: an endless loop fed by real quests, ended only when you call the reset.
export interface World {
  /** 0 to 100: how much static is in the room. */
  static: number;
  sparks: number;
  restored: number;
  wins: number;
  /** Rogue programs waiting at the door. */
  waiting: number;
  dex: string[];
  /** Short ids of finished quests already counted; null before the first look. */
  seen: string[] | null;
  lastDay: string;
  /** True once the static has reset this universe. */
  reset: boolean;
}

export const NEW_WORLD: World = { static: 40, sparks: 0, restored: 0, wins: 0, waiting: 1, dex: [], seen: null, lastDay: "", reset: false };

const clamp = (n: number) => Math.max(0, Math.min(100, n));
const short = (id: string) => id.slice(0, 8);

/** A new day lets more static and programs in. Being away is capped, never punished hard. */
export function newDay(w: World, today: string): World {
  if (w.lastDay === today) return w;
  if (!w.lastDay) return { ...w, lastDay: today };
  const days = Math.max(1, Math.min(3, Math.round((Date.parse(today) - Date.parse(w.lastDay)) / 86_400_000)));
  return { ...w, lastDay: today, static: clamp(w.static + 12 * days), waiting: Math.min(3, w.waiting + days) };
}

/** Each real quest finished pushes the static back and leaves a spark. */
export function countQuests(w: World, finishedIds: string[]): World {
  const ids = finishedIds.map(short);
  if (w.seen === null) return { ...w, seen: ids.slice(0, 1200) };
  const old = new Set(w.seen);
  const fresh = ids.filter((id) => !old.has(id));
  if (!fresh.length) return w;
  return {
    ...w,
    seen: [...fresh, ...w.seen].slice(0, 1200),
    sparks: w.sparks + fresh.length,
    static: clamp(w.static - 15 * fresh.length),
    // Real effort also draws a program out where you can settle it.
    waiting: Math.min(3, w.waiting + fresh.length),
  };
}

export function settle(w: World, rogue: string): World {
  return {
    ...w,
    wins: w.wins + 1,
    waiting: Math.max(0, w.waiting - 1),
    static: clamp(w.static - 10),
    sparks: w.sparks + 1,
    dex: w.dex.includes(rogue) ? w.dex : [...w.dex, rogue],
  };
}

export const restoreCost = (restored: number) => 2 + Math.min(restored, 8);

export function restore(w: World): World {
  const cost = restoreCost(w.restored);
  if (w.sparks < cost) return w;
  return { ...w, sparks: w.sparks - cost, restored: w.restored + 1, static: clamp(w.static - 10) };
}

export const RESET_NEEDS = { restored: 5, wins: 5 };
export const canReset = (w: World) => !w.reset && w.restored >= RESET_NEEDS.restored && w.wins >= RESET_NEEDS.wins;
