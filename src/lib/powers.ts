// Real things a Navi can do once its operator is high enough level. The server checks the level.
export interface Power { id: string; level: number; name: string; text: string; input?: string }

export const POWERS: Power[] = [
  { id: "week_plan", level: 3, name: "Plan my week", text: "Spreads your open quests over the next seven days" },
  { id: "break_down", level: 8, name: "Break down a goal", text: "Turns a big goal into quests you can add", input: "What's the goal?" },
  { id: "draft_message", level: 12, name: "Draft a message", text: "Writes an email or text for you to send yourself", input: "Who is it to, and what should it say?" },
  { id: "week_review", level: 20, name: "Review my week", text: "What you finished, what slipped, and one change to make" },
];

export const canUse = (power: Power, level: number, elite: boolean, admin: boolean) => admin || elite || level >= power.level;

export interface Idea { name: string; description: string }

/** Keep only usable quest ideas from the model's answer. */
export function questIdeas(raw: unknown): Idea[] {
  const list = (raw as { quests?: unknown })?.quests;
  if (!Array.isArray(list)) return [];
  return list
    .map((q: any) => ({ name: String(q?.name ?? "").trim().slice(0, 90), description: String(q?.description ?? "").trim().slice(0, 300) }))
    .filter((q) => q.name)
    .slice(0, 5);
}
