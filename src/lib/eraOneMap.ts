// The digital world inside the Era 1 computer: towns, routes, caves and towers joined edge to edge,
// walked one tile at a time. Pure helpers so they can be tested; Overworld.tsx draws it.
import { makeMon } from "./monsters";

/** # wall, . path, " static grass, ~ stream, = bridge, H house, D mender door,
 *  digits talk, I cache, R relay keeper, T rival, M shop, Z legend, G shut gate, C core. */
export type Theme = "town" | "route" | "forest" | "cave" | "water" | "tower" | "summit" | "deep";
export type Dir = "n" | "s" | "e" | "w";
export interface Rival { title: string; team: [string, number][]; line: string }
export interface Wild { day: string[]; night: string[]; levels: [number, number] }
export interface Area {
  id: string;
  name: string;
  theme: Theme;
  exits: Partial<Record<Dir, string>>;
  /** Badges needed to get in. */
  need?: number;
  /** Only open after the Core. */
  post?: boolean;
  wild?: Wild;
  leader?: Rival & { badge: string };
  rivals?: Rival[];
  talk?: string[];
  shop?: boolean;
  mender?: boolean;
  caches?: number;
  legend?: [string, number];
  core?: boolean;
  /** Said the first time you arrive. */
  arrive: string;
}

const wild = (lo: number, hi: number, day: string[], night: string[] = day): Wild => ({ day, night, levels: [lo, hi] });
const r = (title: string, line: string, ...team: [string, number][]): Rival => ({ title, line, team });
const keeper = (title: string, badge: string, line: string, ...team: [string, number][]) => ({ ...r(title, line, ...team), badge });

const LIST: Area[] = [
  { id: "boot", name: "Bootstrap", theme: "town", exits: { n: "r1", e: "deep" }, mender: true,
    arrive: "BOOTSTRAP. Your first address in here. The door with the light mends your Navi.",
    talk: ["SIGN: BOOTSTRAP. Route One lies north.", "OLD DAEMON: Eight relays went dark, and the Null Syndicate is why. Wake them all and the Core opens.", "KID: Weaken a program, then SYNC it. Your Navi can wear what it syncs."] },
  { id: "r1", name: "Route One", theme: "route", exits: { s: "boot", n: "loop" }, caches: 2,
    arrive: "ROUTE ONE. Programs hide in the speckled grass.",
    wild: wild(3, 6, ["PIXPUP", "BLIPIX", "NODLING", "MUNCHUNK", "CHIRPIT"], ["BLOT", "FUZZLE", "BLIPIX"]),
    rivals: [r("Cache, your rival", "Wait! I got my Navi the same day. Let's see!", ["CINDLET", 4])],
    talk: ["GARDENER: Every real thing you finish out there trains your Navi and drops a sync chip."] },
  { id: "loop", name: "Loop Town", theme: "town", exits: { s: "r1", n: "moss" }, mender: true, shop: true,
    arrive: "LOOP TOWN, where every street leads back round. Keeper Wren minds the first relay.",
    leader: keeper("Keeper Wren", "Boot", "The first relay is mine to mind.", ["PIXPUP", 5], ["BLIPIX", 6]),
    talk: ["COURIER: Flame beats Growth, Growth beats Flow, Flow beats Flame. The others have their own quarrels.", "SIGN: Mossgrove is north. Bring tea."] },
  { id: "moss", name: "Mossgrove", theme: "forest", exits: { s: "loop", n: "root" }, caches: 2,
    arrive: "MOSSGROVE. Old files turned to trees. It is very quiet.",
    wild: wild(6, 10, ["SEEDIX", "NODLING", "BYTEMITE", "PIXPUP", "CHIRPIT"], ["HUSHWISP", "FUZZLE", "SEEDIX"]),
    rivals: [r("Lurker Sam", "I was watching from the leaves.", ["BLOT", 7]), r("Bug Catcher Lil", "Mine bites!", ["BYTEMITE", 7], ["SEEDIX", 8])] },
  { id: "root", name: "Root Village", theme: "town", exits: { s: "moss", n: "cave", w: "depths" }, mender: true, shop: true,
    arrive: "ROOT VILLAGE. The houses grow out of the directory itself.",
    leader: keeper("Keeper Moss", "Root", "Slow roots hold.", ["NODLING", 9], ["BRAMBIT", 11]),
    talk: ["ELDER: Something very old sleeps in the Depths, west of here. Come back with three badges.", "KID: The static comes out more at night."] },
  { id: "depths", name: "The Depths", theme: "cave", exits: { e: "root" }, need: 3, caches: 3, legend: ["ORIGINODE", 30],
    arrive: "THE DEPTHS. The first line of code was written down here.",
    wild: wild(14, 19, ["BITCRAB", "STACKBUG", "SMEARGE", "BYTEMITE"], ["DREADVEIL", "SMEARGE", "STACKBUG"]) },
  { id: "cave", name: "Crystal Cave", theme: "cave", exits: { s: "root", n: "tide" }, need: 2, caches: 3,
    arrive: "CRYSTAL CAVE. Your Navi's light bounces off every wall.",
    wild: wild(10, 14, ["BITCRAB", "BYTEMITE", "SOOTLING", "CINDLET"], ["BLOT", "HUSHWISP", "FUZZLE"]),
    rivals: [r("Crawler Ines", "My crabs index everything.", ["BITCRAB", 12]), r("Cache, your rival", "Two badges already? Me too.", ["CINDERAK", 14], ["CHIRPIT", 12])] },
  { id: "tide", name: "Tide Harbor", theme: "town", exits: { s: "cave", e: "cable" }, mender: true, shop: true,
    arrive: "TIDE HARBOR. Data rolls in and out with a sound like surf.",
    leader: keeper("Keeper Brine", "Tide", "Everything washes out.", ["DRIPPET", 13], ["BUBBIT", 14], ["TIDALISK", 15]),
    talk: ["SAILOR: The cable bridge goes to Volt City. Grunts in black have been loitering on it."] },
  { id: "cable", name: "Cable Bridge", theme: "water", exits: { w: "tide", e: "volt", s: "reef" }, need: 3, caches: 1,
    arrive: "CABLE BRIDGE. The stream below is everyone's messages going by.",
    wild: wild(14, 18, ["DRIPPET", "BUBBIT", "SURGEEL", "CHIRPIT"], ["SURGEEL", "HUSHWISP"]),
    rivals: [r("Null Grunt", "This bridge belongs to the Syndicate.", ["BLOT", 15], ["FUZZLE", 16]), r("Fisher Odo", "Caught these myself.", ["BUBBIT", 16], ["SURGEEL", 18])] },
  { id: "reef", name: "Signal Reef", theme: "water", exits: { n: "cable" }, need: 5, caches: 2, legend: ["AURORUNE", 34],
    arrive: "SIGNAL REEF. Lights move under the water, singing.",
    wild: wild(22, 27, ["SURGEEL", "TIDALISK", "RELAYRA", "AERIALIS"]) },
  { id: "volt", name: "Volt City", theme: "town", exits: { w: "cable", n: "tower1", e: "ember" }, mender: true, shop: true,
    arrive: "VOLT CITY. Every window is a screen. The Static Tower looms to the north.",
    leader: keeper("Keeper Volta", "Signal", "Can you keep up?", ["BLIPIX", 16], ["CHIRPIT", 17], ["PLUGMOTH", 19]),
    talk: ["MAYOR: The Syndicate took our tower and they are feeding the Static from it. Ember Town is east."] },
  { id: "tower1", name: "Static Tower", theme: "tower", exits: { s: "volt", n: "tower2" }, need: 4, caches: 2,
    arrive: "STATIC TOWER. The Syndicate's hum is in the walls.",
    wild: wild(17, 21, ["FUZZLE", "BLOT", "STACKBUG", "PLUGMOTH"]),
    rivals: [r("Null Grunt", "Nobody goes up!", ["FUZZLE", 18], ["BITCRAB", 18]), r("Null Grunt", "The Director is busy.", ["GLITCHAT", 21])] },
  { id: "tower2", name: "Tower Crown", theme: "tower", exits: { s: "tower1" }, need: 4, caches: 3,
    arrive: "TOWER CROWN. A figure in a black coat is pouring noise into the sky.",
    rivals: [r("Director Vex", "Every universe ends. I am only helping this one along.", ["SMEARGE", 22], ["BYTEPINCER", 23], ["GLITCHAT", 24])],
    talk: ["TERMINAL: The Syndicate's plan is to open the Core and let the Static through. They need all eight relays dark."] },
  { id: "ember", name: "Ember Town", theme: "town", exits: { w: "volt", n: "archive" }, mender: true, shop: true,
    arrive: "EMBER TOWN. Warm logs, warm windows, and a Keeper with a temper.",
    leader: keeper("Keeper Ash", "Ember", "I burn the old logs.", ["SOOTLING", 20], ["EMBERHOUND", 22], ["CINDERAK", 23]) },
  { id: "archive", name: "Archive City", theme: "town", exits: { s: "ember", w: "marsh" }, need: 5, mender: true, shop: true,
    arrive: "ARCHIVE CITY. Nothing is ever fully deleted here.",
    leader: keeper("Keeper Index", "Cipher", "I have your record here.", ["BITCRAB", 24], ["STACKBUG", 25], ["BYTEPINCER", 27]),
    rivals: [r("Cache, your rival", "I saw the tower. I'm getting stronger whether you like it or not.", ["CINDERAK", 26], ["RELAYRA", 25], ["THORNBACK", 25])] },
  { id: "marsh", name: "Veil Marsh", theme: "route", exits: { e: "archive", w: "hush" }, need: 6, caches: 3,
    arrive: "VEIL MARSH. The fog is made of half-loaded things.",
    wild: wild(24, 29, ["HOUNDBYTE", "BRAMBIT", "THORNBACK", "CACHEBEAR", "RELAYRA"], ["DREADVEIL", "GLITCHAT", "SMEARGE"]),
    rivals: [r("Night Owl Rho", "The dark is where I train.", ["HUSHWISP", 25], ["DREADVEIL", 27]), r("Null Grunt", "The Director will remember you.", ["GLITCHAT", 26], ["SMEARGE", 27])] },
  { id: "hush", name: "Hush Hollow", theme: "town", exits: { e: "marsh", n: "summit" }, mender: true, shop: true,
    arrive: "HUSH HOLLOW. Nobody here speaks above a whisper.",
    leader: keeper("Keeper Hush", "Veil", "Quiet, now.", ["FUZZLE", 27], ["SMEARGE", 29], ["DREADVEIL", 31]) },
  { id: "summit", name: "Null Summit", theme: "summit", exits: { s: "hush", n: "victory", w: "vault" }, need: 7, mender: true, caches: 2,
    arrive: "NULL SUMMIT. The top of the map, or so the map says.",
    leader: keeper("Keeper Null", "Last", "Nothing gets past the last relay.", ["GLITCHAT", 30], ["NULLGRIN", 31], ["KERNELOTH", 33]),
    wild: wild(29, 33, ["WARDOG", "ARCHIVORE", "CANOPLEX", "AERIALIS"], ["NULLGRIN", "HAVOCODE"]) },
  { id: "vault", name: "Obsidian Vault", theme: "cave", exits: { e: "summit" }, need: 8, caches: 3, legend: ["OBSIDRIX", 40],
    arrive: "OBSIDIAN VAULT. The Static itself left something behind.",
    wild: wild(32, 37, ["HAVOCODE", "NULLGRIN", "DREADVEIL"]) },
  { id: "victory", name: "The Last Road", theme: "summit", exits: { s: "summit", n: "core" }, need: 8, caches: 2,
    arrive: "THE LAST ROAD. Four Wardens' Hands stand between you and the Core.",
    wild: wild(32, 36, ["MAELSTRAX", "FURNACOR", "SKYWAVE", "VAULTUSK", "ARCHIVORE"]),
    rivals: [
      r("Hand of Flame, Ignis", "First of four.", ["FURNACOR", 33], ["PYRELORD", 34]),
      r("Hand of Tide, Marin", "Second of four.", ["MAELSTRAX", 34], ["ABYSSERA", 35]),
      r("Hand of Root, Sylva", "Third of four.", ["CANOPLEX", 35], ["ELDERROOT", 36]),
      r("Hand of Noise, Quill", "Last of four.", ["HAVOCODE", 36], ["VOIDREGENT", 37]),
    ] },
  { id: "core", name: "The Core", theme: "tower", exits: { s: "victory" }, need: 8, mender: true, core: true,
    arrive: "THE CORE. Cache is already here, and so is the Warden.",
    rivals: [r("Champion Cache", "I made it first. One last time, for the title.", ["CINDERAK", 36], ["SKYWAVE", 36], ["CANOPLEX", 36], ["PYRELORD", 38])] },
  { id: "deep", name: "The Deep Net", theme: "deep", exits: { w: "boot" }, post: true, caches: 3,
    arrive: "THE DEEP NET. Past the end of the story, there is always more Net.",
    wild: wild(38, 50, ["WARDOG", "PYRELORD", "ABYSSERA", "ELDERROOT", "AERIALIS", "KERNELOTH", "VAULTUSK", "SKYWAVE"], ["VOIDREGENT", "NULLGRIN", "HAVOCODE", "MAELSTRAX"]),
    rivals: [r("Echo of the Warden", "You again. Good.", ["ABYSSERA", 46], ["PYRELORD", 47], ["VOIDREGENT", 48])] },
];

export const AREAS: Record<string, Area> = Object.fromEntries(LIST.map((a) => [a.id, a]));
export const START = "boot";
export const RELAYS = LIST.filter((a) => a.leader).length;
export const CHAMPION = "core:0";
export const WARDEN: Rival = r("The Warden", "This universe is mine to close.", ["ABYSSERA", 38], ["PYRELORD", 39], ["VOIDREGENT", 40]);
export const rivalTeam = (t: Rival) => t.team.map(([species, level]) => makeMon(species, level));
/** Relay keepers are known by their area; other rivals by area and number. */
export const rivalAt = (id: string): Rival => {
  const [area, n] = id.split(":");
  return n === undefined ? AREAS[area].leader! : AREAS[area].rivals![Number(n)];
};

export const WIDTH = 15;
export const HEIGHT = 15;
const MID = 7;
/** Beside the cross of paths, so nothing ever blocks the way through. */
const SPOTS: [number, number][] = [[5, 5], [9, 5], [5, 9], [9, 9], [6, 3], [8, 3], [6, 11], [8, 11], [3, 6], [11, 6], [3, 8], [11, 8]];
const HOUSES: [number, number][] = [[2, 2], [10, 2], [2, 11], [10, 11]];
export const MENDER_DOOR = { x: 3, y: 3 };

const noise = (seed: string, x: number, y: number) => {
  let h = 2166136261;
  for (const c of `${seed}:${x}:${y}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
};

function generate(a: Area): string[] {
  const g: string[][] = Array.from({ length: HEIGHT }, (_, y) => Array.from({ length: WIDTH }, (_, x) => (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1 ? "#" : ".")));
  const way = a.theme === "water" ? "=" : ".";
  for (let y = 1; y < HEIGHT - 1; y++) for (let x = 1; x < WIDTH - 1; x++) {
    const n = noise(a.id, x, y);
    const patch = noise(a.id, x >> 2, y >> 2);
    if (a.theme === "town") g[y][x] = n < 0.06 ? "#" : ".";
    else if (a.theme === "route") g[y][x] = patch < 0.55 ? '"' : n < 0.18 ? "#" : ".";
    else if (a.theme === "forest") g[y][x] = n < 0.28 ? "#" : patch < 0.65 ? '"' : ".";
    else if (a.theme === "cave") g[y][x] = n < 0.3 ? "#" : '"';
    else if (a.theme === "water") g[y][x] = patch < 0.35 && n < 0.8 ? '"' : "~";
    else if (a.theme === "tower") g[y][x] = (x % 4 === 2 && y % 3 !== 0) ? "#" : n < 0.35 && a.wild ? '"' : ".";
    else g[y][x] = n < 0.12 ? "#" : patch < 0.5 ? '"' : ".";
  }
  // A plaza in the middle and a cross of paths to every side.
  for (let y = 5; y <= 9; y++) for (let x = 5; x <= 9; x++) g[y][x] = way;
  for (let i = 2; i <= 12; i++) { g[MID][i] = way; g[i][MID] = way; }
  const exits: Record<Dir, [number, number][]> = {
    n: [[MID, 0], [MID, 1]], s: [[MID, HEIGHT - 1], [MID, HEIGHT - 2]], w: [[0, MID], [1, MID]], e: [[WIDTH - 1, MID], [WIDTH - 2, MID]],
  };
  for (const d of Object.keys(a.exits) as Dir[]) for (const [x, y] of exits[d]) g[y][x] = way;

  let spot = 0;
  const put = (c: string) => {
    const [x, y] = SPOTS[spot++];
    g[y][x] = c;
    // Somewhere to stand next to it.
    const nx = x === 3 || x === 11 ? x : x + Math.sign(MID - x);
    const ny = x === 3 || x === 11 ? MID : y;
    if (g[ny][nx] !== way) g[ny][nx] = way;
  };
  if (a.leader) put("R");
  if (a.shop) put("M");
  (a.rivals ?? []).forEach(() => put("T"));
  (a.talk ?? []).forEach((_, i) => put(String(i + 1)));
  if (a.legend) put("Z");
  if (a.core) put("C");
  for (let i = 0; i < (a.caches ?? 0); i++) put("I");

  if (a.theme === "town") for (const [hx, hy] of HOUSES) {
    for (let y = hy; y < hy + 2; y++) for (let x = hx; x < hx + 3; x++) if (g[y][x] === "." || g[y][x] === "#") g[y][x] = "H";
  }
  if (a.mender) {
    g[MENDER_DOOR.y - 1][MENDER_DOOR.x - 1] = "H"; g[MENDER_DOOR.y - 1][MENDER_DOOR.x] = "H"; g[MENDER_DOOR.y - 1][MENDER_DOOR.x + 1] = "H";
    g[MENDER_DOOR.y][MENDER_DOOR.x] = "D";
    for (let x = MENDER_DOOR.x; x <= MID; x++) g[MENDER_DOOR.y + 1][x] = way;
    for (let y = MENDER_DOOR.y + 1; y <= 5; y++) g[y][MID] = way;
  }
  return g.map((row) => row.join(""));
}

export const MAPS: Record<string, string[]> = Object.fromEntries(LIST.map((a) => [a.id, generate(a)]));

export interface Explore {
  area: string;
  x: number;
  y: number;
  chips: number;
  /** Health carries between fights until you are mended. */
  hp: number | null;
  met: string[];
  relays: string[];
  beaten: string[];
  taken: string[];
  core: boolean;
  visited: string[];
  /** Where you wake up after a loss. */
  rest: string;
  /** Steps left with wild programs held off. */
  jam: number;
}

const centre = { x: MID, y: MID };
export const NEW_EXPLORE: Explore = { area: START, ...centre, chips: 5, hp: null, met: [], relays: [], beaten: [], taken: [], core: false, visited: [START], rest: START, jam: 0 };

const ORDER = LIST.filter((a) => a.leader).map((a) => a.id);
/** Fill in anything an older save did not have. Badges from the smaller world carry over, easiest first. */
export function explorer(e?: Partial<Explore>): Explore {
  if (e && !e.area) {
    const relays = ORDER.slice(0, e.relays?.length ?? 0);
    return { ...NEW_EXPLORE, chips: e.chips ?? 5, met: e.met ?? [], relays, core: !!e.core };
  }
  return { ...NEW_EXPLORE, ...e };
}

export const isNight = (hour: number) => hour >= 19 || hour < 6;
export const tileAt = (area: string, x: number, y: number) => MAPS[area]?.[y]?.[x] ?? "#";
export const key = (area: string, x: number, y: number) => `${area}:${x},${y}`;

export function canEnter(e: Explore, id: string): string | null {
  const a = AREAS[id];
  if (a.post && !e.core) return "A wall of light. It opens to whoever has taken the Core.";
  if (a.need && e.relays.length < a.need) return `A gate. It wants ${a.need} badges; you have ${e.relays.length}.`;
  if (id === "ember" && !e.beaten.includes("tower2:0")) return "Static walls off the road. Someone at the top of the tower is doing this.";
  if (id === "core" && [0, 1, 2, 3].some((n) => !e.beaten.includes(`victory:${n}`))) return "The door of the Core opens when all four Hands are beaten.";
  return null;
}

/** Rivals stand in the order they are listed. */
export const whoAt = (area: string, x: number, y: number) =>
  `${area}:${SPOTS.filter(([sx, sy]) => tileAt(area, sx, sy) === "T").findIndex(([sx, sy]) => sx === x && sy === y)}`;

export type Event =
  | { kind: "none" }
  | { kind: "wild"; species: string; level: number }
  | { kind: "relay"; id: string }
  | { kind: "rival"; id: string }
  | { kind: "legend"; id: string; species: string; level: number }
  | { kind: "core" }
  | { kind: "shop" }
  | { kind: "talk"; text: string }
  | { kind: "chips"; tea: boolean }
  | { kind: "mend" }
  | { kind: "area"; first: boolean };

const ACROSS: Record<Dir, { x: number; y: number }> = { n: { x: MID, y: HEIGHT - 2 }, s: { x: MID, y: 1 }, w: { x: WIDTH - 2, y: MID }, e: { x: 1, y: MID } };

/** Fly to a town you have been to. */
export const fly = (e: Explore, id: string): Explore => (AREAS[id]?.mender && e.visited.includes(id) ? { ...e, area: id, ...centre } : e);

/** One step, or a bump into whatever is there. `roll` and `pick` are 0..1. */
export function step(e: Explore, dx: number, dy: number, roll: number, pick: number, night = false): { e: Explore; event: Event } {
  const a = AREAS[e.area];
  const x = e.x + dx;
  const y = e.y + dy;
  const t = tileAt(e.area, x, y);
  const id = key(e.area, x, y);
  if (/[1-9]/.test(t)) return { e, event: { kind: "talk", text: a.talk![Number(t) - 1] } };
  if (t === "R") return { e, event: e.relays.includes(a.id) ? { kind: "talk", text: `${a.leader!.title}: The relay is lit. It hums your name.` } : { kind: "relay", id: a.id } };
  if (t === "T") {
    const who = whoAt(a.id, x, y);
    const n = Number(who.split(":")[1]);
    return { e, event: e.beaten.includes(who) ? { kind: "talk", text: `${a.rivals![n].title}: You got me fair and square.` } : { kind: "rival", id: who } };
  }
  if (t === "M") return { e, event: { kind: "shop" } };
  if (t === "Z") return { e, event: e.taken.includes(id) ? { kind: "talk", text: "Only an empty glow is left." } : { kind: "legend", id, species: a.legend![0], level: a.legend![1] } };
  if (t === "C") {
    if (e.core) return { e, event: { kind: "talk", text: "Past the Core, very far off, an island floats in clean light." } };
    return { e, event: e.beaten.includes(CHAMPION) ? { kind: "core" } : { kind: "talk", text: "Cache stands in the way. Settle it first." } };
  }
  if (!(t === "." || t === '"' || t === "=" || t === "I" || t === "D")) return { e, event: { kind: "none" } };

  // Off the edge is the next place over.
  const dir: Dir | null = x === 0 ? "w" : x === WIDTH - 1 ? "e" : y === 0 ? "n" : y === HEIGHT - 1 ? "s" : null;
  if (dir && a.exits[dir]) {
    const to = a.exits[dir]!;
    const shut = canEnter(e, to);
    if (shut) return { e, event: { kind: "talk", text: shut } };
    const first = !e.visited.includes(to);
    return { e: { ...e, area: to, ...ACROSS[dir], visited: first ? [...e.visited, to] : e.visited }, event: { kind: "area", first } };
  }

  const moved = { ...e, x, y, jam: Math.max(0, e.jam - 1) };
  if (t === "D") return { e: { ...moved, hp: null, rest: a.id }, event: { kind: "mend" } };
  if (t === "I" && !e.taken.includes(id)) {
    const tea = noise(id, x, y) < 0.35;
    return { e: { ...moved, chips: e.chips + (tea ? 0 : 2), taken: [...e.taken, id] }, event: { kind: "chips", tea } };
  }
  if (t === '"' && a.wild && !e.jam && roll < 0.12) {
    const pool = night ? a.wild.night : a.wild.day;
    const species = pool[Math.floor(pick * pool.length) % pool.length];
    const [lo, hi] = a.wild.levels;
    const level = lo + Math.floor((roll / 0.12) * (hi - lo + 1));
    return { e: { ...moved, met: moved.met.includes(species) ? moved.met : [...moved.met, species] }, event: { kind: "wild", species, level } };
  }
  return { e: moved, event: { kind: "none" } };
}
