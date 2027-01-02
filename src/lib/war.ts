// Your army against Static camps: train troops, send them down three lanes, break the core.
// Pure rules; War.tsx runs the clock and draws it.
import { levelOf, Town, Wallet } from "./town";

export type Unit = "guard" | "ranger" | "breaker";
export const UNITS: Record<Unit, { name: string; about: string; hp: number; dmg: number; range: number; speed: number; crystals: number; tower: number; color: string }> = {
  guard: { name: "Shield Bot", about: "Tough. Leads the way.", hp: 90, dmg: 9, range: 4, speed: 3, crystals: 20, tower: 1, color: "#38bdf8" },
  ranger: { name: "Ping Archer", about: "Fires from far back.", hp: 35, dmg: 13, range: 22, speed: 3, crystals: 30, tower: 1, color: "#4ade80" },
  breaker: { name: "Breaker", about: "Wrecks towers. Fast and frail.", hp: 45, dmg: 9, range: 4, speed: 6, crystals: 40, tower: 4, color: "#fb923c" },
};
export const KINDS = Object.keys(UNITS) as Unit[];
export type Army = Record<Unit, number>;
export const NO_ARMY: Army = { guard: 0, ranger: 0, breaker: 0 };

export const armySize = (a: Army) => a.guard + a.ranger + a.breaker;
export const armyRoom = (t: Town) => { const l = levelOf(t, "barracks"); return l ? 4 + 4 * l : 0; };

export function train<S extends Wallet>(w: S, t: Town, unit: Unit): [S, Town] {
  const army = t.army ?? NO_ARMY;
  if (armySize(army) >= armyRoom(t) || w.crystals < UNITS[unit].crystals) return [w, t];
  return [{ ...w, crystals: w.crystals - UNITS[unit].crystals }, { ...t, army: { ...army, [unit]: army[unit] + 1 } }];
}

export const CAMPS = ["Flicker Outpost", "Noise Hollow", "Torn Cable Fort", "The Glitch Yards", "Blackout Ridge", "Corrupted Keep", "The Dead Zone", "Static Spire", "The Great Jam", "Heart of the Static"];
export const campPay = (n: number) => ({ crystals: 80 + 60 * n, essence: 15 + 10 * n });

export interface Soldier { id: number; kind: Unit | "wisp" | "tower"; lane: number; at: number; hp: number; max: number }
export interface War {
  camp: number;
  mine: Soldier[];
  theirs: Soldier[];
  core: number;
  maxCore: number;
  left: Army;
  boost: number;
  struck: boolean;
  next: number;
  ticks: number;
  over: "won" | "lost" | null;
}

export function startWar(camp: number, army: Army, dojo = 0): War {
  let id = 1;
  const theirs: Soldier[] = [];
  const add = (kind: Soldier["kind"], lane: number, at: number, hp: number) => theirs.push({ id: id++, kind, lane, at, hp, max: hp });
  for (let lane = 0; lane < 3; lane++) {
    add("tower", lane, 84, 70 + 35 * camp);
    for (let i = 0; i < 1 + Math.floor((camp + lane) / 3); i++) add("wisp", lane, 52 + i * 8, 30 + 9 * camp);
  }
  const core = 120 + 70 * camp;
  return { camp, mine: [], theirs, core, maxCore: core, left: { ...army }, boost: 1 + 0.05 * dojo, struck: false, next: 100, ticks: 0, over: null };
}

export function deploy(w: War, unit: Unit, lane: number): War {
  if (w.over || w.left[unit] <= 0) return w;
  const hp = UNITS[unit].hp;
  return { ...w, next: w.next + 1, left: { ...w.left, [unit]: w.left[unit] - 1 }, mine: [...w.mine, { id: w.next, kind: unit, lane, at: 0, hp, max: hp }] };
}

/** Your Navi strikes everything in one lane, once a battle. */
export function naviStrike(w: War, lane: number, naviLevel: number): War {
  if (w.over || w.struck) return w;
  const hit = 30 + 4 * naviLevel;
  return { ...w, struck: true, theirs: w.theirs.map((s) => (s.lane === lane ? { ...s, hp: s.hp - hit } : s)).filter((s) => s.hp > 0) };
}

const theirDamage = (kind: Soldier["kind"], camp: number) => (kind === "tower" ? 6 + 2 * camp : 5 + Math.round(1.5 * camp));
const theirRange = (kind: Soldier["kind"]) => (kind === "tower" ? 24 : 5);

export function tick(w: War): War {
  if (w.over) return w;
  const theirs = w.theirs.map((s) => ({ ...s }));
  const mine = w.mine.map((s) => ({ ...s }));
  let core = w.core;
  for (const u of mine) {
    const d = UNITS[u.kind as Unit];
    const foe = theirs.filter((s) => s.lane === u.lane && s.hp > 0 && s.at >= u.at - 2).sort((a, b) => a.at - b.at)[0];
    if (foe && foe.at - u.at <= d.range) foe.hp -= d.dmg * w.boost * (foe.kind === "tower" ? d.tower : 1);
    else if (!foe && 100 - u.at <= d.range) core -= d.dmg * w.boost * d.tower;
    else u.at = Math.min(foe ? foe.at - 3 : 96, u.at + d.speed);
  }
  for (const s of theirs) {
    if (s.hp <= 0) continue;
    const near = mine.filter((u) => u.lane === s.lane && u.hp > 0 && Math.abs(s.at - u.at) <= theirRange(s.kind)).sort((a, b) => b.at - a.at)[0];
    if (near) near.hp -= theirDamage(s.kind, w.camp);
  }
  const alive = mine.filter((u) => u.hp > 0);
  const ticks = w.ticks + 1;
  const over = core <= 0 ? "won" : (!alive.length && !armySize(w.left)) || ticks > 600 ? "lost" : null;
  return { ...w, mine: alive, theirs: theirs.filter((s) => s.hp > 0), core: Math.max(0, Math.round(core)), ticks, over };
}

/** Troops that survive, or were never sent, come home. */
export function home(w: War): Army {
  const army = { ...w.left };
  for (const u of w.mine) army[u.kind as Unit] += 1;
  return army;
}
