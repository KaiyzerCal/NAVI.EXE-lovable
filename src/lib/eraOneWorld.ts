import { Explore, NEW_EXPLORE } from "./eraOneMap";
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
  /** Cups of warm tea brewed for fights. */
  tea: number;
  /** Day the bot was last tuned for a spark. */
  tuned: string;
  /** Where you are in the digital world inside the computer. */
  explore: Explore;
  /** True once the static has reset this universe. */
  reset: boolean;
}

export const NEW_WORLD: World = { static: 40, sparks: 0, restored: 0, wins: 0, waiting: 1, dex: [], seen: null, lastDay: "", tea: 0, tuned: "", explore: NEW_EXPLORE, reset: false };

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

export const TEA_COST = 2;
export const brew = (w: World): World => (w.sparks >= TEA_COST && w.tea < 3 ? { ...w, sparks: w.sparks - TEA_COST, tea: w.tea + 1 } : w);
export const drink = (w: World): World => (w.tea > 0 ? { ...w, tea: w.tea - 1 } : w);
export const tune = (w: World, today: string): World => (w.tuned === today ? w : { ...w, tuned: today, sparks: w.sparks + 1 });

/** What each restoration brings back to the room, in order. */
export const ROOM_GIFTS = ["Fairy lights", "A second plant", "Warm rug glow", "Starry window light", "The posters shine", "Fireflies", "A sleeping cat", "Morning light"];

export function roomTrophies(w: World, streak: number): [string, boolean][] {
  return [
    ["First program settled", w.wins >= 1],
    ["Calm house: 20 settled", w.wins >= 20],
    ["Met all 4 kinds", w.dex.length >= 4],
    ["Home again: room 8", w.restored >= 8],
    ["Keeper: 7 day lantern", streak >= 7],
    ["Keeper: 30 day lantern", streak >= 30],
  ];
}

/** The rogue programs of the first universe, in the order of their pictures (foe1 to foe4). */
export const ERA_ONE_ROGUES = ["BLOT", "PLUGMOTH", "BITCRAB", "HUSHWISP"];
export const eraOneRogue = (roll: number) => ERA_ONE_ROGUES[Math.floor(roll * 4) % 4];
export const eraOneArt = (rogue: string) => `foe${ERA_ONE_ROGUES.indexOf(rogue) + 1}.webp`;
