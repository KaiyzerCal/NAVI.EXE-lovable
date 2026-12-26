import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NAVI_SKILL_UNLOCKS } from "@/lib/naviSkillUnlocks";
import { stageFromLevel, stageRank } from "@/lib/classEvolution";

describe("navi skills", () => {
  it("has 30, in level order, one per level", () => {
    expect(NAVI_SKILL_UNLOCKS).toHaveLength(30);
    const levels = NAVI_SKILL_UNLOCKS.map((s) => s.level);
    expect(levels).toEqual([...new Set(levels)].sort((a, b) => a - b));
  });
  it("chat function uses the same list", () => {
    expect(readFileSync("supabase/functions/_shared/naviSkillUnlocks.ts", "utf8")).toBe(readFileSync("src/lib/naviSkillUnlocks.ts", "utf8"));
  });
});

describe("class stages", () => {
  it("advances every 5 levels, 20 in all", () => {
    expect([1, 5, 6, 100].map(stageFromLevel)).toEqual([1, 1, 2, 20]);
    expect([1, 6, 11, 26, 100].map(stageRank)).toEqual(["I", "II", "I", "I", "V"]);
  });
});
