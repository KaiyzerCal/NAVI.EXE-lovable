// The era 1 opening, from the Navi roadmap. Pure helpers so they can be tested.
export type Step = "signal" | "name" | "ask" | "wait" | "stand" | "room";

/** What comes after the opening, in order. */
export type Chapter = "tap" | "bot" | "promise" | "door" | "done";

import { NEW_WORLD, World } from "./eraOneWorld";

export interface EraOneSave {
  world: World;
  v: 1;
  step: Step;
  chapter: Chapter;
  /** Letters of your name the voice has got back. */
  letters: number;
  streak: number;
  /** Day (yyyy-mm-dd) the last daily promise was kept. */
  lastKept: string;
  updatedAt: number;
  name: string;
  promise: string;
  /** Times the promise was made smaller. */
  smaller: number;
}

export const NEW_SAVE: EraOneSave = {
  world: NEW_WORLD, v: 1, step: "signal", name: "", promise: "", smaller: 0,
  chapter: "tap", letters: 0, streak: 0, lastKept: "", updatedAt: 0,
};

/** Positions in the name the voice cannot hold yet: up to three inner letters. */
export function lostLetters(name: string): number[] {
  const inner = [...name]
    .map((ch, i) => ({ ch, i }))
    .filter(({ ch, i }) => i > 0 && i < name.length - 1 && ch !== " ")
    .map(({ i }) => i);
  return inner.slice(0, 3);
}

/** The name as the Navi says it, with `found` of the lost letters filled back in. */
export function heldName(name: string, found = 0): string {
  const lost = new Set(lostLetters(name).slice(found));
  return [...name].map((ch, i) => (lost.has(i) ? "_" : ch)).join("");
}

export function lineFor(save: EraOneSave): string {
  switch (save.step) {
    case "signal":
      return "Is someone there?";
    case "name":
      return "You answered. Nobody answers. What do I call you?";
    case "ask":
      return save.smaller
        ? "Still here? Good. Let us make it smaller."
        : `${heldName(save.name)}. Sorry. It is hard to hold things here. Tell me one small thing you will do in the next five minutes. Water. A window. A message you owe someone.`;
    case "wait":
      return "I will keep the light on.";
    case "stand":
      return "You said it, and then it was true. Do that again.";
    case "room":
      return `${heldName(save.name, 1)}... something is tapping on the door.`;
  }
}

export function loadSave(raw: string | null): EraOneSave {
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && ["signal", "name", "ask", "wait", "stand", "room"].includes(parsed.step)) {
      return { ...NEW_SAVE, ...parsed, world: { ...NEW_WORLD, ...parsed.world } };
    }
  } catch {
    /* a broken save starts over */
  }
  return NEW_SAVE;
}

export const CHAPTERS: Record<Chapter, { todo: string; where: string }> = {
  tap: { todo: "See what is at the door", where: "Door" },
  bot: { todo: "Calibrate bot", where: "Computer" },
  promise: { todo: "Light the lantern", where: "Lantern" },
  door: { todo: "Open the door", where: "Door" },
  done: { todo: "Settle what is at the door", where: "Door" },
};
const ORDER: Chapter[] = ["tap", "bot", "promise", "door", "done"];

/** Moves on one chapter; the first three each return a letter of your name. */
export function advance(save: EraOneSave): EraOneSave {
  const i = ORDER.indexOf(save.chapter);
  if (i === ORDER.length - 1) return save;
  return { ...save, chapter: ORDER[i + 1], letters: Math.min(3, save.letters + (i < 3 ? 1 : 0)) };
}

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** One kept promise a day; missing a day starts the count again, nothing else is lost. */
export function keepDaily(save: EraOneSave, now: Date): EraOneSave {
  const today = dayKey(now);
  if (save.lastKept === today) return save;
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  return { ...save, streak: save.lastKept === yesterday ? save.streak + 1 : 1, lastKept: today, promise: "" };
}
