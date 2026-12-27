import { describe, it, expect } from "vitest";
import { withoutDoubleXp } from "@/lib/chatActions";

describe("withoutDoubleXp", () => {
  const xp = { type: "award_xp", params: { amount: 50 } };
  it("drops the extra award when finishing a quest or journaling", () => {
    for (const type of ["complete_quest", "complete_quest_by_name", "create_journal"])
      expect(withoutDoubleXp([{ type }, xp]).map((a) => a.type)).toEqual([type]);
  });
  it("keeps an award that stands on its own", () => {
    expect(withoutDoubleXp([{ type: "create_quest" }, xp])).toHaveLength(2);
  });
});
