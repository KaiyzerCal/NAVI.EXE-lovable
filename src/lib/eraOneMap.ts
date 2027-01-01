// The digital world inside the Era 1 computer: a small top-down map walked one tile at a time.
// Pure helpers so they can be tested; Overworld.tsx draws it.
import type { Fight } from "./eraTwo";

/** # data tree, . path, " static grass, ~ stream, = bridge, H house, D home door,
 *  digits talk, I chip cache, R relay, G core gate, C core. */
export const MAP = [
  "####################",
  "########..C.########",
  "########....########",
  "#########GG#########",
  "#\"\"\"\"....9.....\"\"\"\"#",
  "#\"\"\"\"##.....##\"\"I\"##",
  "#.R..##.\"\"\"\"##....\"#",
  "#....##.\"\"\"\"##..##\"#",
  "###................#",
  "#\"\"\"\"\"##..##\"\"\"\"##\"#",
  "#\"\"I\"\"##..##\"\"R\"...#",
  "#\"\"\"\"\"....8....\"\"\"\"#",
  "~~~~~~~~~==~~~~~~~~#",
  "#....7...........\"\"#",
  "#.HHH..##..HHH.##\"\"#",
  "#.HHH..##..HHH.##\"\"#",
  "#..6...........5...#",
  "##########..########",
  "#\"\"\"\"\"##....##\"\"\"\"\"#",
  "#\"\"\"\"\"##.4..##\"\"R\"\"#",
  "#\"\"I\"\"........\"\"\"\"\"#",
  "#\"\"\"\"\"##....##\"\"\"\"\"#",
  "########....########",
  "#....3.........\"\"\"\"#",
  "#.HHH..##..##..\"\"I\"#",
  "#.HDH..##..##..\"\"\"\"#",
  "#.....2.......1....#",
  "####################",
];

export const WIDTH = 20;
export const HOME = { x: 3, y: 26 };

export const TALK: Record<string, string> = {
  "1": "SIGN: Route of Static. Programs hide in the speckled grass.",
  "2": "KID: Weaken a program, then SYNC it. A synced one will fight beside you.",
  "3": "SIGN: BOOTSTRAP. Your first address in here. Home is the door below.",
  "4": "OLD DAEMON: Three relays went dark. Wake all three and the Core will open.",
  "5": "GARDENER: Every real thing you finish out there drops a sync chip in your pocket.",
  "6": "SIGN: CACHE TOWN. Nothing is ever fully deleted here.",
  "7": "COURIER: The stream is old data. The bridge is the only way north.",
  "8": "SCOUT: The programs past here hit harder. Bring tea.",
  "9": "SIGN: CORE GATE. Opens when three relays are lit.",
};

export interface Explore {
  x: number;
  y: number;
  chips: number;
  /** Programs synced to you, in the order you got them. */
  caught: string[];
  met: string[];
  relays: string[];
  taken: string[];
  core: boolean;
}

export const NEW_EXPLORE: Explore = { ...HOME, chips: 3, caught: [], met: [], relays: [], taken: [], core: false };

export interface Program { name: string; art: 1 | 2 | 3 | 4; hue: number; zone: 1 | 2 | 3 }
export const PROGRAMS: Program[] = [
  { name: "BLOT", art: 1, hue: 0, zone: 1 },
  { name: "PLUGMOTH", art: 2, hue: 0, zone: 1 },
  { name: "SUNBLOT", art: 1, hue: 110, zone: 1 },
  { name: "BITCRAB", art: 3, hue: 0, zone: 2 },
  { name: "VOLTMOTH", art: 2, hue: 130, zone: 2 },
  { name: "HUSHWISP", art: 4, hue: 0, zone: 3 },
  { name: "MOSSCRAB", art: 3, hue: 120, zone: 3 },
  { name: "EMBERWISP", art: 4, hue: 100, zone: 3 },
];
export const program = (name: string) => PROGRAMS.find((p) => p.name === name) ?? PROGRAMS[0];

export const tileAt = (x: number, y: number) => MAP[y]?.[x] ?? "#";
/** The further north, the tougher. */
export const zoneAt = (y: number): 1 | 2 | 3 => (y >= 17 ? 1 : y >= 12 ? 2 : 3);
export const key = (x: number, y: number) => `${x},${y}`;

export function canWalk(e: Explore, x: number, y: number) {
  const t = tileAt(x, y);
  if (t === "G") return e.relays.length >= 3;
  return t === "." || t === '"' || t === "=" || t === "I" || t === "D";
}

export type Event =
  | { kind: "none" }
  | { kind: "wild"; name: string }
  | { kind: "relay"; name: string; id: string }
  | { kind: "core" }
  | { kind: "talk"; text: string }
  | { kind: "chips" }
  | { kind: "home" };

/** One step, or a bump into whatever is there. `roll` and `pick` are 0..1. */
export function step(e: Explore, dx: number, dy: number, roll: number, pick: number): { e: Explore; event: Event } {
  const x = e.x + dx;
  const y = e.y + dy;
  const t = tileAt(x, y);
  if (TALK[t]) return { e, event: { kind: "talk", text: TALK[t] } };
  if (t === "R") {
    const id = key(x, y);
    if (e.relays.includes(id)) return { e, event: { kind: "talk", text: "This relay is lit. It hums your name." } };
    const name = { 1: "PLUGMOTH", 2: "BITCRAB", 3: "HUSHWISP" }[zoneAt(y)];
    return { e, event: { kind: "relay", name, id } };
  }
  if (t === "C") {
    return { e, event: e.core ? { kind: "talk", text: "Past the Core, very far off, an island floats in clean light." } : { kind: "core" } };
  }
  if (!canWalk(e, x, y)) {
    return { e, event: t === "G" ? { kind: "talk", text: `The gate is shut. Relays lit: ${e.relays.length}/3.` } : { kind: "none" } };
  }
  const moved = { ...e, x, y };
  if (t === "D") return { e: { ...moved, ...HOME }, event: { kind: "home" } };
  if (t === "I" && !e.taken.includes(key(x, y))) {
    return { e: { ...moved, chips: e.chips + 2, taken: [...e.taken, key(x, y)] }, event: { kind: "chips" } };
  }
  if (t === '"' && roll < 0.14) {
    const pool = PROGRAMS.filter((p) => p.zone === zoneAt(y));
    const name = pool[Math.floor(pick * pool.length) % pool.length].name;
    return { e: { ...moved, met: moved.met.includes(name) ? moved.met : [...moved.met, name] }, event: { kind: "wild", name } };
  }
  return { e: moved, event: { kind: "none" } };
}

/** Try to sync a weakened program. The weaker it is, the better the chance; a miss costs you a hit. */
export function sync(f: Fight, roll: number): Fight {
  if (f.over) return f;
  if (roll < 0.95 - f.foe / f.maxFoe) return { ...f, over: "won", line: "SYNC complete. It is with you now." };
  const hp = Math.max(0, f.hp - f.foeAttack);
  return { ...f, hp, over: hp === 0 ? "lost" : null, line: `It slips the sync and hits you for ${f.foeAttack}.` };
}
