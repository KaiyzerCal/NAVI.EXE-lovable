/** Things the animated Navi reacts to. */
export type BuddyMoment = "quest" | "level" | "streak" | "alert" | "cheer";

export const BUDDY_EVENT = "navi:react";
const OFF_KEY = "navi.buddy.off";
export const TOGGLE_EVENT = "navi:buddy-toggle";

export const naviReact = (moment: BuddyMoment) => window.dispatchEvent(new CustomEvent(BUDDY_EVENT, { detail: moment }));

export const buddyOn = () => localStorage.getItem(OFF_KEY) !== "1";
export function setBuddyOn(on: boolean) {
  if (on) localStorage.removeItem(OFF_KEY);
  else localStorage.setItem(OFF_KEY, "1");
  window.dispatchEvent(new Event(TOGGLE_EVENT));
}

/** The two kinds of skin art: the moving sprite, or the 3D render. */
export type BuddyStyle = "animated" | "render";
export const buddyStyle = (): BuddyStyle => (localStorage.getItem("navi.buddy.style") === "render" ? "render" : "animated");
export function setBuddyStyle(style: BuddyStyle) {
  localStorage.setItem("navi.buddy.style", style);
  window.dispatchEvent(new Event(TOGGLE_EVENT));
}
