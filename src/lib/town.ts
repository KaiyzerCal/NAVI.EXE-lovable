// Era 2: the town on your island. It grows with real quests and what you spend.
// Pure rules (the screen supplies the clock and dice); TownView.tsx draws it.

import { trade } from "./world";

export type Kind =
  | "hall" | "mine" | "forge" | "dome" | "gate" | "house" | "store" | "clinic" | "dojo" | "turret" | "market" | "park" | "lab" | "harbor"
  | "barracks" | "wall" | "lamp" | "tree" | "banner" | "fountain" | "statue" | "road";

export interface Def {
  name: string;
  about: string;
  /** Crystals and essence to build level 1; later levels cost more. */
  crystals: number;
  essence: number;
  /** Hall level that unlocks it. */
  hall: number;
  /** How many you may own, per hall level. */
  count: (hall: number) => number;
  levels: boolean;
}

export const MAX_HALL = 10;
export const DEFS: Record<Kind, Def> = {
  hall: { name: "Town Hall", about: "The heart of the island. Each level opens new land, buildings and ages.", crystals: 80, essence: 40, hall: 1, count: () => 1, levels: true },
  mine: { name: "Crystal Mine", about: "Digs crystals while you are away.", crystals: 40, essence: 0, hall: 1, count: (h) => 1 + Math.floor(h / 2), levels: true },
  forge: { name: "Forge", about: "Your Navi hits harder and better gear can be made.", crystals: 60, essence: 30, hall: 1, count: () => 1, levels: true },
  dome: { name: "Partner Dome", about: "A home for the programs that join you.", crystals: 60, essence: 30, hall: 1, count: () => 1, levels: true },
  gate: { name: "Rogue Gate", about: "Fight the programs that knock. Higher levels bring stronger ones.", crystals: 60, essence: 30, hall: 1, count: () => 1, levels: true },
  house: { name: "House", about: "Residents move in and pay a little tax.", crystals: 30, essence: 0, hall: 1, count: (h) => 2 + h, levels: true },
  road: { name: "Path", about: "Residents like to walk on them.", crystals: 2, essence: 0, hall: 1, count: () => 200, levels: false },
  lamp: { name: "Glow Lamp", about: "Warm light. Residents are happier.", crystals: 20, essence: 0, hall: 1, count: (h) => 3 + h, levels: false },
  tree: { name: "Crystal Tree", about: "Pretty, and happy residents dig more.", crystals: 25, essence: 5, hall: 1, count: (h) => 4 + h * 2, levels: false },
  store: { name: "Storehouse", about: "Holds more of what your mines dig.", crystals: 60, essence: 15, hall: 2, count: (h) => 1 + Math.floor(h / 4), levels: true },
  wall: { name: "Firewall", about: "Holds the Static back during raids.", crystals: 8, essence: 2, hall: 2, count: (h) => h * 8, levels: true },
  barracks: { name: "Barracks", about: "Trains an army to take on the Static camps.", crystals: 70, essence: 20, hall: 2, count: () => 1, levels: true },
  turret: { name: "Scan Turret", about: "Shoots at the Static during raids.", crystals: 70, essence: 30, hall: 2, count: (h) => Math.floor(h / 2) + 1, levels: true },
  park: { name: "Park", about: "A place to rest. Big boost to happiness.", crystals: 60, essence: 20, hall: 2, count: (h) => 1 + Math.floor(h / 3), levels: true },
  banner: { name: "Banner", about: "Your colours. Your Navi stands taller.", crystals: 30, essence: 15, hall: 2, count: () => 6, levels: false },
  clinic: { name: "Clinic", about: "Your Navi gets more health.", crystals: 90, essence: 45, hall: 3, count: () => 1, levels: true },
  market: { name: "Market", about: "Residents trade: more crystals from every house.", crystals: 100, essence: 40, hall: 3, count: () => 1, levels: true },
  fountain: { name: "Fountain", about: "The sound of it makes everyone happier.", crystals: 60, essence: 30, hall: 3, count: () => 3, levels: false },
  dojo: { name: "Training Dojo", about: "Your team trains here and fights stronger.", crystals: 120, essence: 60, hall: 4, count: () => 1, levels: true },
  harbor: { name: "Harbor", about: "Sends ships to far islands for treasure.", crystals: 150, essence: 60, hall: 4, count: () => 1, levels: true },
  statue: { name: "Partner Statue", about: "A monument to the ones who stayed.", crystals: 100, essence: 60, hall: 5, count: () => 3, levels: false },
  lab: { name: "Research Lab", about: "Every level makes all mines dig 10% faster.", crystals: 180, essence: 90, hall: 5, count: () => 1, levels: true },
};

export const AGES = ["Camp", "Village", "Town", "City", "Citadel"] as const;
export const ageOf = (hall: number) => Math.min(4, Math.floor((hall - 1) / 2));

export interface Building { id: number; kind: Kind; x: number; y: number; level: number; /** Finishes at this time while being built. */ ready?: number; broken?: boolean }
export interface Town {
  built: Building[];
  next: number;
  collectedAt: number;
  raidAt: number;
  raids: number;
  voyageAt: number;
  /** How many times the Static has reset this island. */
  cycle: number;
  happyNote?: string;
  /** Trained troops, and how many Static camps have fallen. */
  army?: { guard: number; ranger: number; breaker: number };
  camps?: number;
  /** Outpost level on each settled land across the sea. */
  lands?: Record<string, number>;
  /** Friendship with each resident. */
  folk?: Record<number, { level: number; chatted?: string; gifted?: string }>;
}
export interface Wallet { crystals: number; essence: number }

export const GRID = 20;
export const landSize = (hall: number) => Math.min(GRID, 8 + Math.floor(hall * 1.2));
export function onLand(hall: number, x: number, y: number) {
  const size = landSize(hall);
  const lo = Math.floor((GRID - size) / 2);
  return x >= lo && y >= lo && x < lo + size && y < lo + size;
}

const C = GRID / 2;
export const RAID_EVERY = 4 * 3_600_000;

export function newTown(now: number, levels: { mine: number; forge: number; dome: number; gate: number } = { mine: 1, forge: 1, dome: 1, gate: 1 }): Town {
  const start: [Kind, number, number, number][] = [
    ["hall", C - 1, C - 1, 1], ["mine", C - 3, C - 1, levels.mine], ["forge", C + 1, C - 3, levels.forge],
    ["dome", C - 2, C + 2, levels.dome], ["gate", C + 2, C + 1, levels.gate],
  ];
  return {
    built: start.map(([kind, x, y, level], i) => ({ id: i + 1, kind, x, y, level })),
    next: start.length + 1, collectedAt: now, raidAt: now + RAID_EVERY, raids: 0, voyageAt: 0, cycle: 0,
  };
}

/** The hall takes a 2 by 2 block; everything else one tile. */
export const size = (kind: Kind) => (kind === "hall" ? 2 : 1);
export const at = (t: Town, x: number, y: number) => t.built.find((b) => x >= b.x && y >= b.y && x < b.x + size(b.kind) && y < b.y + size(b.kind));
export const hallOf = (t: Town) => t.built.find((b) => b.kind === "hall")!;
export const hallLevel = (t: Town) => hallOf(t).level - (hallOf(t).ready ? 1 : 0) || 1;
/** Finished level of the best building of a kind (0 if none). Work in progress still gives the old level. */
export const levelOf = (t: Town, kind: Kind) => Math.max(0, ...t.built.filter((b) => b.kind === kind && !b.broken).map((b) => b.level - (b.ready ? 1 : 0)));
const sum = (t: Town, kind: Kind) => t.built.filter((b) => b.kind === kind && !b.broken).reduce((n, b) => n + b.level - (b.ready ? 1 : 0), 0);
export const owned = (t: Town, kind: Kind) => t.built.filter((b) => b.kind === kind).length;

export const builders = (t: Town) => 1 + Math.floor(hallLevel(t) / 3);
export const busy = (t: Town) => t.built.filter((b) => b.ready).length;

export function cost(kind: Kind, toLevel: number): Wallet {
  const d = DEFS[kind];
  const k = Math.pow(toLevel, 1.6);
  return { crystals: Math.round(d.crystals * k), essence: Math.round(d.essence * k) };
}
/** Minutes to build: short early, longer as the town ages. */
export const buildTime = (kind: Kind, toLevel: number) => (DEFS[kind].levels ? (toLevel - 1) * (kind === "hall" ? 20 : 5) * 60_000 : 0);

const pays = (w: Wallet, c: Wallet) => w.crystals >= c.crystals && w.essence >= c.essence;

export function whyNotBuild(t: Town, w: Wallet, kind: Kind, x?: number, y?: number): string | null {
  const d = DEFS[kind];
  const hall = hallLevel(t);
  if (hall < d.hall) return `Opens at Town Hall ${d.hall}.`;
  if (owned(t, kind) >= d.count(hall)) return "You have all your town can hold. Raise the Town Hall.";
  if (!pays(w, cost(kind, 1))) return "Not enough yet.";
  if (x !== undefined && y !== undefined && (!onLand(hall, x, y) || at(t, x, y))) return "That tile is not free.";
  return null;
}

export function build<S extends Wallet>(w: S, t: Town, kind: Kind, x: number, y: number): [S, Town] {
  if (whyNotBuild(t, w, kind, x, y)) return [w, t];
  const c = cost(kind, 1);
  const b: Building = { id: t.next, kind, x, y, level: 1 };
  return [{ ...w, crystals: w.crystals - c.crystals, essence: w.essence - c.essence }, { ...t, built: [...t.built, b], next: t.next + 1 }];
}

export function whyNotUpgrade(t: Town, w: Wallet, id: number): string | null {
  const b = t.built.find((x) => x.id === id);
  if (!b || !DEFS[b.kind].levels) return "This cannot be upgraded.";
  if (b.broken) return "Repair it first.";
  if (b.ready) return "Still being built.";
  if (b.level >= MAX_HALL) return "Fully built.";
  if (b.kind !== "hall" && b.level > hallLevel(t)) return "Raise the Town Hall first.";
  if (b.kind === "hall" && t.built.filter((o) => o.kind !== "hall" && DEFS[o.kind].levels && o.level >= b.level).length < Math.min(6, b.level + 2))
    return `First bring ${Math.min(6, b.level + 2)} other buildings to level ${b.level}.`;
  if (busy(t) >= builders(t)) return "Your builders are busy.";
  if (!pays(w, cost(b.kind, b.level + 1))) return "Not enough yet.";
  return null;
}

export function upgradeBuilding<S extends Wallet>(w: S, t: Town, id: number, now: number): [S, Town] {
  if (whyNotUpgrade(t, w, id)) return [w, t];
  const b = t.built.find((x) => x.id === id)!;
  const c = cost(b.kind, b.level + 1);
  const time = buildTime(b.kind, b.level + 1);
  return [
    { ...w, crystals: w.crystals - c.crystals, essence: w.essence - c.essence },
    { ...t, built: t.built.map((x) => (x.id === id ? { ...x, level: x.level + 1, ready: time ? now + time : undefined } : x)) },
  ];
}

/** Clear finished work. A real quest (`rush`) finishes everything at once. */
export function finishWork(t: Town, now: number, rush = false): Town {
  if (!t.built.some((b) => b.ready && (rush || b.ready <= now))) return t;
  return { ...t, built: t.built.map((b) => (b.ready && (rush || b.ready <= now) ? { ...b, ready: undefined } : b)) };
}

export function move(t: Town, id: number, x: number, y: number): Town {
  const b = t.built.find((o) => o.id === id);
  if (!b) return t;
  const s = size(b.kind);
  for (let dx = 0; dx < s; dx++) for (let dy = 0; dy < s; dy++) {
    const there = at(t, x + dx, y + dy);
    if (!onLand(hallLevel(t), x + dx, y + dy) || (there && there.id !== id)) return t;
  }
  return { ...t, built: t.built.map((o) => (o.id === id ? { ...o, x, y } : o)) };
}

/** Removing gives half the first price back. The five founding buildings stay. */
export function remove<S extends Wallet>(w: S, t: Town, id: number): [S, Town] {
  const b = t.built.find((o) => o.id === id);
  if (!b || ["hall", "mine", "forge", "dome", "gate"].includes(b.kind)) return [w, t];
  const c = cost(b.kind, 1);
  return [{ ...w, crystals: w.crystals + Math.floor(c.crystals / 2), essence: w.essence + Math.floor(c.essence / 2) }, { ...t, built: t.built.filter((o) => o.id !== id) }];
}

export const residents = (t: Town) => sum(t, "house") * 2;
/** 0 to 100. */
export function happiness(t: Town) {
  const joy = 5 * owned(t, "lamp") + 4 * owned(t, "tree") + 12 * owned(t, "fountain") + 10 * owned(t, "statue") + 20 * sum(t, "park") + 3 * owned(t, "banner") + owned(t, "road");
  return Math.min(100, 30 + Math.round((joy * 10) / (10 + residents(t))));
}

/** Crystals an hour. */
export function income(t: Town, helpers = 0) {
  const mines = 8 * sum(t, "mine") * (1 + 0.1 * levelOf(t, "lab"));
  const tax = residents(t) * (1 + 0.25 * levelOf(t, "market"));
  return Math.round((mines + tax) * (0.75 + happiness(t) / 200) + helpers * 4) + trade(t);
}
export const capacity = (t: Town) => 200 + 300 * sum(t, "store") + 100 * hallLevel(t);
export function waiting(t: Town, now: number, helpers = 0) {
  const rate = income(t, helpers);
  return Math.max(0, Math.min(capacity(t), Math.floor(((now - t.collectedAt) / 3_600_000) * rate)));
}
export function collect<S extends Wallet>(w: S, t: Town, now: number, helpers = 0): [S, Town] {
  const got = waiting(t, now, helpers);
  return got ? [{ ...w, crystals: w.crystals + got }, { ...t, collectedAt: now }] : [w, t];
}

// ---- Raids ----
export const raidPower = (t: Town) => Math.round(20 + 22 * (hallLevel(t) - 1) + 4 * t.raids + 10 * t.cycle);
export const defense = (t: Town, naviLevel: number, partners: number) =>
  Math.round(12 * sum(t, "turret") + 1.5 * sum(t, "wall") + naviLevel * 2 + partners * 6 + 5 * levelOf(t, "dojo"));

export interface Raid { won: boolean; power: number; defense: number; loot: number; essence: number; broke: string | null }
export function fightRaid<S extends Wallet>(w: S, t: Town, naviLevel: number, partners: number, now: number, roll: number): [S, Town, Raid] {
  const power = raidPower(t);
  const def = defense(t, naviLevel, partners);
  const won = def * (0.85 + roll * 0.3) >= power;
  const loot = won ? 30 + power : -Math.min(w.crystals, Math.round(w.crystals * 0.15));
  const essence = won ? 5 + Math.floor(hallLevel(t) * 2) : 0;
  const breakable = t.built.filter((b) => !["hall", "gate", "road"].includes(b.kind) && !b.broken && !b.ready);
  const hit = won ? undefined : breakable[Math.floor(roll * breakable.length) % Math.max(1, breakable.length)];
  return [
    { ...w, crystals: w.crystals + loot, essence: w.essence + essence },
    { ...t, raids: t.raids + (won ? 1 : 0), raidAt: now + RAID_EVERY, built: hit ? t.built.map((b) => (b.id === hit.id ? { ...b, broken: true } : b)) : t.built },
    { won, power, defense: def, loot, essence, broke: hit ? DEFS[hit.kind].name : null },
  ];
}

export const repairCost = (b: Building) => Math.round(cost(b.kind, b.level).crystals * 0.25);
export function repair<S extends Wallet>(w: S, t: Town, id: number): [S, Town] {
  const b = t.built.find((o) => o.id === id);
  if (!b?.broken || w.crystals < repairCost(b)) return [w, t];
  return [{ ...w, crystals: w.crystals - repairCost(b) }, { ...t, built: t.built.map((o) => (o.id === id ? { ...o, broken: false } : o)) }];
}

// ---- Voyages ----
export const VOYAGE_TIME = 2 * 3_600_000;
export const ISLES = ["Glass Atoll", "The Sunken Cache", "Ember Keys", "Quiet Reef", "The Old Server Rocks", "Aurora Shelf"];
export const voyageLoot = (level: number, roll: number) => ({ crystals: Math.round(60 * level * (0.7 + roll)), essence: Math.round(4 * level * (0.5 + roll)), isle: ISLES[Math.floor(roll * ISLES.length) % ISLES.length] });

// ---- The end of the era ----
export const RESET_HALL = 7;
export const canEndEra = (t: Town) => hallLevel(t) >= RESET_HALL && t.raids >= 5;
/** The Static takes the island. What you are stays; the town starts over, and blessed by the cycle. */
export function staticReset(t: Town, now: number): Town {
  return { ...newTown(now), cycle: t.cycle + 1 };
}

/** What the town lends your Navi in a fight. */
export const townEdge = (t: Town) => Math.floor(levelOf(t, "dojo") / 2) + Math.floor(levelOf(t, "clinic") / 2) + (owned(t, "banner") ? 1 : 0) + t.cycle;
