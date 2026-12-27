import { describe, expect, it } from "vitest";
import { GESTURES, PERSONALITIES, emoteFor, momentFor, type BuddyMoment } from "@/lib/naviEmotes";

const MOMENTS: BuddyMoment[] = ["quest", "level", "streak", "alert", "cheer", "message", "reward", "reminder", "mission", "spar", "win", "loss", "draw"];

describe("navi emotes", () => {
  it("every personality has a real gesture and a line for every moment", () => {
    for (const id of Object.keys(PERSONALITIES)) {
      for (const m of MOMENTS) {
        const emote = emoteFor(id, m);
        expect(GESTURES[emote.gesture]).toBeDefined();
        expect(emote.say).not.toBe("");
      }
      for (const habit of PERSONALITIES[id].habits) expect(GESTURES[habit.gesture]).toBeDefined();
    }
  });

  it("reads notifications", () => {
    expect(momentFor({ type: "NAVI", title: "Your NAVI won the spar", metadata: { key: "spar-done:1" } })).toBe("win");
    expect(momentFor({ type: "NAVI", title: "Your NAVI lost the spar", metadata: { key: "spar-done:1" } })).toBe("loss");
    expect(momentFor({ type: "NAVI", title: "x passed on a cheer", metadata: { key: "cheer:1" } })).toBe("cheer");
    expect(momentFor({ type: "DM" })).toBe("message");
    expect(momentFor({ type: "FOLLOW" })).toBe("alert");
  });

  it("falls back to Guardian", () => {
    expect(emoteFor("NOPE", "quest")).toEqual(emoteFor("GUARDIAN", "quest"));
  });
});
