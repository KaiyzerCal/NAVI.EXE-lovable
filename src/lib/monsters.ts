// The creature rules shared by the eras: types, four moves, levels, evolution,
// catching, and (from Era 2) abilities and two-on-two. Pure, so it can be tested.

export type Kind = "plain" | "flame" | "flow" | "growth" | "signal" | "static" | "data";
export type Status = "corrupt" | "lag" | null;

const STRONG: Record<Kind, Kind[]> = {
  plain: [],
  flame: ["growth", "data"],
  flow: ["flame", "static"],
  growth: ["flow", "signal"],
  signal: ["flow", "static"],
  static: ["data", "signal"],
  data: ["static", "growth"],
};
const WEAK: Record<Kind, Kind[]> = {
  plain: ["data"],
  flame: ["flame", "flow"],
  flow: ["flow", "growth"],
  growth: ["growth", "flame"],
  signal: ["signal", "growth"],
  static: ["static", "flow"],
  data: ["data", "flame"],
};
export const effect = (move: Kind, target: Kind) => (STRONG[move].includes(target) ? 2 : WEAK[move].includes(target) ? 0.5 : 1);

export interface Move { name: string; kind: Kind; power: number; first?: boolean; status?: "corrupt" | "lag"; heal?: boolean; guard?: boolean }
export const MOVES: Record<string, Move> = Object.fromEntries(
  ([
    ["Ping", "plain", 40], ["Jab", "plain", 35, { first: true }], ["Overload", "plain", 75], ["Patch", "plain", 0, { heal: true }], ["Firewall", "plain", 0, { guard: true }],
    ["Spark", "flame", 45], ["Burnout", "flame", 80],
    ["Stream", "flow", 45], ["Flood", "flow", 80],
    ["Sprout", "growth", 45], ["Overgrow", "growth", 80],
    ["Pulse", "signal", 45, { status: "lag" }], ["Broadcast", "signal", 80],
    ["Noise", "static", 45, { status: "corrupt" }], ["Whiteout", "static", 80],
    ["Query", "data", 50], ["Delete", "data", 85],
  ] as [string, Kind, number, Partial<Move>?][]).map(([name, kind, power, extra]) => [name, { name, kind, power, ...extra }]),
);

export type Ability = "surge" | "thorns" | "mender" | "daunt" | "quick" | "shield";
export const ABILITIES: Record<Ability, string> = {
  surge: "Hits half again harder when below a third of its health.",
  thorns: "Anything that hits it takes a little back.",
  mender: "Mends a little at the end of every turn.",
  daunt: "Lowers the other side's attack when it comes in.",
  quick: "Much faster than it looks.",
  shield: "Takes less from super effective hits.",
};

/** A drawing recipe for the Era 1 pixel sprite. */
export interface Look { body: "orb" | "tall" | "wide" | "serpent"; head?: "ears" | "horns" | "antenna" | "crest"; wings?: boolean; legs?: number; tail?: boolean; eye?: 1 | 2; spikes?: boolean }

export interface Species {
  name: string;
  kind: Kind;
  hp: number; atk: number; def: number; spd: number;
  evolves?: { at: number; to: string };
  learns: [number, string][];
  ability: Ability;
  look: Look;
}

type Line = { kind: Kind; ability: Ability; learns: [number, string][]; stages: [string, number, Look][] };
const line = (kind: Kind, ability: Ability, own: [string, string], stages: Line["stages"], extra: string): Line => ({
  kind, ability, stages,
  learns: [[1, "Ping"], [1, own[0]], [7, "Jab"], [10, extra], [18, own[1]], [24, "Overload"]],
});

const LINES: Line[] = [
  line("flame", "surge", ["Spark", "Burnout"], [["CINDLET", 0, { body: "orb", head: "ears", legs: 2, tail: true }], ["CINDERAK", 14, { body: "tall", head: "horns", legs: 2, tail: true }], ["PYRELORD", 30, { body: "wide", head: "horns", wings: true, legs: 2, tail: true, spikes: true }]], "Firewall"),
  line("flow", "mender", ["Stream", "Flood"], [["DRIPPET", 0, { body: "orb", tail: true, eye: 1 }], ["TIDALISK", 14, { body: "serpent", head: "crest", tail: true }], ["ABYSSERA", 30, { body: "serpent", head: "horns", wings: true, spikes: true }]], "Patch"),
  line("growth", "thorns", ["Sprout", "Overgrow"], [["NODLING", 0, { body: "orb", head: "antenna", legs: 2 }], ["BRAMBIT", 14, { body: "wide", head: "crest", legs: 4 }], ["ELDERROOT", 30, { body: "tall", head: "horns", legs: 4, spikes: true }]], "Patch"),
  line("signal", "quick", ["Pulse", "Broadcast"], [["BLIPIX", 0, { body: "orb", head: "antenna", wings: true, eye: 1 }], ["PLUGMOTH", 12, { body: "tall", head: "antenna", wings: true }], ["AERIALIS", 26, { body: "wide", head: "crest", wings: true, tail: true, legs: 2 }]], "Firewall"),
  line("static", "daunt", ["Noise", "Whiteout"], [["BLOT", 0, { body: "wide", eye: 1 }], ["SMEARGE", 16, { body: "tall", head: "horns", eye: 1, spikes: true }], ["NULLGRIN", 32, { body: "wide", head: "horns", legs: 4, spikes: true }]], "Firewall"),
  line("data", "shield", ["Query", "Delete"], [["BITCRAB", 0, { body: "wide", legs: 4 }], ["BYTEPINCER", 18, { body: "wide", head: "antenna", legs: 4, spikes: true }], ["KERNELOTH", 32, { body: "tall", head: "crest", legs: 4, wings: true, spikes: true }]], "Firewall"),
  line("static", "quick", ["Noise", "Whiteout"], [["HUSHWISP", 0, { body: "tall", tail: true }], ["DREADVEIL", 22, { body: "serpent", head: "antenna", eye: 2, spikes: true }], ["VOIDREGENT", 36, { body: "tall", head: "crest", wings: true, tail: true, spikes: true }]], "Patch"),
  line("plain", "mender", ["Jab", "Overload"], [["PIXPUP", 0, { body: "orb", head: "ears", legs: 4, tail: true }], ["HOUNDBYTE", 16, { body: "wide", head: "ears", legs: 4, tail: true }], ["WARDOG", 30, { body: "wide", head: "horns", legs: 4, tail: true, spikes: true }]], "Firewall"),
  line("flame", "surge", ["Spark", "Burnout"], [["SOOTLING", 0, { body: "wide", head: "antenna", legs: 2 }], ["EMBERHOUND", 17, { body: "wide", head: "crest", legs: 4, tail: true }], ["FURNACOR", 33, { body: "tall", head: "horns", legs: 2, spikes: true, eye: 1 }]], "Firewall"),
  line("flow", "mender", ["Stream", "Flood"], [["BUBBIT", 0, { body: "orb", head: "ears" }], ["SURGEEL", 18, { body: "serpent", tail: true, eye: 1 }], ["MAELSTRAX", 34, { body: "serpent", head: "crest", wings: true, tail: true, spikes: true }]], "Patch"),
  line("growth", "thorns", ["Sprout", "Overgrow"], [["SEEDIX", 0, { body: "orb", head: "crest", tail: true }], ["THORNBACK", 15, { body: "wide", legs: 4, spikes: true }], ["CANOPLEX", 31, { body: "wide", head: "antenna", wings: true, legs: 4 }]], "Patch"),
  line("signal", "quick", ["Pulse", "Broadcast"], [["CHIRPIT", 0, { body: "orb", wings: true, legs: 2 }], ["RELAYRA", 19, { body: "tall", head: "ears", wings: true, tail: true }], ["SKYWAVE", 33, { body: "serpent", head: "antenna", wings: true, eye: 1 }]], "Firewall"),
  line("static", "daunt", ["Noise", "Whiteout"], [["FUZZLE", 0, { body: "orb", head: "horns" }], ["GLITCHAT", 20, { body: "wide", head: "ears", tail: true, eye: 1 }], ["HAVOCODE", 35, { body: "tall", head: "ears", wings: true, legs: 4, spikes: true }]], "Firewall"),
  line("data", "shield", ["Query", "Delete"], [["BYTEMITE", 0, { body: "orb", legs: 4, eye: 1 }], ["STACKBUG", 16, { body: "tall", head: "antenna", legs: 4 }], ["ARCHIVORE", 32, { body: "wide", head: "crest", legs: 4, spikes: true, eye: 1 }]], "Firewall"),
  line("plain", "mender", ["Jab", "Overload"], [["MUNCHUNK", 0, { body: "wide", head: "ears", tail: true }], ["CACHEBEAR", 20, { body: "tall", head: "ears", legs: 2 }], ["VAULTUSK", 34, { body: "wide", head: "horns", legs: 2, eye: 1 }]], "Firewall"),
];

export const SPECIES: Record<string, Species> = Object.fromEntries(
  LINES.flatMap((l) =>
    l.stages.map(([name, , look], i) => {
      const next = l.stages[i + 1];
      const s: Species = {
        name, kind: l.kind, ability: l.ability, learns: l.learns, look,
        hp: 45 + i * 20, atk: 48 + i * 19, def: 45 + i * 17, spd: 45 + i * 15,
        evolves: next ? { at: next[1], to: next[0] } : undefined,
      };
      return [name, s] as const;
    }),
  ),
);
// Three that appear once each, deep in the digital world.
export const LEGENDS = ["AURORUNE", "OBSIDRIX", "ORIGINODE"];
for (const [name, kind, ability, learns, look] of [
  ["AURORUNE", "signal", "quick", ["Pulse", "Broadcast"], { body: "serpent", head: "crest", wings: true, tail: true, eye: 2, spikes: true, legs: 2 }],
  ["OBSIDRIX", "static", "daunt", ["Noise", "Whiteout"], { body: "wide", head: "horns", wings: true, legs: 4, eye: 2, spikes: true, tail: true }],
  ["ORIGINODE", "data", "shield", ["Query", "Delete"], { body: "orb", head: "horns", wings: true, tail: true, eye: 2, spikes: true }],
] as [string, Kind, Ability, [string, string], Look][]) {
  SPECIES[name] = { name, kind, ability, look, hp: 105, atk: 100, def: 92, spd: 88, learns: [[1, learns[0]], [1, "Patch"], [1, "Firewall"], [20, learns[1]]] };
}
export const STARTERS = ["CINDLET", "DRIPPET", "NODLING"];
export const DEX = Object.keys(SPECIES);

export interface Base { hp: number; atk: number; def: number; spd: number }
/** `base` overrides the species' strength: your Navi keeps its own in any skin. */
export interface Mon { name: string; species: string; level: number; xp: number; hp: number; status: Status; base?: Base; moves?: string[] }

export function stats(m: Pick<Mon, "species" | "level" | "base">) {
  const own = SPECIES[m.species];
  const s = { ...own, ...m.base };
  const at = (base: number) => Math.floor((base * 2 * m.level) / 100) + 5;
  return { hp: Math.floor((s.hp * 2 * m.level) / 100) + m.level + 10, atk: at(s.atk), def: at(s.def), spd: at(s.spd) * (s.ability === "quick" ? 1.4 : 1) };
}

/** The four newest moves it knows. */
export const movesOf = (m: Mon) => m.moves?.length ? m.moves : SPECIES[m.species].learns.filter(([at]) => at <= m.level).map(([, n]) => n).slice(-4);

export function makeMon(species: string, level: number, name = species): Mon {
  return { name, species, level, xp: 0, hp: stats({ species, level }).hp, status: null };
}
export const heal = (team: Mon[]) => team.map((m) => ({ ...m, hp: stats(m).hp, status: null as Status }));

export const xpNeeded = (level: number) => 12 + Math.floor(level * level * 0.6);

/** Gain experience, level up, and evolve when the time comes. */
export function gainXp(m: Mon, amount: number): { mon: Mon; notes: string[] } {
  let mon = { ...m, xp: m.xp + amount };
  const notes: string[] = [];
  while (mon.level < 60 && mon.xp >= xpNeeded(mon.level)) {
    const before = movesOf(mon);
    const grown = stats(mon).hp;
    mon = { ...mon, xp: mon.xp - xpNeeded(mon.level), level: mon.level + 1 };
    notes.push(`${mon.name} grew to level ${mon.level}!`);
    const evo = SPECIES[mon.species].evolves;
    if (evo && mon.level >= evo.at) {
      const name = mon.name === mon.species ? evo.to : mon.name;
      notes.push(`What? ${mon.name} is changing... it became ${evo.to}!`);
      mon = { ...mon, species: evo.to, name };
    }
    if (mon.hp > 0) mon.hp += stats(mon).hp - grown;
    for (const move of movesOf(mon)) if (!before.includes(move)) notes.push(`${mon.name} learned ${move}!`);
  }
  return { mon, notes };
}

// ---- Battles ----
export interface Fighter extends Mon { atkDown: number; guarding: boolean }
export interface Battle {
  mine: Fighter[];
  theirs: Fighter[];
  /** Which team members are out: one slot, or two from Era 2. */
  out: { mine: number[]; theirs: number[] };
  doubles: boolean;
  wild: boolean;
  /** Abilities work from Era 2 on. */
  abilities: boolean;
  log: string[];
  over: "won" | "lost" | "caught" | "fled" | null;
}
export type Side = "mine" | "theirs";
export type Action =
  | { kind: "move"; move: string; target: number }
  | { kind: "switch"; to: number }
  | { kind: "sync" }
  | { kind: "tea" }
  | { kind: "card"; name: string; effect: "strike" | "mend" | "ward"; power: number }
  | { kind: "run" };

const enter = (m: Mon): Fighter => ({ ...m, atkDown: 0, guarding: false });
const firstAlive = (team: Fighter[], taken: number[]) => team.findIndex((m, i) => m.hp > 0 && !taken.includes(i));

export function startBattle(mine: Mon[], theirs: Mon[], opts: { wild?: boolean; doubles?: boolean; abilities?: boolean; opening?: string } = {}): Battle {
  const b: Battle = {
    mine: mine.map(enter), theirs: theirs.map(enter), out: { mine: [], theirs: [] },
    doubles: !!opts.doubles, wild: !!opts.wild, abilities: !!opts.abilities, log: [opts.opening ?? "A battle begins."], over: null,
  };
  for (const side of ["mine", "theirs"] as const) {
    for (let slot = 0; slot < (b.doubles ? 2 : 1); slot++) {
      const i = firstAlive(b[side], b.out[side]);
      if (i >= 0) { b.out[side].push(i); arrive(b, side, i); }
    }
  }
  return b;
}

function arrive(b: Battle, side: Side, i: number) {
  const m = b[side][i];
  if (!b.abilities || SPECIES[m.species].ability !== "daunt") return;
  const other: Side = side === "mine" ? "theirs" : "mine";
  for (const j of b.out[other]) b[other][j].atkDown = Math.min(2, b[other][j].atkDown + 1);
  b.log.push(`${m.name} daunts the other side.`);
}

export function damage(attacker: Fighter, defender: Fighter, move: Move, roll: number, abilities: boolean) {
  const a = stats(attacker);
  const d = stats(defender);
  const atk = a.atk * (1 - 0.2 * attacker.atkDown);
  let mult = effect(move.kind, SPECIES[defender.species].kind);
  if (abilities && mult > 1 && SPECIES[defender.species].ability === "shield") mult = 1.4;
  if (abilities && SPECIES[attacker.species].ability === "surge" && attacker.hp * 3 < a.hp) mult *= 1.5;
  const stab = move.kind === SPECIES[attacker.species].kind ? 1.5 : 1;
  const base = (((2 * attacker.level) / 5 + 2) * move.power * atk) / d.def / 50 + 2;
  return Math.max(1, Math.round(base * mult * stab * (0.85 + roll * 0.15) * (defender.guarding ? 0.4 : 1)));
}

/** A wild or rival program picks its best hit, sometimes something else. */
function think(b: Battle, i: number, rng: () => number): Action {
  const me = b.theirs[i];
  const targets = b.out.mine.filter((j) => b.mine[j].hp > 0);
  const target = targets[Math.floor(rng() * targets.length)] ?? b.out.mine[0];
  const moves = movesOf(me);
  const worth = (n: string) => MOVES[n].power * effect(MOVES[n].kind, SPECIES[b.mine[target].species].kind) * (MOVES[n].kind === SPECIES[me.species].kind ? 1.5 : 1);
  const best = [...moves].sort((x, y) => worth(y) - worth(x))[0];
  return { kind: "move", move: rng() < 0.65 ? best : moves[Math.floor(rng() * moves.length)], target };
}

export const syncChance = (m: Mon) => Math.min(0.95, Math.max(0.08, 1 - (m.hp / stats(m).hp) * 0.95 + (m.status ? 0.15 : 0)));

const copy = (b: Battle): Battle => ({ ...b, mine: b.mine.map((m) => ({ ...m })), theirs: b.theirs.map((m) => ({ ...m })), out: { mine: [...b.out.mine], theirs: [...b.out.theirs] }, log: [] });

/** Play one turn. `orders` holds one action per program you have out, in slot order. */
export function turn(state: Battle, orders: Action[], rng: () => number = Math.random): Battle {
  if (state.over) return state;
  const b = copy(state);
  for (const side of ["mine", "theirs"] as const) for (const m of b[side]) m.guarding = false;

  if (orders[0]?.kind === "run") {
    if (!b.wild) { b.log.push("There is no running from this one."); return b; }
    b.over = "fled"; b.log.push("You slip away."); return b;
  }
  type Step = { side: Side; i: number; act: Action; speed: number };
  const steps: Step[] = [];
  const push = (side: Side, i: number, act: Action) => {
    const m = b[side][i];
    const early = act.kind !== "move" ? 10_000 : MOVES[act.move].guard ? 6000 : MOVES[act.move].first ? 3000 : 0;
    steps.push({ side, i, act, speed: early + stats(m).spd * (m.status === "lag" ? 0.5 : 1) + rng() });
  };
  b.out.mine.forEach((i, slot) => { if (b.mine[i].hp > 0 && orders[slot]) push("mine", i, orders[slot]); });
  b.out.theirs.forEach((i) => { if (b.theirs[i].hp > 0) push("theirs", i, think(b, i, rng)); });
  steps.sort((x, y) => y.speed - x.speed);

  for (const { side, i, act } of steps) {
    if (b.over) break;
    const me = b[side][i];
    if (me.hp <= 0 || !b.out[side].includes(i)) continue;
    const other: Side = side === "mine" ? "theirs" : "mine";
    if (act.kind === "switch") {
      const to = b[side][act.to];
      if (!to || to.hp <= 0 || b.out[side].includes(act.to)) continue;
      b.out[side][b.out[side].indexOf(i)] = act.to;
      b.log.push(`${me.name}, come back! Go, ${to.name}!`);
      arrive(b, side, act.to);
      continue;
    }
    if (act.kind === "tea") {
      const max = stats(me).hp;
      me.hp = Math.min(max, me.hp + Math.round(max * 0.5));
      me.status = null;
      b.log.push(`Warm tea. ${me.name} feels much better.`);
      continue;
    }
    if (act.kind === "card") {
      const max = stats(me).hp;
      const j = b.out[other].find((k) => b[other][k].hp > 0);
      if (act.effect === "strike" && j !== undefined) {
        const foe = b[other][j];
        const hit = Math.max(1, Math.round(stats(foe).hp * act.power));
        foe.hp = Math.max(0, foe.hp - hit);
        b.log.push(`${act.name}! The card cuts ${foe.name} for ${hit}.`);
        if (foe.hp === 0) b.log.push(`${foe.name} went dark.`);
        settle(b);
      } else if (act.effect === "mend") {
        me.hp = Math.min(max, me.hp + Math.round(max * act.power));
        me.status = null;
        b.log.push(`${act.name}. ${me.name} recovers.`);
      } else {
        me.guarding = true;
        me.hp = Math.min(max, me.hp + Math.round((max * act.power) / 3));
        b.log.push(`${act.name}. A ward wraps ${me.name}.`);
      }
      continue;
    }
    if (act.kind === "sync") {
      const j = b.out.theirs.find((k) => b.theirs[k].hp > 0);
      if (!b.wild || j === undefined) continue;
      if (rng() < syncChance(b.theirs[j])) { b.over = "caught"; b.log.push(`SYNC complete! ${b.theirs[j].name} is with you now.`); }
      else b.log.push(`${b.theirs[j].name} shakes off the sync.`);
      continue;
    }
    if (act.kind !== "move") continue;
    if (me.status === "lag" && rng() < 0.25) { b.log.push(`${me.name} is lagging and cannot move.`); continue; }
    const move = MOVES[act.move];
    if (move.guard) { me.guarding = true; b.log.push(`${me.name} raised a firewall.`); continue; }
    if (move.heal) {
      const max = stats(me).hp;
      me.hp = Math.min(max, me.hp + Math.round(max * 0.4));
      b.log.push(`${me.name} patched itself up.`);
      continue;
    }
    let j = act.target;
    if (!b.out[other].includes(j) || b[other][j].hp <= 0) j = b.out[other].find((k) => b[other][k].hp > 0) ?? -1;
    if (j < 0) continue;
    const foe = b[other][j];
    const hit = damage(me, foe, move, rng(), b.abilities);
    foe.hp = Math.max(0, foe.hp - hit);
    const mult = effect(move.kind, SPECIES[foe.species].kind);
    b.log.push(`${me.name} used ${move.name}. ${foe.name} takes ${hit}.${mult > 1 ? " It is super effective!" : mult < 1 ? " Not very effective." : ""}`);
    if (b.abilities && SPECIES[foe.species].ability === "thorns") me.hp = Math.max(0, me.hp - Math.max(1, Math.round(stats(me).hp / 16)));
    if (move.status && foe.hp > 0 && !foe.status && rng() < 0.3) {
      foe.status = move.status;
      b.log.push(`${foe.name} is ${move.status === "lag" ? "lagging" : "corrupted"}.`);
    }
    if (foe.hp === 0) b.log.push(`${foe.name} went dark.`);
    if (me.hp === 0) b.log.push(`${me.name} went dark.`);
    settle(b);
  }

  if (!b.over) {
    for (const side of ["mine", "theirs"] as const) {
      for (const i of b.out[side]) {
        const m = b[side][i];
        if (m.hp <= 0) continue;
        const max = stats(m).hp;
        if (m.status === "corrupt") { m.hp = Math.max(0, m.hp - Math.max(1, Math.round(max / 10))); b.log.push(`${m.name} is hurt by corruption.`); }
        if (m.hp > 0 && b.abilities && SPECIES[m.species].ability === "mender") m.hp = Math.min(max, m.hp + Math.max(1, Math.round(max / 14)));
      }
    }
    settle(b);
  }
  // Send in the next one for anyone who went dark.
  if (!b.over) {
    for (const side of ["mine", "theirs"] as const) {
      b.out[side].forEach((i, slot) => {
        if (b[side][i].hp > 0) return;
        const next = firstAlive(b[side], b.out[side]);
        if (next < 0) return;
        b.out[side][slot] = next;
        b.log.push(`${side === "mine" ? "Go" : "They send out"} ${b[side][next].name}!`);
        arrive(b, side, next);
      });
    }
  }
  if (!b.log.length) b.log.push("Nothing happens.");
  return b;
}

function settle(b: Battle) {
  if (b.over) return;
  if (b.theirs.every((m) => m.hp <= 0)) b.over = "won";
  else if (b.mine.every((m) => m.hp <= 0)) b.over = "lost";
}

/** Share out experience after a win or a sync, and hand back the team as it now stands. */
export function spoils(b: Battle): { team: Mon[]; notes: string[] } {
  const earned = Math.round(b.theirs.reduce((n, m) => n + (m.hp <= 0 || b.over === "caught" ? 6 + m.level * (b.wild ? 5 : 8) : 0), 0));
  const notes: string[] = [];
  const team = b.mine.map(({ atkDown: _a, guarding: _g, ...m }, i) => {
    if (!earned || m.hp <= 0 || (b.over !== "won" && b.over !== "caught")) return m;
    // Those out in front get it all, the bench gets half.
    const got = gainXp(m, b.out.mine.includes(i) ? earned : Math.round(earned / 2));
    notes.push(...got.notes);
    return got.mon;
  });
  return { team, notes };
}

// ---- Era 2: the animated programs on your island, with the same rules ----
const ISLANDERS: [string, Kind, Ability][] = [
  ["NAVI", "plain", "shield"],
  ["FROSTFOX", "flow", "quick"], ["AQUACAT", "flow", "mender"], ["DEERLING", "growth", "mender"],
  ["FLAMEBIRD", "flame", "surge"], ["IRONBEAR", "plain", "thorns"], ["GOLEM", "growth", "thorns"],
  ["BANSHEE", "static", "daunt"], ["TEMPEST", "signal", "quick"], ["HEXCORE", "data", "shield"],
  ["MAGNETAR", "signal", "daunt"], ["BERSERKER", "flame", "surge"], ["GALEFORCE", "flow", "quick"],
  ["XENOMORPH", "static", "thorns"], ["FROSTGIANT", "flow", "shield"],
];
const SIGNATURE: Record<Kind, [string, string]> = {
  plain: ["Jab", "Overload"], flame: ["Spark", "Burnout"], flow: ["Stream", "Flood"], growth: ["Sprout", "Overgrow"],
  signal: ["Pulse", "Broadcast"], static: ["Noise", "Whiteout"], data: ["Query", "Delete"],
};
for (const [name, kind, ability] of ISLANDERS) {
  const [first, strong] = SIGNATURE[kind];
  SPECIES[name] = {
    name, kind, ability, hp: 70, atk: 66, def: 62, spd: 60,
    learns: [[1, "Ping"], [1, first], [8, name === "NAVI" ? "Patch" : "Firewall"], [14, strong]],
    look: { body: "orb" },
  };
}
