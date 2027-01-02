// Your one Navi. It keeps its level and the skins it has captured through every era;
// the skin it wears decides its type and moves.
import { bondEdge, Bond, deckOf } from "./deck";
import { Battle, makeMon, Mon, SPECIES, stats, xpNeeded } from "./monsters";

export interface Navi {
  v: 1;
  level: number;
  xp: number;
  skin: string;
  skins: string[];
  updatedAt: number;
  /** Moves picked for the command deck. */
  deck?: string[];
  bond?: Bond;
  /** Dungeons finished at least once. */
  cleared?: string[];
  /** Pairs of programs already merged. */
  fused?: string[];
}
export const NEW_NAVI: Navi = { v: 1, level: 5, xp: 0, skin: "NAVI", skins: ["NAVI"], updatedAt: 0 };

export function newestNavi(a: Navi | null, b: Navi | null): Navi {
  const best = [a, b].filter((x): x is Navi => !!x && x.v === 1 && Array.isArray(x.skins)).sort((x, y) => y.updatedAt - x.updatedAt)[0];
  if (!best) return NEW_NAVI;
  const skins = best.skins.filter((s) => SPECIES[s]);
  return { ...NEW_NAVI, ...best, skins, skin: skins.includes(best.skin) ? best.skin : "NAVI" };
}

/** It fights alone in Era 1, so it is sturdier than any one program, in every skin. */
export const NAVI_BASE = { hp: 120, atk: 90, def: 85, spd: 75 };

/** The Navi as a fighter. `edge` is a boost for one fight, from gear and the like. */
export function naviMon(n: Navi, hp: number | null = null, edge = 0): Mon {
  const level = n.level + edge + bondEdge(n);
  const m: Mon = { ...makeMon(n.skin, level, "Your Navi"), base: NAVI_BASE, moves: deckOf(n) };
  const full = stats(m).hp;
  return { ...m, hp: hp === null ? full : Math.max(1, Math.min(full, hp)) };
}

export const maxHp = (n: Navi) => stats({ species: n.skin, level: n.level, base: NAVI_BASE }).hp;

export function train(n: Navi, amount: number): { navi: Navi; notes: string[] } {
  let { level, xp } = n;
  xp += amount;
  const notes: string[] = [];
  while (level < 60 && xp >= xpNeeded(level)) {
    xp -= xpNeeded(level);
    level += 1;
    notes.push(`Your Navi grew to level ${level}!`);
  }
  return { navi: { ...n, level, xp }, notes };
}

export const questXp = (n: Navi) => 20 + n.level * 4;

export function capture(n: Navi, species: string): Navi {
  return n.skins.includes(species) ? n : { ...n, skins: [...n.skins, species] };
}
export const wear = (n: Navi, skin: string): Navi => (n.skins.includes(skin) ? { ...n, skin } : n);

/** What a won or synced fight teaches. */
export const lesson = (b: Battle) =>
  b.over === "won" || b.over === "caught" ? b.theirs.reduce((sum, m) => sum + 6 + m.level * (b.wild ? 5 : 8), 0) : 0;
