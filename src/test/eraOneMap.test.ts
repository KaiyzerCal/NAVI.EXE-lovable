import { describe, it, expect } from "vitest";
import { adopt, LEADERS, MAP, NEW_EXPLORE, rewardQuest, RIVALS, step, tileAt, WIDTH } from "@/lib/eraOneMap";
import { makeMon } from "@/lib/monsters";

describe("the digital world", () => {
  it("is a square-edged map you start on open ground in", () => {
    expect(MAP.every((r) => r.length === WIDTH)).toBe(true);
    expect(tileAt(NEW_EXPLORE.x, NEW_EXPLORE.y)).toBe(".");
  });
  it("can reach every relay, cache and the Core once the gate is open", () => {
    const e = { ...NEW_EXPLORE, relays: Object.keys(LEADERS) };
    const seen = new Set([`${e.x},${e.y}`]);
    const queue = [e];
    const touched = new Set<string>();
    while (queue.length) {
      const at = queue.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        touched.add(tileAt(at.x + dx, at.y + dy));
        const next = step(at, dx, dy, 1, 0).e;
        const id = `${next.x},${next.y}`;
        if (!seen.has(id)) { seen.add(id); queue.push(next); }
      }
    }
    for (const t of ["R", "T", "M", "C", "I", "D", "1", "9"]) expect(touched.has(t)).toBe(true);
    const at = (c: string) => MAP.flatMap((r, y) => [...r].flatMap((t, x) => (t === c ? [`${x},${y}`] : []))).sort();
    expect(at("R")).toEqual(Object.keys(LEADERS).sort());
    expect(at("T")).toEqual(Object.keys(RIVALS).sort());
    // Every single one must be walkable up to, not just one of each.
    for (const c of ["R", "T", "I", "M", "1", "2", "3", "4", "5", "6", "7", "8", "9"]) {
      for (const id of at(c)) {
        const [x, y] = id.split(",").map(Number);
        expect([id, [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]].some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`))]).toEqual([id, true]);
      }
    }
  });
  it("meets programs only in the grass, by day and night", () => {
    const e = { ...NEW_EXPLORE, x: 15, y: 25 };
    const wild = step(e, 0, -1, 0, 0);
    expect(wild.event).toEqual({ kind: "wild", species: "PIXPUP", level: 3 });
    expect(wild.e.met).toEqual(["PIXPUP"]);
    expect(step(e, 0, -1, 0, 0, true).event).toMatchObject({ species: "BLOT" });
    expect(step(NEW_EXPLORE, 1, 0, 0, 0).event.kind).toBe("none");
  });
  it("keeps six on the team, boxes the rest, and trains them on real quests", () => {
    let e = NEW_EXPLORE;
    for (let i = 0; i < 7; i++) e = adopt(e, makeMon("BLOT", 5));
    expect([e.team.length, e.box.length]).toEqual([6, 1]);
    expect(rewardQuest(e).team[0].level).toBeGreaterThan(5);
  });
});
