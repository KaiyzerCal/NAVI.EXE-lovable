// Things a Navi says out loud, written from its lasting personality.
export const KINDS = ["idle", "greet", "reply", "arrive", "quest", "level", "streak", "win", "loss", "poke"] as const;
export type Kind = (typeof KINDS)[number];
export type Lines = Partial<Record<Kind, string[]>>;

export const WANTED: Record<Kind, [number, string]> = {
  idle: [8, "musings while doing nothing"],
  greet: [4, "hello to another Navi"],
  reply: [4, "answering another Navi's hello"],
  arrive: [6, "on stopping to look at something built in a digital world"],
  quest: [4, "your operator finished a quest"],
  level: [2, "a level up"],
  streak: [2, "a streak grew"],
  win: [2, "you won a spar"],
  loss: [2, "you lost a spar"],
  poke: [5, "your operator tapped you"],
};

/** Keep only short, usable lines from the model's answer. */
export function cleanLines(raw: unknown): Lines {
  const out: Lines = {};
  for (const kind of KINDS) {
    const list = (raw as any)?.[kind];
    if (!Array.isArray(list)) continue;
    const good = list.filter((l) => typeof l === "string").map((l: string) => l.replace(/\s+/g, " ").trim())
      .filter((l: string) => l && l.length <= 70).slice(0, WANTED[kind][0]);
    if (good.length) out[kind] = good;
  }
  return out;
}
