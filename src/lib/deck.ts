// The command deck (Era 2), skill cards (Era 1) and the bond with your Navi.
// Pure rules, so they can be tested.
import { MOVES, SPECIES } from "./monsters";
import type { Navi } from "./oneNavi";
import type { Fight } from "./eraTwo";

// ---- Command deck ----
export const DECK_SIZE = 4;
/** Moves earned by finishing real quests, and how many each takes. */
export const EARNED: [move: string, quests: number][] = [["Jab", 1], ["Patch", 3], ["Firewall", 6], ["Overload", 10], ["Query", 20], ["Delete", 40]];

const learned = (n: Navi) => SPECIES[n.skin].learns.filter(([at]) => at <= n.level).map(([, m]) => m);
export const pool = (n: Navi, quests: number) => [...new Set([...learned(n), ...EARNED.filter(([, q]) => quests >= q).map(([m]) => m)])];

/** The chosen moves that still work in this skin, or none if nothing was chosen. */
export function deckOf(n: Navi): string[] {
  const ok = new Set([...learned(n), ...EARNED.map(([m]) => m)]);
  return (n.deck ?? []).filter((m) => MOVES[m] && ok.has(m)).slice(0, DECK_SIZE);
}

/** Add or take out a move. A deck keeps at least one way to strike. */
export function toggleMove(n: Navi, current: string[], move: string): Navi {
  const next = current.includes(move) ? current.filter((m) => m !== move) : [...current, move];
  if (next.length > DECK_SIZE || !next.some((m) => MOVES[m].power > 0)) return n;
  return { ...n, deck: next };
}

// ---- Skill cards ----
export type CardKind = "strike" | "mend" | "ward";
export interface Card { name: string; kind: CardKind; level: number }
export const CARD_TEXT: Record<CardKind, string> = { strike: "Hits hard", mend: "Restores health", ward: "Shields you" };

/** Your three strongest real skills, each a card you can play once a fight. */
export function cardsFrom(skills: { name: string; level: number; category?: string | null }[]): Card[] {
  return [...skills].sort((a, b) => b.level - a.level || a.name.localeCompare(b.name)).slice(0, 3).map((s) => {
    const c = (s.category ?? "").toLowerCase();
    const kind: CardKind = /phys|fit|work|craft|tech/.test(c) ? "strike" : /soc|emot|health|mind|spirit/.test(c) ? "mend" : "ward";
    return { name: s.name, kind, level: s.level };
  });
}
/** Share of a health bar a card moves. */
export const cardPower = (c: Card) => Math.min(0.5, 0.2 + c.level * 0.03);

/** A card in a room fight is a free action: the program does not get to answer it. */
export function playCard(f: Fight, c: Card): Fight {
  if (f.over) return f;
  if (c.kind === "strike") {
    const foe = Math.max(0, f.foe - Math.round(f.maxFoe * cardPower(c)));
    return { ...f, foe, over: foe === 0 ? "won" : null, line: `${c.name}! Your card cuts through for ${f.foe - foe}.` };
  }
  if (c.kind === "mend") {
    const hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * cardPower(c)));
    return { ...f, hp, line: `${c.name}. You recover ${hp - f.hp} health.` };
  }
  return { ...f, winding: false, braced: true, line: `${c.name}. The next attack breaks on your guard, and your strike grows.` };
}

// ---- Bond ----
export interface Bond { quests: number; wins: number; talks: number; day: string; today?: number }
export type Deed = "quests" | "wins" | "talks";
export const NATURES: Record<Deed, { name: string; aura: string; says: string }> = {
  quests: { name: "Resolute", aura: "#fbbf24", says: "shaped by what you finish" },
  wins: { name: "Bold", aura: "#fb7185", says: "shaped by the fights you win together" },
  talks: { name: "Kind", aura: "#67e8f9", says: "shaped by the time you spend talking" },
};
const NEW_BOND: Bond = { quests: 0, wins: 0, talks: 0, day: "" };
const TALKS_A_DAY = 3;

export const bondPoints = (b: Bond = NEW_BOND) => b.quests * 3 + b.wins * 2 + b.talks;
export const bondLevel = (b?: Bond) => Math.min(10, Math.floor(Math.sqrt(bondPoints(b) / 4)));
export const toNext = (b?: Bond) => (bondLevel(b) >= 10 ? 0 : 4 * (bondLevel(b) + 1) ** 2 - bondPoints(b));
export function nature(b: Bond = NEW_BOND): Deed {
  return (["quests", "wins", "talks"] as const).reduce((best, k) => (b[k] * (k === "quests" ? 3 : k === "wins" ? 2 : 1) > b[best] * (best === "quests" ? 3 : best === "wins" ? 2 : 1) ? k : best), "talks" as Deed);
}
export function grow(n: Navi, deed: Deed, day: string): Navi {
  const old = n.bond ?? NEW_BOND;
  const b = old.day === day ? old : { ...old, day, today: 0 };
  const today = b.today ?? 0;
  if (deed === "talks" && today >= TALKS_A_DAY) return n;
  return { ...n, bond: { ...b, [deed]: b[deed] + 1, ...(deed === "talks" ? { today: today + 1 } : {}) } };
}
/** A close Navi fights a little above its level. */
export const bondEdge = (n: Navi) => Math.floor(bondLevel(n.bond) / 3);
