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
  updatedAt: number;
}

export const newSave = (now: number): Save => ({
  v: 1, essence: 60, crystals: 20,
  levels: { mine: 1, forge: 1, dome: 1, gate: 1 },
  partners: [], mineAt: now, nodes: {}, questsSeen: null,
  harvests: 0, upgrades: 0, wins: 0, quests: 0,
  chapter: 0, told: false, start: { harvests: 0, upgrades: 0, wins: 0, quests: 0 }, updatedAt: 0,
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

export function mineStock(s: Save, now: number) {
  const level = s.levels.mine;
  return Math.max(0, Math.min(24 * level, Math.floor(((now - s.mineAt) / 3_600_000) * 6 * level)));
}

export function collectMine(s: Save, now: number): Save {
  const got = mineStock(s, now);
  return got ? { ...s, crystals: s.crystals + got, mineAt: now } : s;
}

export const nodeReady = (s: Save, id: string, now: number) => now >= (s.nodes[id] ?? 0);

export function harvest(s: Save, id: string, now: number): Save {
  if (!nodeReady(s, id, now)) return s;
  return { ...s, crystals: s.crystals + 10, harvests: s.harvests + 1, nodes: { ...s.nodes, [id]: now + NODE_COOLDOWN } };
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
  line: string;
  over: "won" | "lost" | null;
}
export type Move = "strike" | "guard" | "burst" | "assist";

export function startFight(s: Save, level: number, tier: number, roll: number): Fight {
  const t = Math.max(1, Math.min(tier, s.levels.gate));
  const maxHp = 60 + level * 6 + 15 * (s.levels.dome - 1);
  const maxFoe = 30 + t * 35;
  const pool = ROGUES[t - 1];
  return {
    tier: t, rogue: pool[Math.floor(roll * pool.length) % pool.length],
    hp: maxHp, maxHp, foe: maxFoe, maxFoe,
    attack: 11 + level + 4 * (s.levels.forge - 1), foeAttack: 4 + t * 5,
    charge: 0, braced: false, winding: false, assisted: false,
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
    dealt = Math.round(n.attack * swing * 2.6);
    n.charge = 0;
    n.braced = false;
    n.line = `Burst! ${dealt} damage.`;
  } else if (m === "guard") {
    n.braced = true;
    n.charge = Math.min(3, n.charge + 1);
    n.line = "You brace.";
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

export const fightPay = (tier: number) => 14 * tier;

/** Winning pays crystals, and the program moves into the dome if there is room. */
export function winFight(s: Save, f: Fight): Save {
  if (f.over !== "won") return s;
  const joins = s.partners.length < s.levels.dome && !s.partners.includes(f.rogue);
  return { ...s, wins: s.wins + 1, crystals: s.crystals + fightPay(f.tier), partners: joins ? [...s.partners, f.rogue] : s.partners };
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

/** The newer of the copy on this device and the copy on the account. */
export function newest(a: Save | null, b: Save | null, now: number): Save {
  const ok = [a, b].filter((x): x is Save => !!x && x.v === 1);
  return ok.sort((x, y) => y.updatedAt - x.updatedAt)[0] ?? newSave(now);
}
