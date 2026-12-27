/** A Navi's forms, grown from its 3D skin as the Navi levels up. */
export const FORMS = [
  { id: "base", label: "BASE", level: 1 },
  { id: "stage2", label: "EVOLVED", level: 15 },
  { id: "stage3", label: "FINAL", level: 25 },
  { id: "armor", label: "ARMORED", level: 35 },
] as const;

export type FormId = (typeof FORMS)[number]["id"];

export const FORM_EVENT = "navi:skin-form";
const KEY = "navi.buddy.form";

export const highestForm = (level: number): FormId =>
  [...FORMS].reverse().find((f) => level >= f.level)?.id ?? "base";

/** The picked form if it's unlocked (or anything, for the owner), else the highest one reached. */
export function shownForm(level: number, picked: string | null, owner = false): FormId {
  const form = FORMS.find((f) => f.id === picked);
  return form && (owner || level >= form.level) ? form.id : highestForm(level);
}

export const pickedForm = () => localStorage.getItem(KEY);
export function pickForm(form: FormId, level: number) {
  // Picking the highest form reached means "keep evolving with me".
  if (form === highestForm(level)) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, form);
  window.dispatchEvent(new Event(FORM_EVENT));
}
