// The digital world inside the Era 1 computer: a small top-down map walked one tile at a time.
// Pure helpers so they can be tested; Overworld.tsx draws it.
import { gainXp, Kind, Mon, makeMon, SPECIES } from "./monsters";

/** # data tree, . path, " static grass, ~ stream, = bridge, H house, D home door,
 *  digits talk, I chip cache, R relay, T rival, M shop,
 *  G core gate, C core. */
export const MAP = [
  "####################",
  "########..C.########",
  "########....########",
  "#########GG#########",
  "#\"\"\"\"....9....T\"\"\"\"#",
  "#\"\"\"\"##.....##\"\"I\"##",
  "#.R..##.\"\"\"\"##....\"#",
  "#....##.\"\"\"\"##..##\"#",
  "###....T...........#",
  "#\"\"\"\"\"##..##\"\"\"\"##\"#",
  "#\"RI\"\"##..##\"\"R\"...#",
  "#\"\"\"\"\"....8....\"\"\"\"#",
  "~~~~~~~~~==~~~~~~~~#",
  "#....7..T........\"\"#",
  "#.HHH..6#..HHH.##\"\"#",
  "#.HHH..##..HHH.##\"\"#",
  "#...R........T.5.R.#",
  "##########..########",
  "#\"\"\"\"\"##....##\"\"\"\"\"#",
  "#\"R\"\"\"##.4..##\"\"R\"\"#",
  "#\"\"I\"\"....T...\"\"\"\"\"#",
  "#\"\"\"\"\"##T...##\"\"\"\"\"#",
  "########....########",
  "#M...3.........\"\"R\"#",
  "#.HHH..##..##..\"\"I\"#",
  "#.HDH..##..##..\"\"\"\"#",
  "#.....2.......1....#",
  "####################",
];

export const WIDTH = 20;
export const HOME = { x: 3, y: 26 };
export const RELAYS = 8;

export const TALK: Record<string, string> = {
  "1": "SIGN: Route of Static. Programs hide in the speckled grass.",
  "2": "KID: Weaken a program, then SYNC it. Your team can hold six.",
  "3": "SIGN: BOOTSTRAP. Your first address in here. Home is the door below, and it mends your team.",
  "4": "OLD DAEMON: Eight relays went dark. Wake them all and the Core will open.",
  "5": "GARDENER: Every real thing you finish out there trains your whole team and drops a sync chip.",
  "6": "SIGN: CACHE TOWN. Nothing is ever fully deleted here.",
  "7": "COURIER: Flame beats Growth, Growth beats Flow, Flow beats Flame. The others have their own quarrels.",
  "8": "SCOUT: The static comes out more at night.",
  "9": "SIGN: CORE GATE. Opens when all eight relays are lit.",
};

export interface Explore {
  x: number;
  y: number;
  chips: number;
  /** The six that travel with you; the first leads. */
  team: Mon[];
  box: Mon[];
  met: string[];
  relays: string[];
  beaten: string[];
  taken: string[];
  core: boolean;
}

export const NEW_EXPLORE: Explore = { ...HOME, chips: 5, team: [], box: [], met: [], relays: [], beaten: [], taken: [], core: false };

/** Fill in anything an older save did not have. */
export function explorer(e?: Partial<Explore>): Explore {
  const full = { ...NEW_EXPLORE, ...e };
  return { ...full, team: full.team.filter((m) => SPECIES[m.species]) };
}

export interface Rival { title: string; team: [string, number][]; line: string }
/** Keyed by where they stand. Easiest first. */
export const LEADERS: Record<string, Rival & { badge: string }> = {
  "17,23": { title: "Keeper Wren", badge: "Boot", line: "The first relay is mine to mind.", team: [["PIXPUP", 6], ["BLIPIX", 6], ["PIXPUP", 8]] },
  "2,19": { title: "Keeper Moss", badge: "Root", line: "Slow roots hold.", team: [["NODLING", 12], ["BLIPIX", 12], ["BRAMBIT", 15]] },
  "16,19": { title: "Keeper Brine", badge: "Tide", line: "Everything washes out.", team: [["DRIPPET", 17], ["PIXPUP", 17], ["TIDALISK", 20]] },
  "4,16": { title: "Keeper Volta", badge: "Signal", line: "Can you keep up?", team: [["BLIPIX", 20], ["PLUGMOTH", 22], ["PLUGMOTH", 24]] },
  "17,16": { title: "Keeper Ash", badge: "Ember", line: "I burn the old logs.", team: [["CINDLET", 23], ["HOUNDBYTE", 25], ["CINDERAK", 28]] },
  "14,10": { title: "Keeper Index", badge: "Cipher", line: "I have your record here.", team: [["BITCRAB", 27], ["BYTEPINCER", 29], ["BYTEPINCER", 32]] },
  "2,10": { title: "Keeper Hush", badge: "Veil", line: "Quiet, now.", team: [["HUSHWISP", 30], ["SMEARGE", 32], ["DREADVEIL", 35]] },
  "2,6": { title: "Keeper Null", badge: "Last", line: "Nothing gets past the last relay.", team: [["DREADVEIL", 35], ["NULLGRIN", 38], ["KERNELOTH", 40]] },
};
export const RIVALS: Record<string, Rival> = {
  "8,21": { title: "Rookie Dot", line: "I just got my first program!", team: [["CINDLET", 5]] },
  "10,20": { title: "Lurker Sam", line: "I was watching from the grass.", team: [["BLOT", 7], ["BLIPIX", 7]] },
  "8,13": { title: "Courier Pax", line: "Special delivery: a beating.", team: [["PIXPUP", 13], ["BLIPIX", 13]] },
  "13,16": { title: "Crawler Ines", line: "My crabs index everything.", team: [["BITCRAB", 16], ["BITCRAB", 17]] },
  "7,8": { title: "Night Owl Rho", line: "The dark is where I train.", team: [["HUSHWISP", 23], ["SMEARGE", 23]] },
  "14,4": { title: "Veteran Kade", line: "Nobody reaches the Core.", team: [["HOUNDBYTE", 28], ["CINDERAK", 29], ["TIDALISK", 29]] },
};
export const WARDEN: Rival = {
  title: "The Warden",
  line: "This universe is mine to close.",
  team: [["WARDOG", 39], ["ABYSSERA", 40], ["ELDERROOT", 40], ["AERIALIS", 41], ["PYRELORD", 41], ["VOIDREGENT", 43]],
};
export const rivalTeam = (r: Rival) => r.team.map(([species, level]) => makeMon(species, level));

const WILD: Record<1 | 2 | 3, { day: string[]; night: string[]; levels: [number, number] }> = {
  1: { day: ["PIXPUP", "BLIPIX", "NODLING", "CINDLET", "DRIPPET"], night: ["BLOT", "HUSHWISP", "BLIPIX"], levels: [3, 7] },
  2: { day: ["BITCRAB", "PLUGMOTH", "BRAMBIT", "PIXPUP", "CINDLET"], night: ["BLOT", "HUSHWISP", "SMEARGE", "BITCRAB"], levels: [11, 18] },
  3: { day: ["BYTEPINCER", "HOUNDBYTE", "TIDALISK", "CINDERAK", "BRAMBIT"], night: ["SMEARGE", "DREADVEIL", "HUSHWISP"], levels: [21, 29] },
};
export const isNight = (hour: number) => hour >= 19 || hour < 6;

export const tileAt = (x: number, y: number) => MAP[y]?.[x] ?? "#";
/** The further north, the tougher. */
export const zoneAt = (y: number): 1 | 2 | 3 => (y >= 17 ? 1 : y >= 12 ? 2 : 3);
export const key = (x: number, y: number) => `${x},${y}`;

export function canWalk(e: Explore, x: number, y: number) {
  const t = tileAt(x, y);
  if (t === "G") return e.relays.length >= RELAYS;
  return t === "." || t === '"' || t === "=" || t === "I" || t === "D";
}

export type Event =
  | { kind: "none" }
  | { kind: "wild"; species: string; level: number }
  | { kind: "relay"; id: string }
  | { kind: "rival"; id: string }
  | { kind: "core" }
  | { kind: "shop" }
  | { kind: "talk"; text: string }
  | { kind: "chips" }
  | { kind: "home" };

/** One step, or a bump into whatever is there. `roll` and `pick` are 0..1. */
export function step(e: Explore, dx: number, dy: number, roll: number, pick: number, night = false): { e: Explore; event: Event } {
  const x = e.x + dx;
  const y = e.y + dy;
  const t = tileAt(x, y);
  const id = key(x, y);
  if (TALK[t]) return { e, event: { kind: "talk", text: TALK[t] } };
  if (t === "R") return { e, event: e.relays.includes(id) ? { kind: "talk", text: "This relay is lit. It hums your name." } : { kind: "relay", id } };
  if (t === "T") return { e, event: e.beaten.includes(id) ? { kind: "talk", text: `${RIVALS[id].title}: You got me fair and square.` } : { kind: "rival", id } };
  if (t === "M") return { e, event: { kind: "shop" } };
  if (t === "C") return { e, event: e.core ? { kind: "talk", text: "Past the Core, very far off, an island floats in clean light." } : { kind: "core" } };
  if (!canWalk(e, x, y)) {
    return { e, event: t === "G" ? { kind: "talk", text: `The gate is shut. Relays lit: ${e.relays.length}/${RELAYS}.` } : { kind: "none" } };
  }
  const moved = { ...e, x, y };
  if (t === "D") return { e: { ...moved, ...HOME }, event: { kind: "home" } };
  if (t === "I" && !e.taken.includes(id)) return { e: { ...moved, chips: e.chips + 2, taken: [...e.taken, id] }, event: { kind: "chips" } };
  if (t === '"' && roll < 0.14) {
    const area = WILD[zoneAt(y)];
    const pool = night ? area.night : area.day;
    const species = pool[Math.floor(pick * pool.length) % pool.length];
    const [lo, hi] = area.levels;
    const level = lo + Math.floor((roll / 0.14) * (hi - lo + 1));
    return { e: { ...moved, met: moved.met.includes(species) ? moved.met : [...moved.met, species] }, event: { kind: "wild", species, level } };
  }
  return { e: moved, event: { kind: "none" } };
}

/** A new program joins the team, or waits in the box when the team is full. */
export function adopt(e: Explore, m: Mon): Explore {
  const met = e.met.includes(m.species) ? e.met : [...e.met, m.species];
  return e.team.length < 6 ? { ...e, team: [...e.team, m], met } : { ...e, box: [...e.box, m], met };
}

/** A finished real quest trains the whole team and drops a chip. */
export function rewardQuest(e: Explore): Explore {
  const bonus = 20 + (e.team[0]?.level ?? 0) * 4;
  return { ...e, chips: e.chips + 1, team: e.team.map((m) => gainXp(m, bonus).mon) };
}
