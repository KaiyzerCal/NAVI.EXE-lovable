// Turn-based grid battles: spend MP to move and AP to act, one unit at a time.
// Pure functions: the scene draws them and supplies the dice.

export interface Tile { x: number; y: number }
export type Side = "mine" | "foe";
export interface Ability { id: string; name: string; ap: number; min: number; max: number; power: number; heal?: boolean }

export interface Unit extends Tile {
  id: string;
  name: string;
  side: Side;
  hp: number;
  maxHp: number;
  atk: number;
  ap: number;
  mp: number;
  abilities: Ability[];
}

export interface Battle {
  units: Unit[];
  /** Index into units of whoever is acting. */
  turn: number;
  /** Tiles nobody can stand on, as "x,y". */
  blocked: string[];
  size: number;
  over: "won" | "lost" | null;
}

export interface Hit { unit: string; amount: number; heal: boolean; down: boolean }

export const AP = 6;
export const MP = 3;
export const key = (t: Tile) => `${t.x},${t.y}`;
export const distance = (a: Tile, b: Tile) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const current = (b: Battle) => b.units[b.turn];
export const unitAt = (b: Battle, t: Tile) => b.units.find((u) => u.hp > 0 && u.x === t.x && u.y === t.y);

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Every tile reachable in `steps`, each with the path to it (not counting the start). */
export function paths(from: Tile, steps: number, open: (t: Tile) => boolean): Map<string, Tile[]> {
  const found = new Map<string, Tile[]>();
  let edge: [Tile, Tile[]][] = [[from, []]];
  const seen = new Set([key(from)]);
  for (let i = 0; i < steps && edge.length; i++) {
    const next: [Tile, Tile[]][] = [];
    for (const [t, path] of edge) {
      for (const [dx, dy] of DIRS) {
        const n = { x: t.x + dx, y: t.y + dy };
        if (seen.has(key(n)) || !open(n)) continue;
        seen.add(key(n));
        const p = [...path, n];
        found.set(key(n), p);
        next.push([n, p]);
      }
    }
    edge = next;
  }
  return found;
}

const openIn = (b: Battle) => (t: Tile) =>
  t.x >= 0 && t.y >= 0 && t.x < b.size && t.y < b.size && !b.blocked.includes(key(t)) && !unitAt(b, t);

export const reachable = (b: Battle) => paths(current(b), current(b).mp, openIn(b));

export function moveTo(b: Battle, to: Tile): Battle {
  const u = current(b);
  const path = reachable(b).get(key(to));
  if (b.over || !path) return b;
  return { ...b, units: b.units.map((x) => (x.id === u.id ? { ...x, x: to.x, y: to.y, mp: x.mp - path.length } : x)) };
}

export function canUse(b: Battle, abilityId: string, target: Tile) {
  const u = current(b);
  const a = u.abilities.find((x) => x.id === abilityId);
  if (b.over || !a || u.ap < a.ap) return false;
  const who = unitAt(b, target);
  const d = distance(u, target);
  return !!who && d >= a.min && d <= a.max && (a.heal ? who.side === u.side : who.side !== u.side);
}

function outcome(units: Unit[]): Battle["over"] {
  if (!units.some((u) => u.side === "foe" && u.hp > 0)) return "won";
  if (!units.some((u) => u.side === "mine" && u.hp > 0)) return "lost";
  return null;
}

export function use(b: Battle, abilityId: string, target: Tile, roll: number): { battle: Battle; hit: Hit | null } {
  if (!canUse(b, abilityId, target)) return { battle: b, hit: null };
  const u = current(b);
  const a = u.abilities.find((x) => x.id === abilityId)!;
  const who = unitAt(b, target)!;
  const raw = Math.round(u.atk * a.power * (0.85 + roll * 0.3));
  const amount = a.heal ? Math.min(raw, who.maxHp - who.hp) : Math.min(raw, who.hp);
  const hp = who.hp + (a.heal ? amount : -amount);
  const units = b.units.map((x) => {
    if (x.id === who.id) return { ...x, hp, ap: x.id === u.id ? x.ap - a.ap : x.ap };
    return x.id === u.id ? { ...x, ap: x.ap - a.ap } : x;
  });
  return { battle: { ...b, units, over: outcome(units) }, hit: { unit: who.id, amount, heal: !!a.heal, down: hp === 0 } };
}

/** Passes to the next unit still standing and gives them fresh points. */
export function endTurn(b: Battle): Battle {
  if (b.over) return b;
  let turn = b.turn;
  do turn = (turn + 1) % b.units.length;
  while (b.units[turn].hp <= 0);
  return { ...b, turn, units: b.units.map((u, i) => (i === turn ? { ...u, ap: AP, mp: MP } : u)) };
}

export type Order = { type: "move"; to: Tile } | { type: "use"; ability: string; at: Tile } | { type: "end" };

/** What a program does next: attack if it can, otherwise close in, otherwise pass. */
export function think(b: Battle): Order {
  const me = current(b);
  const enemies = b.units.filter((u) => u.side !== me.side && u.hp > 0).sort((a, c) => a.hp - c.hp);
  const attacks = me.abilities.filter((a) => !a.heal && a.ap <= me.ap).sort((a, c) => c.power - a.power);
  for (const a of attacks) {
    const target = enemies.find((e) => canUse(b, a.id, e));
    if (target) return { type: "use", ability: a.id, at: { x: target.x, y: target.y } };
  }
  const nearest = (t: Tile) => Math.min(...enemies.map((e) => distance(t, e)));
  let best: Tile | null = null;
  for (const path of reachable(b).values()) {
    const end = path[path.length - 1];
    if (nearest(end) < nearest(best ?? me)) best = end;
  }
  return best ? { type: "move", to: best } : { type: "end" };
}
