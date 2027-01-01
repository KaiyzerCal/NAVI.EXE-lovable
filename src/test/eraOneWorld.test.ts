import { describe, expect, it } from "vitest";
import { canReset, countQuests, NEW_WORLD, newDay, restore, settle } from "@/lib/eraOneWorld";

describe("era 1 world", () => {
  it("counts each finished quest once", () => {
    let w = countQuests(NEW_WORLD, ["aaaaaaaa-1"]);
    expect(w.sparks).toBe(0);
    w = countQuests(w, ["aaaaaaaa-1", "bbbbbbbb-2"]);
    expect([w.sparks, w.static]).toEqual([1, 25]);
    expect(countQuests(countQuests(w, ["aaaaaaaa-1"]), ["bbbbbbbb-2"])).toBe(w);
  });
  it("lets static creep back by the day, capped after a long break", () => {
    const w = newDay(newDay(NEW_WORLD, "2027-01-01"), "2027-02-01");
    expect([w.static, w.waiting]).toEqual([76, 3]);
  });
  it("opens the reset only after enough restoring and fighting, and can always get there", () => {
    let w = NEW_WORLD;
    for (let i = 0; i < 40 && !canReset(w); i++) {
      w = countQuests({ ...w, seen: w.seen ?? [] }, [`quest${String(i).padStart(3, "0")}`]);
      w = restore(settle(w, "GOLEM"));
    }
    expect(canReset(w)).toBe(true);
    expect(w.dex).toEqual(["GOLEM"]);
  });
});
