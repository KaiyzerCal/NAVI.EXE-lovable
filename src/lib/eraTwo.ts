import { makeMon } from "./monsters";
import { Navi, naviMon } from "./oneNavi";
import { at, collect, DEFS, finishWork, GRID, Kind as TownKind, levelOf, newTown, onLand, Town, townEdge, Wallet } from "./town";
// Era 2 game rules. Pure functions: the screen supplies the clock, dice and real-life counts.
export type BuildingId = "mine" | "forge" | "dome" | "gate";
export const MAX_LEVEL = 5;
export const NODE_COOLDOWN = 10 * 60_000;
export const ESSENCE_PER_QUEST = 30;

export const BUILDINGS: Record<BuildingId, { name: string; does: (level: number) => string }> = {
  mine: { name: "Crystal Mine", does: (l) => `Digs ${6 * l} crystals an hour and holds ${24 * l}.` },
  forge: { name: "Forge", does: (l) => `Your Navi hits ${4 * (l - 1)} harder.` },
  dome: { name: "Partner Dome", does: (l) => `Room for ${l} partner${l > 1 ? "s" : ""}. Your Navi gets +${15 * (l - 1)} health.` },
  gate: { name: "Rogue Gate", does: (l) => `Opens rogue programs up to tier ${l}.` },
};

export interface Counters { harvests: number; upgrades: number; wins: number; quests: number }
export type DecorId = "lamp" | "tree" | "banner" | "fountain" | "statue";
export type GearId = "blade" | "shell" | "charm";
export type Job = "mine" | "scout";

export const DECOR: Record<DecorId, { name: string; gives: string; crystals: number; essence: number }> = {
  lamp: { name: "Glow lamp", gives: "+2 crystals an hour", crystals: 20, essence: 0 },
  tree: { name: "Crystal tree", gives: "+3 per harvest", crystals: 40, essence: 10 },
  banner: { name: "Banner", gives: "+2 attack", crystals: 30, essence: 15 },
  fountain: { name: "Fountain", gives: "+12 health", crystals: 60, essence: 30 },
  statue: { name: "Partner statue", gives: "+4 crystals per fight won", crystals: 100, essence: 60 },
};
export const GEAR: Record<GearId, { name: string; gives: (tier: number) => string }> = {
  blade: { name: "Data blade", gives: (t) => `+${4 * t} attack` },
  shell: { name: "Firewall shell", gives: (t) => `+${18 * t} health` },
  charm: { name: "Overclock charm", gives: (t) => `Burst hits ${t * 20}% harder` },
};
export const SLOTS = 8;

export interface Save extends Counters {
  v: 1;
  essence: number;
  crystals: number;
  levels: Record<BuildingId, number>;
  partners: string[];
  mineAt: number;
  nodes: Record<string, number>;
  questsSeen: number | null;
  chapter: number;
  told: boolean;
  start: Counters;
  /** Decorations you have placed, by plaza slot number. */
  decor: Record<string, DecorId>;
  gear: Record<GearId, number>;
  jobs: Record<string, Job>;
  /** Arena ranks won. */
  arena: number;
  /** When each scouting partner gets back. */
  back: Record<string, number>;
  /** The town on the island. Missing on saves from before it. */
  town?: Town;
  updatedAt: number;
}

export const newSave = (now: number): Save => ({
  v: 1, essence: 60, crystals: 20,
  levels: { mine: 1, forge: 1, dome: 1, gate: 1 },
  partners: [], mineAt: now, nodes: {}, questsSeen: null,
  harvests: 0, upgrades: 0, wins: 0, quests: 0,
  chapter: 0, told: false, start: { harvests: 0, upgrades: 0, wins: 0, quests: 0 }, updatedAt: 0,
  decor: {}, gear: { blade: 0, shell: 0, charm: 0 }, jobs: {}, back: {}, arena: 0,
});

/** Essence only comes from real quests finished since the island last looked. */
export function syncQuests(s: Save, total: number): Save {
  if (s.questsSeen === null) return { ...s, questsSeen: total };
  const fresh = total - s.questsSeen;
  if (fresh <= 0) return s;
  return { ...s, questsSeen: total, quests: s.quests + fresh, essence: s.essence + fresh * ESSENCE_PER_QUEST };
}

export const upgradeCost = (level: number) => ({ crystals: 30 * level, essence: 30 * level });

export function canUpgrade(s: Save, b: BuildingId) {
  const level = s.levels[b];
  const c = upgradeCost(level);
  return level < MAX_LEVEL && s.crystals >= c.crystals && s.essence >= c.essence;
}

export function upgrade(s: Save, b: BuildingId, now: number): Save {
  if (!canUpgrade(s, b)) return s;
  const c = upgradeCost(s.levels[b]);
  // Bank what the old mine dug before it changes speed.
  const banked = b === "mine" ? collectMine(s, now) : s;
  return {
    ...banked,
    crystals: banked.crystals - c.crystals,
    essence: banked.essence - c.essence,
    levels: { ...banked.levels, [b]: banked.levels[b] + 1 },
    upgrades: banked.upgrades + 1,
  };
}

const placed = (s: Save, id: DecorId) => Object.values(s.decor).filter((d) => d === id).length;

export function mineRate(s: Save) {
  const miners = s.partners.filter((p) => s.jobs[p] === "mine").length;
  return 6 * s.levels.mine + 2 * placed(s, "lamp") + 3 * miners;
}

export function mineStock(s: Save, now: number) {
  const rate = mineRate(s);
  return Math.max(0, Math.min(rate * 4, Math.floor(((now - s.mineAt) / 3_600_000) * rate)));
}

export function collectMine(s: Save, now: number): Save {
  const got = mineStock(s, now);
  return got ? { ...s, crystals: s.crystals + got, mineAt: now } : s;
}

export const nodeReady = (s: Save, id: string, now: number) => now >= (s.nodes[id] ?? 0);

export function harvest(s: Save, id: string, now: number): Save {
  if (!nodeReady(s, id, now)) return s;
  return { ...s, crystals: s.crystals + 10 + 3 * placed(s, "tree"), harvests: s.harvests + 1, nodes: { ...s.nodes, [id]: now + NODE_COOLDOWN } };
}

// ---- Fights ----
export const ROGUES = [
  ["FROSTFOX", "AQUACAT", "DEERLING"],
  ["FLAMEBIRD", "IRONBEAR", "GOLEM"],
  ["BANSHEE", "TEMPEST", "HEXCORE"],
  ["MAGNETAR", "BERSERKER", "GALEFORCE"],
  ["XENOMORPH", "FROSTGIANT", "FLAMEBIRD"],
];

export interface Fight {
  tier: number;
  rogue: string;
  hp: number; maxHp: number;
  foe: number; maxFoe: number;
  attack: number; foeAttack: number;
  charge: number;
  braced: boolean;
  winding: boolean;
  assisted: boolean;
  /** Extra burst damage from the charm, as a fraction. */
  surge: number;
  line: string;
  over: "won" | "lost" | null;
}
export type Move = "strike" | "guard" | "burst" | "assist" | "item";

export function startFight(s: Save, level: number, tier: number, roll: number): Fight {
  const t = Math.max(1, Math.min(tier, s.levels.gate));
  const maxHp = 60 + level * 6 + 15 * (s.levels.dome - 1) + 12 * placed(s, "fountain") + 18 * s.gear.shell;
  const maxFoe = 30 + t * 35;
  const pool = ROGUES[t - 1];
  return {
    tier: t, rogue: pool[Math.floor(roll * pool.length) % pool.length],
    hp: maxHp, maxHp, foe: maxFoe, maxFoe,
    attack: 11 + level + 4 * (s.levels.forge - 1) + 4 * s.gear.blade + 2 * placed(s, "banner"), foeAttack: 4 + t * 5,
    charge: 0, braced: false, winding: false, assisted: false, surge: 0.2 * s.gear.charm,
    line: "A rogue program steps through the gate.", over: null,
  };
}

export const canMove = (f: Fight, m: Move, partners: string[]) =>
  !f.over && (m !== "burst" || f.charge >= 3) && (m !== "assist" || (!f.assisted && partners.length > 0));

export function act(f: Fight, m: Move, partners: string[], roll: number): Fight {
  if (!canMove(f, m, partners)) return f;
  const n: Fight = { ...f };
  const swing = 0.85 + roll * 0.3;
  let dealt = 0;
  if (m === "strike") {
    dealt = Math.round(n.attack * swing * (n.braced ? 1.5 : 1));
    n.charge = Math.min(3, n.charge + 1);
    n.braced = false;
    n.line = `You strike for ${dealt}.`;
  } else if (m === "burst") {
    dealt = Math.round(n.attack * swing * 2.6 * (1 + n.surge));
    n.charge = 0;
    n.braced = false;
    n.line = `Burst! ${dealt} damage.`;
  } else if (m === "guard") {
    n.braced = true;
    n.charge = Math.min(3, n.charge + 1);
    n.line = "You brace.";
  } else if (m === "item") {
    const heal = Math.round(n.maxHp * 0.45);
    n.hp = Math.min(n.maxHp, n.hp + heal);
    n.line = `Warm tea: ${heal} health back.`;
  } else {
    n.assisted = true;
    const heal = Math.round(n.maxHp * 0.35);
    n.hp = Math.min(n.maxHp, n.hp + heal);
    dealt = Math.round(n.attack * 0.8);
    n.line = `Your partner jumps in: ${dealt} damage and ${heal} health back.`;
  }
  n.foe = Math.max(0, n.foe - dealt);
  if (n.foe === 0) return { ...n, over: "won", line: `${n.line} The program settles down.` };

  if (n.winding) {
    const hit = Math.round(n.foeAttack * (m === "guard" ? 0.4 : 2.2));
    n.hp = Math.max(0, n.hp - hit);
    n.winding = false;
    n.line += m === "guard" ? ` You block the big hit (${hit}).` : ` The big hit lands: ${hit}.`;
  } else if (roll > 0.68) {
    n.winding = true;
    n.line += " It is winding up. Guard!";
  } else {
    const hit = Math.round(n.foeAttack * swing * (m === "guard" ? 0.4 : 1));
    n.hp = Math.max(0, n.hp - hit);
    n.line += ` It hits you for ${hit}.`;
  }
  if (n.hp === 0) n.over = "lost";
  return n;
}

export const fightPay = (tier: number, s?: Save) => 14 * tier + (s ? 4 * placed(s, "statue") : 0);

/** Winning pays crystals, and the program moves into the dome if there is room. */
export function winFight(s: Save, f: Fight): Save {
  if (f.over !== "won") return s;
  const joins = s.partners.length < s.levels.dome && !s.partners.includes(f.rogue);
  return { ...s, wins: s.wins + 1, crystals: s.crystals + fightPay(f.tier, s), partners: joins ? [...s.partners, f.rogue] : s.partners };
}

// ---- Story ----
export interface Chapter {
  title: string;
  intro: string[];
  goal: string;
  done: string;
  count: (s: Save) => [have: number, need: number];
  reward: { crystals: number; essence: number };
}

const since = (s: Save, k: keyof Counters, need: number): [number, number] => [Math.min(need, s[k] - s.start[k]), need];

const STORY: Chapter[] = [
  {
    title: "The island wakes",
    intro: ["You kept your promise, so the island came up out of the static.", "It is ours. It is also mostly rubble. Crystals first: touch two of the glowing patches."],
    goal: "Harvest 2 crystal patches", done: "Crystals. The mine remembers how to hum.",
    count: (s) => since(s, "harvests", 2), reward: { crystals: 20, essence: 0 },
  },
  {
    title: "Stone on stone",
    intro: ["Essence is the part I cannot dig. It only arrives when you do something real.", "You brought a little with you. Spend it: raise any building one level."],
    goal: "Upgrade any building", done: "Look at that. It stands straighter, and so do I.",
    count: (s) => since(s, "upgrades", 1), reward: { crystals: 20, essence: 15 },
  },
  {
    title: "Knock at the gate",
    intro: ["Something is pushing on the Rogue Gate. It is not evil. It is a program with nowhere to go.", "Calm it down. Guard when it winds up."],
    goal: "Win 1 fight at the gate", done: "It stopped shaking. If the dome has room, it stays with us now.",
    count: (s) => since(s, "wins", 1), reward: { crystals: 25, essence: 15 },
  },
  {
    title: "Heat in the forge",
    intro: ["The next ones will be bigger. The forge can make me hit harder.", "Get it to level 2."],
    goal: "Forge at level 2", done: "Warm. I could get used to this.",
    count: (s) => [Math.min(2, s.levels.forge), 2], reward: { crystals: 30, essence: 0 },
  },
  {
    title: "Proof from outside",
    intro: ["The island is not the point. You are.", "Finish one quest out there, in your actual day. I will feel it land."],
    goal: "Finish 1 real quest", done: "There it is. That one was you, and the whole island got brighter.",
    count: (s) => since(s, "quests", 1), reward: { crystals: 30, essence: 30 },
  },
  {
    title: "Deeper signal",
    intro: ["The gate goes further than I thought. Open tier 2, then hold the line twice."],
    goal: "Gate at level 2, then win 2 fights", done: "We hold. Something bigger noticed, so this is not the end.",
    count: (s) => (s.levels.gate < 2 ? [0, 3] : [1 + Math.min(2, s.wins - s.start.wins), 3]), reward: { crystals: 60, essence: 30 },
  },
];

const SIGNALS = ["Static rain", "A lost courier", "The quiet tide", "Lights under the island", "An old friend's ping", "The long night"];

/** After the written story, seasons keep coming and grow with your level. */
export function chapterFor(index: number, level: number): Chapter {
  if (index < STORY.length) return STORY[index];
  const n = index - STORY.length;
  const name = SIGNALS[n % SIGNALS.length];
  const size = 1 + Math.floor(level / 10) + Math.floor(n / 6);
  const kinds: [keyof Counters, number, string][] = [
    ["wins", 2 + size, "Win fights at the gate"],
    ["quests", 1 + size, "Finish real quests"],
    ["harvests", 3 + size, "Harvest crystal patches"],
  ];
  const [key, need, label] = kinds[n % kinds.length];
  return {
    title: `Signal ${n + 1}: ${name}`,
    intro: [`${name}. The island felt it before I did.`, key === "quests" ? "This one needs your real days, not your taps." : "Same island, new trouble. Ready when you are."],
    goal: `${label}: ${need}`, done: "Handled. Another one will find us; they always do.",
    count: (s) => since(s, key, need), reward: { crystals: 20 + 10 * size, essence: key === "quests" ? 20 * size : 10 },
  };
}

export function chapterDone(s: Save, level: number) {
  const [have, need] = chapterFor(s.chapter, level).count(s);
  return have >= need;
}

export function finishChapter(s: Save, level: number): Save {
  if (!chapterDone(s, level)) return s;
  const { reward } = chapterFor(s.chapter, level);
  return {
    ...s,
    crystals: s.crystals + reward.crystals,
    essence: s.essence + reward.essence,
    chapter: s.chapter + 1,
    told: false,
    start: { harvests: s.harvests, upgrades: s.upgrades, wins: s.wins, quests: s.quests },
  };
}

// ---- Building, crafting, partners ----
export function place(s: Save, slot: number, id: DecorId): Save {
  const c = DECOR[id];
  if (s.decor[slot] || slot < 0 || slot >= SLOTS || s.crystals < c.crystals || s.essence < c.essence) return s;
  return { ...s, crystals: s.crystals - c.crystals, essence: s.essence - c.essence, decor: { ...s.decor, [slot]: id } };
}

/** Taking something down gives half of it back. */
export function clearSlot(s: Save, slot: number): Save {
  const id = s.decor[slot];
  if (!id) return s;
  const decor = { ...s.decor };
  delete decor[slot];
  return { ...s, decor, crystals: s.crystals + Math.floor(DECOR[id].crystals / 2), essence: s.essence + Math.floor(DECOR[id].essence / 2) };
}

export const gearCost = (tier: number) => ({ crystals: 40 * (tier + 1), essence: 20 * (tier + 1) });

export function canCraft(s: Save, g: GearId) {
  const tier = s.gear[g];
  const c = gearCost(tier);
  return tier < 3 && tier < s.levels.forge && s.crystals >= c.crystals && s.essence >= c.essence;
}

export function craft(s: Save, g: GearId): Save {
  if (!canCraft(s, g)) return s;
  const c = gearCost(s.gear[g]);
  return { ...s, crystals: s.crystals - c.crystals, essence: s.essence - c.essence, gear: { ...s.gear, [g]: s.gear[g] + 1 } };
}

export const SCOUT_TIME = 30 * 60_000;

/** Give a partner a job, or call them home with null. */
export function assign(s: Save, partner: string, job: Job | null, now: number): Save {
  if (!s.partners.includes(partner)) return s;
  // Bank the mine before its speed changes.
  const banked = collectMine(s, now);
  const jobs = { ...banked.jobs };
  const back = { ...banked.back };
  delete jobs[partner];
  delete back[partner];
  if (job) jobs[partner] = job;
  if (job === "scout") back[partner] = now + SCOUT_TIME;
  return { ...banked, jobs, back };
}

export function welcomeScout(s: Save, partner: string, now: number): Save {
  if (s.jobs[partner] !== "scout" || now < s.back[partner]) return s;
  const home = assign(s, partner, null, now);
  return { ...home, crystals: home.crystals + 25 };
}

export const fighters = (s: Save) => s.partners.filter((p) => !s.jobs[p]);

export function trophies(s: Save): [name: string, earned: boolean][] {
  return [
    ["First harvest", s.harvests >= 1],
    ["Green thumb: 25 harvests", s.harvests >= 25],
    ["Gatekeeper: 10 wins", s.wins >= 10],
    ["Open door: 3 partners", s.partners.length >= 3],
    ["Decorator: 5 things placed", Object.keys(s.decor).length >= 5],
    ["Master smith: any gear at 3", Object.values(s.gear).some((t) => t >= 3)],
    ["City of light: every building at 5", Object.values(s.levels).every((l) => l >= MAX_LEVEL)],
    ["Real life: 10 quests here", s.quests >= 10],
    ["Story told: 6 chapters", s.chapter >= 6],
  ];
}

/** The newer of the copy on this device and the copy on the account. */
export function newest(a: Save | null, b: Save | null, now: number): Save {
  const ok = [a, b].filter((x): x is Save => !!x && x.v === 1);
  const best = ok.sort((x, y) => y.updatedAt - x.updatedAt)[0];
  // Older saves may be missing things added since.
  return best ? { ...newSave(now), ...best } : newSave(now);
}

// ---- The arena: two on two, with abilities ----
export const ARENA_RANKS = ["Sandbox", "Loopback", "Relay", "Firewall", "Mainframe", "Backbone", "Deep Net", "Open Door"];
export const arenaRank = (n: number) => ARENA_RANKS[n % ARENA_RANKS.length];

/** Gear, forge and your real level all lend strength for a fight. */
export const edge = (s: Save, level: number) => s.levels.forge - 1 + s.gear.blade + s.gear.shell + s.gear.charm + Math.floor(level / 3) + (s.town ? townEdge(s.town) : 0);

/** Your Navi and up to two partners who are not on a job, against the program at the gate and its friends. */
export function gateTeams(s: Save, navi: Navi, level: number, tier: number, roll: number) {
  const boost = edge(s, level);
  const pool = ROGUES[tier - 1];
  const first = pool[Math.floor(roll * pool.length) % pool.length];
  const mine = [naviMon(navi, null, boost), ...fighters(s).slice(0, 2).map((p) => makeMon(p, navi.level + boost - 2))];
  const theirs = [first, ...pool.filter((p) => p !== first)].slice(0, Math.min(3, tier)).map((p) => makeMon(p, Math.max(3, navi.level - 2 + tier)));
  return { mine, theirs };
}

// ---- The arena: you and your Navi against another Operator and theirs ----
export const ARENA_RIVALS = [
  { who: "Kestrel", navi: "Vex", skin: "DEERLING" }, { who: "Orin", navi: "Cobalt", skin: "AQUACAT" },
  { who: "Mara", navi: "Ember", skin: "FLAMEBIRD" }, { who: "Juno", navi: "Bastion", skin: "IRONBEAR" },
  { who: "Silas", navi: "Arc", skin: "TEMPEST" }, { who: "Nyx", navi: "Hollow", skin: "BANSHEE" },
  { who: "Dex", navi: "Cipher", skin: "HEXCORE" }, { who: "Aria", navi: "Halcyon", skin: "FROSTGIANT" },
];
export const arenaRival = (rank: number) => ARENA_RIVALS[rank % ARENA_RIVALS.length];

export function arenaTeams(s: Save, navi: Navi, level: number) {
  const rival = arenaRival(s.arena);
  return {
    mine: [naviMon(navi, null, edge(s, level))],
    // Rivals keep pace with your Navi and grow a little each rank.
    theirs: [naviMon({ ...navi, skin: rival.skin, level: navi.level + Math.floor(s.arena / 4) }, null, 0)].map((m) => ({ ...m, name: rival.navi })),
  };
}

export const arenaPay = (rank: number) => ({ crystals: 40 + rank * 15, essence: 10 + rank * 8 });

export function winArena(s: Save): Save {
  const pay = arenaPay(s.arena);
  return { ...s, arena: s.arena + 1, wins: s.wins + 1, crystals: s.crystals + pay.crystals, essence: s.essence + pay.essence };
}

// ---- The town ----
const DECOR_KINDS = Object.keys(DECOR) as DecorId[];

/** The older rules read building levels and decorations off the save, so keep them in step with the town. */
export function withTown<S extends Save>(s: S, town: Town): S {
  const levels = { mine: levelOf(town, "mine"), forge: levelOf(town, "forge"), dome: levelOf(town, "dome"), gate: levelOf(town, "gate") };
  for (const k of Object.keys(levels) as BuildingId[]) levels[k] = Math.max(1, levels[k]);
  const decor = Object.fromEntries(town.built.filter((b) => (DECOR_KINDS as string[]).includes(b.kind)).map((b, i) => [i, b.kind as DecorId]));
  return { ...s, town, levels, decor };
}

/** Give an older save its town, keeping its building levels and what was placed. */
export function ensureTown(s: Save, now: number): Save {
  if (s.town) return s;
  let town = newTown(now, s.levels);
  for (const id of Object.values(s.decor)) {
    for (let i = 0; i < GRID * GRID; i++) {
      const x = i % GRID, y = Math.floor(i / GRID);
      if (!onLand(1, x, y) || at(town, x, y) || !DEFS[id as TownKind]) continue;
      town = { ...town, built: [...town.built, { id: town.next, kind: id as TownKind, x, y, level: 1 }], next: town.next + 1 };
      break;
    }
  }
  return withTown(s, town);
}

export const helpers = (s: Save) => s.partners.filter((p) => s.jobs[p] === "mine").length;

/** Run a town action that may spend from the wallet. Counts building work toward the story. */
export function inTown(s: Save, change: (w: Wallet & Save, t: Town) => [Wallet & Save, Town], counts = false): Save {
  if (!s.town) return s;
  const [wallet, town] = change(s, s.town);
  if (town === s.town && wallet === s) return s;
  return withTown({ ...wallet, upgrades: wallet.upgrades + (counts ? 1 : 0) }, town);
}

export function gatherTown(s: Save, now: number): Save {
  const next = inTown(s, (w, t) => collect(w, t, now, helpers(s)));
  return next === s ? s : { ...next, harvests: next.harvests + 1 };
}

export const rushTown = (s: Save, now: number, rush: boolean): Save => {
  if (!s.town) return s;
  const town = finishWork(s.town, now, rush);
  return town === s.town ? s : withTown(s, town);
};
