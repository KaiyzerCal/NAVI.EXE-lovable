// Era 2 battles: turns on a tile grid. Each fighter has steps to move and action points to spend,
// and every ability has a reach. Pure rules; Tactics.tsx draws them.
import { Battle, damage, Fighter, Kind, Mon, MOVES, movesOf, SPECIES, stats } from "./monsters";

export const COLS = 7;
export const ROWS = 9;
export const AP = 6;
export const STEPS = 3;

export type Side = "mine" | "theirs";
export interface Unit extends Fighter { id: number; side: Side; x: number; y: number; ap: number; mp: number }
export interface Field {
  units: Unit[];
  rocks: string[];
  order: number[];
  turn: number;
  log: string;
  over: "won" | "lost" | null;
  /** The last hit, for the floating number. */
  hit: { id: number; by: number; kind: Kind; text: string; n: number } | null;
}

export const tileKey = (x: number, y: number) => `${x},${y}`;
export const active = (f: Field) => f.units.find((u) => u.id === f.order[f.turn])!;
export const cost = (move: string) => (MOVES[move].power >= 60 ? 4 : 3);
export function reach(move: string): number {
  const m = MOVES[move];
  if (m.guard || m.heal) return 0;
  if (m.first) return 1;
  return m.kind === "plain" ? 2 : m.power >= 60 ? 3 : 4;
}
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function startField(mine: Mon[], theirs: Mon[], opening: string, seed = Math.random()): Field {
  const spots = [3, 1, 5];
  const make = (m: Mon, side: Side, i: number): Unit => ({
    ...m, atkDown: 0, guarding: false, id: side === "mine" ? i : 10 + i, side,
    x: spots[i], y: side === "mine" ? ROWS - 1 : 0, ap: AP, mp: STEPS,
  });
  const units = [...mine.slice(0, 3).map((m, i) => make(m, "mine", i)), ...theirs.slice(0, 3).map((m, i) => make(m, "theirs", i))];
  // A few boulders in the middle, never closing a whole row.
  const rocks: string[] = [];
  let n = Math.floor(seed * 9973) + 1;
  for (let i = 0; i < 6; i++) {
    n = (n * 31 + 17) % 9973;
    const k = tileKey(n % COLS, 2 + (Math.floor(n / COLS) % (ROWS - 4)));
    if (!rocks.includes(k)) rocks.push(k);
  }
  const order = [...units].sort((a, b) => stats(b).spd - stats(a).spd || a.id - b.id).map((u) => u.id);
  return { units, rocks, order, turn: 0, log: opening, over: null, hit: null };
}

/** Tiles the fighter can walk to with the steps it has left, and how many each takes. */
export function reachable(f: Field, id: number): Map<string, number> {
  const me = f.units.find((u) => u.id === id)!;
  const full = new Set([...f.rocks, ...f.units.filter((u) => u.hp > 0 && u.id !== id).map((u) => tileKey(u.x, u.y))]);
  const seen = new Map([[tileKey(me.x, me.y), 0]]);
  const queue: [number, number][] = [[me.x, me.y]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    const d = seen.get(tileKey(x, y))!;
    if (d >= me.mp) continue;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const k = tileKey(nx, ny);
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || seen.has(k) || full.has(k)) continue;
      seen.set(k, d + 1);
      queue.push([nx, ny]);
    }
  }
  seen.delete(tileKey(me.x, me.y));
  return seen;
}

export function walk(f: Field, x: number, y: number): Field {
  const me = active(f);
  const steps = reachable(f, me.id).get(tileKey(x, y));
  if (f.over || steps === undefined) return f;
  return { ...f, hit: null, units: f.units.map((u) => (u.id === me.id ? { ...u, x, y, mp: u.mp - steps } : u)) };
}

export const targets = (f: Field, move: string) => {
  const me = active(f);
  if (me.ap < cost(move)) return [];
  if (reach(move) === 0) return [me];
  return f.units.filter((u) => u.side !== me.side && u.hp > 0 && dist(u, me) <= reach(move));
};

export function cast(f: Field, move: string, targetId: number, roll: number): Field {
  const me = active(f);
  const foe = targets(f, move).find((u) => u.id === targetId);
  if (f.over || !foe || !movesOf(me).includes(move)) return f;
  const m = MOVES[move];
  const units = f.units.map((u) => ({ ...u }));
  const a = units.find((u) => u.id === me.id)!;
  const b = units.find((u) => u.id === targetId)!;
  a.ap -= cost(move);
  let log: string;
  let text = "";
  if (m.guard) { a.guarding = true; log = `${a.name} raises a firewall.`; text = "🛡"; }
  else if (m.heal) {
    const max = stats(a).hp;
    const got = Math.min(max - a.hp, Math.round(max * 0.4));
    a.hp += got; text = `+${got}`; log = `${a.name} patches up ${got}.`;
  } else {
    const hit = damage(a, b, m, roll, true);
    b.hp = Math.max(0, b.hp - hit);
    text = String(hit);
    log = `${a.name} casts ${m.name} on ${b.name} for ${hit}.${b.hp === 0 ? ` ${b.name} goes dark.` : ""}`;
    if (SPECIES[b.species].ability === "thorns" && dist(a, b) === 1) a.hp = Math.max(1, a.hp - Math.max(1, Math.round(stats(a).hp / 16)));
  }
  const alive = (side: Side) => units.some((u) => u.side === side && u.hp > 0);
  return { ...f, units, log, over: !alive("theirs") ? "won" : !alive("mine") ? "lost" : null, hit: { id: b.id, by: a.id, kind: m.kind, text, n: (f.hit?.n ?? 0) + 1 } };
}

export function endTurn(f: Field): Field {
  if (f.over) return f;
  let turn = f.turn;
  do turn = (turn + 1) % f.order.length;
  while (f.units.find((u) => u.id === f.order[turn])!.hp <= 0);
  const id = f.order[turn];
  return { ...f, turn, hit: null, units: f.units.map((u) => (u.id === id ? { ...u, ap: AP, mp: STEPS, guarding: false } : u)) };
}

/** One thing a computer fighter does: strike if it can, else close in, else finish. */
export function think(f: Field, roll: number): Field {
  const me = active(f);
  const options = movesOf(me).filter((n) => !MOVES[n].guard && !MOVES[n].heal)
    .flatMap((n) => targets(f, n).map((t) => ({ n, t, worth: damage(me, t, MOVES[n], 0.5, true) })))
    .sort((a, b) => b.worth - a.worth);
  if (options.length) return cast(f, options[0].n, options[0].t.id, roll);
  const foes = f.units.filter((u) => u.side !== me.side && u.hp > 0);
  const near = (x: number, y: number) => Math.min(...foes.map((u) => dist(u, { x, y })));
  if (me.ap === AP && me.mp > 0 && foes.length) {
    const best = [...reachable(f, me.id).keys()].map((k) => k.split(",").map(Number)).sort((a, b) => near(a[0], a[1]) - near(b[0], b[1]))[0];
    if (best && near(best[0], best[1]) < near(me.x, me.y)) return walk(f, best[0], best[1]);
  }
  return endTurn(f);
}

/** In the shape the experience rules understand. */
export const asBattle = (f: Field) => ({ over: f.over, wild: false, theirs: f.units.filter((u) => u.side === "theirs") }) as unknown as Battle;
