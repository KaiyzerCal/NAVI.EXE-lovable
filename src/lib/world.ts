// The sea around your island: new lands open as you build, and settling them changes the town. Pure rules.
import { hallLevel, owned, Town, Wallet } from "./town";

export interface Land {
  id: string;
  name: string;
  about: string;
  /** Where it sits on the map, in percent. */
  x: number;
  y: number;
  color: string;
  /** What you must have built or done to reach it. */
  hall: number;
  from: string;
  camps?: number;
  harbor?: boolean;
  cost: Wallet;
  /** Crystals an hour from each outpost level. */
  yields: number;
}

export const HOME = "home";
export const MAX_OUTPOST = 3;
const land = (id: string, name: string, about: string, x: number, y: number, color: string, from: string, hall: number, crystals: number, essence: number, yields: number, extra: Partial<Land> = {}): Land =>
  ({ id, name, about, x, y, color, from, hall, cost: { crystals, essence }, yields, ...extra });

export const LANDS: Land[] = [
  land("shoals", "Driftwood Shoals", "A sandbar of old packets. Your first step off the island.", 30, 66, "#e8c97a", HOME, 2, 150, 20, 10),
  land("orchard", "Lantern Orchard", "Crystal fruit that glows at night.", 72, 68, "#86cf7a", HOME, 3, 260, 50, 16),
  land("reef", "Signal Reef", "Coral antennas, still listening.", 16, 42, "#5fd0d6", "shoals", 4, 400, 90, 22, { harbor: true }),
  land("mesa", "Copper Mesa", "Red cliffs full of old wiring.", 84, 42, "#d98a58", "orchard", 4, 450, 100, 26, { camps: 2 }),
  land("frost", "Coldstore Peaks", "Where deleted things are kept cool.", 28, 20, "#dbeafe", "reef", 5, 700, 180, 34),
  land("sky", "The Floating Cache", "An isle that never finished uploading.", 70, 18, "#c4b5fd", "mesa", 6, 900, 260, 42, { camps: 4 }),
  land("heart", "The Quiet Heart", "The first server. The Static began here.", 50, 5, "#f0abfc", "frost", 8, 1600, 500, 70, { camps: 7 }),
];

export const settled = (t: Town) => Object.keys(t.lands ?? {}).length;
export const outpost = (t: Town, id: string) => t.lands?.[id] ?? 0;

/** Why you cannot settle or grow a land yet, or null if you can. */
export function whyNot(t: Town, w: Wallet, id: string): string | null {
  const l = LANDS.find((q) => q.id === id)!;
  const level = outpost(t, id);
  if (level >= MAX_OUTPOST) return "Fully grown.";
  if (l.from !== HOME && !outpost(t, l.from)) return `Settle ${LANDS.find((q) => q.id === l.from)!.name} first.`;
  const hall = Math.min(10, l.hall + level);
  if (hallLevel(t) < hall) return `Needs Town Hall ${hall}.`;
  if (!level && l.harbor && !owned(t, "harbor")) return "Build a Harbor to sail this far.";
  if (!level && (t.camps ?? 0) < (l.camps ?? 0)) return `Destroy ${l.camps} Static camps to clear the way.`;
  const c = price(t, id);
  return w.crystals < c.crystals || w.essence < c.essence ? "Not enough yet." : null;
}
export const price = (t: Town, id: string): Wallet => {
  const { cost } = LANDS.find((q) => q.id === id)!;
  const step = outpost(t, id) + 1;
  return { crystals: cost.crystals * step, essence: cost.essence * step };
};

export function settle<S extends Wallet>(w: S, t: Town, id: string): [S, Town] {
  if (whyNot(t, w, id)) return [w, t];
  const c = price(t, id);
  return [{ ...w, crystals: w.crystals - c.crystals, essence: w.essence - c.essence }, { ...t, lands: { ...t.lands, [id]: outpost(t, id) + 1 } }];
}

/** Crystals an hour sent home by every outpost. */
export const trade = (t: Town) => LANDS.reduce((n, l) => n + outpost(t, l.id) * l.yields, 0);
