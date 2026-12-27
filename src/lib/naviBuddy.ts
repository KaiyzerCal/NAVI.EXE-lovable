import type { BuddyMoment } from "@/lib/naviEmotes";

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

export const buddyRoams = () => localStorage.getItem("navi.buddy.still") !== "1";
export function setBuddyRoams(roams: boolean) {
  if (roams) localStorage.removeItem("navi.buddy.still");
  else localStorage.setItem("navi.buddy.still", "1");
  window.dispatchEvent(new Event(TOGGLE_EVENT));
}
