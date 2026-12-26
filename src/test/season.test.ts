import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SEASON_REWARDS, seasonTier } from "@/lib/season";

const sql = readFileSync("supabase/pending/finish_navi.sql", "utf8");
const list = (name: string) => sql.match(new RegExp(`${name} \\w+\\[\\] := array\\[([^\\]]+)\\]`))![1].split(",").map((s) => s.replace(/'/g, "").trim());

describe("season rewards", () => {
  it("match what the database pays", () => {
    expect(list("v_kinds")).toEqual(SEASON_REWARDS.map((r) => r.kind));
    expect(list("v_amounts").map(Number)).toEqual(SEASON_REWARDS.map((r) => r.amount));
  });
  it("start at tier 1 and stop at 30", () => {
    expect(seasonTier(0)).toBe(1);
    expect(seasonTier(100)).toBe(2);
    expect(seasonTier(999999)).toBe(30);
  });
});
