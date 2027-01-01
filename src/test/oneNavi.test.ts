import { describe, it, expect } from "vitest";
import { capture, NEW_NAVI, naviMon, newestNavi, train, wear } from "@/lib/oneNavi";
import { movesOf, xpNeeded } from "@/lib/monsters";

describe("your one Navi", () => {
  it("levels up and keeps its level in any skin", () => {
    const n = train(NEW_NAVI, xpNeeded(5)).navi;
    expect([n.level, n.skin]).toEqual([6, "NAVI"]);
    const worn = wear(capture(n, "BLOT"), "BLOT");
    expect([worn.level, naviMon(worn).species, naviMon(worn).name]).toEqual([6, "BLOT", "Your Navi"]);
    expect(movesOf(naviMon(worn))).toContain("Noise");
  });
  it("only wears what it has captured, once each", () => {
    expect(wear(NEW_NAVI, "PYRELORD")).toBe(NEW_NAVI);
    const n = capture(NEW_NAVI, "BLOT");
    expect(capture(n, "BLOT")).toBe(n);
  });
  it("recovers from a save with a skin that no longer exists", () => {
    expect(newestNavi({ ...NEW_NAVI, skin: "GONE", skins: ["NAVI", "GONE"] }, null).skin).toBe("NAVI");
  });
});
