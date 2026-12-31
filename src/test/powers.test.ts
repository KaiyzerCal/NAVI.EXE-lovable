import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canUse, POWERS, questIdeas } from "@/lib/powers";

describe("level powers", () => {
  it("unlocks by level, or with Elite or admin", () => {
    const plan = POWERS[0];
    expect(canUse(plan, 1, false, false)).toBe(false);
    expect(canUse(plan, plan.level, false, false)).toBe(true);
    expect(canUse(plan, 1, true, false)).toBe(true);
    expect(canUse(plan, 1, false, true)).toBe(true);
  });
  it("keeps only usable quest ideas", () => {
    expect(questIdeas({ quests: [{ name: " Run ", description: "x" }, { name: "" }, null] })).toEqual([{ name: "Run", description: "x" }]);
    expect(questIdeas("nonsense")).toEqual([]);
  });
  it("shows the same powers the server checks", () => {
    expect(readFileSync("src/lib/powers.ts", "utf8")).toBe(readFileSync("supabase/functions/_shared/powers.ts", "utf8"));
  });
});
