// The era 1 opening, from the Navi roadmap. Pure helpers so they can be tested.
export type Step = "signal" | "name" | "ask" | "wait" | "stand" | "room";

export interface EraOneSave {
  step: Step;
  name: string;
  promise: string;
  /** Times the promise was made smaller. */
  smaller: number;
}

export const NEW_SAVE: EraOneSave = { step: "signal", name: "", promise: "", smaller: 0 };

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
      return `${heldName(save.name, 1)}... something is tapping on the window.`;
  }
}

export function loadSave(raw: string | null): EraOneSave {
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && ["signal", "name", "ask", "wait", "stand", "room"].includes(parsed.step)) {
      return { ...NEW_SAVE, ...parsed };
    }
  } catch {
    /* a broken save starts over */
  }
  return NEW_SAVE;
}
