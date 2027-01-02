// The people of your island: names, likes, wishes and friendship. Pure rules.
import { DEFS, happiness, Kind, owned, residents, Town, Wallet } from "./town";

const NAMES = ["Mira", "Tobin", "Suki", "Arlo", "Nell", "Kito", "Vera", "Juno", "Pax", "Lio", "Wren", "Bram"];
const LIKES: { trait: string; wants: Kind }[] = [
  { trait: "green thumb", wants: "tree" }, { trait: "night owl", wants: "lamp" }, { trait: "dreamer", wants: "fountain" },
  { trait: "trader", wants: "market" }, { trait: "runner", wants: "park" }, { trait: "explorer", wants: "harbor" },
];
export interface Friend { level: number; chatted?: string; gifted?: string }
export interface Person { id: number; name: string; trait: string; wants: Kind; friend: Friend; content: boolean }

export const GIFT_COST = 15;
export const MAX_FRIEND = 10;
/** Friendship levels at which a resident gives something back. */
export const FAVOURS: Record<number, Wallet> = { 3: { crystals: 60, essence: 10 }, 6: { crystals: 120, essence: 30 }, 10: { crystals: 300, essence: 80 } };

export function townsfolk(t: Town): Person[] {
  return Array.from({ length: Math.min(NAMES.length, residents(t)) }, (_, id) => {
    const like = LIKES[id % LIKES.length];
    return { id, name: NAMES[id], ...like, friend: t.folk?.[id] ?? { level: 0 }, content: owned(t, like.wants) > 0 };
  });
}

export const says = (p: Person) =>
  !p.content ? `I keep wishing we had a ${DEFS[p.wants].name.toLowerCase()} here.` : p.friend.level >= 6 ? "This island feels like home because of you." : p.friend.level >= 3 ? "Good to see you. Tell me what you finished today." : "Oh, hello. Nice island.";

/** A chat a day warms a friendship by one; a gift a day by two. A wish come true adds one more to a chat. */
export function befriend<S extends Wallet>(w: S, t: Town, id: number, how: "chat" | "gift", day: string): [S, Town, Wallet | null] {
  const p = townsfolk(t)[id];
  const mark = how === "chat" ? "chatted" : "gifted";
  if (!p || p.friend[mark] === day || p.friend.level >= MAX_FRIEND || (how === "gift" && w.crystals < GIFT_COST)) return [w, t, null];
  const level = Math.min(MAX_FRIEND, p.friend.level + (how === "gift" ? 2 : p.content ? 2 : 1));
  const favour = Object.entries(FAVOURS).filter(([at]) => p.friend.level < +at && level >= +at)
    .reduce<Wallet | null>((sum, [, f]) => ({ crystals: (sum?.crystals ?? 0) + f.crystals, essence: (sum?.essence ?? 0) + f.essence }), null);
  const paid = how === "gift" ? GIFT_COST : 0;
  return [
    { ...w, crystals: w.crystals - paid + (favour?.crystals ?? 0), essence: w.essence + (favour?.essence ?? 0) },
    { ...t, folk: { ...t.folk, [id]: { ...p.friend, level, [mark]: day } } },
    favour,
  ];
}

/** What the city is short of, 0 to 100, as a city planner would show it. */
export function demand(t: Town) {
  const people = residents(t);
  const short = (have: number, need: number) => Math.max(0, Math.min(100, Math.round(100 - (have / Math.max(1, need)) * 100)));
  return {
    homes: short(people, 4 + 2 * (t.built.find((b) => b.kind === "hall")?.level ?? 1)),
    work: short(owned(t, "mine") * 4 + owned(t, "market") * 8 + owned(t, "forge") * 2, people),
    fun: 100 - happiness(t),
  };
}
