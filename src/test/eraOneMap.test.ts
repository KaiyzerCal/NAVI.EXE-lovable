import { describe, it, expect } from "vitest";
import { MAP, NEW_EXPLORE, PROGRAMS, step, sync, tileAt, WIDTH } from "@/lib/eraOneMap";
import { newSave, startFight } from "@/lib/eraTwo";

describe("the digital world", () => {
  it("is a square-edged map you start on open ground in", () => {
    expect(MAP.every((r) => r.length === WIDTH)).toBe(true);
    expect(tileAt(NEW_EXPLORE.x, NEW_EXPLORE.y)).toBe(".");
  });
  it("can reach every relay, cache and the Core once the gate is open", () => {
    const e = { ...NEW_EXPLORE, relays: ["a", "b", "c"] };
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
    for (const t of ["R", "C", "I", "D", "1", "9"]) expect(touched.has(t)).toBe(true);
    expect(MAP.join("").split("R").length - 1).toBe(3);
  });
  it("meets programs only in the grass, and logs them", () => {
    const e = { ...NEW_EXPLORE, x: 15, y: 25 };
    const wild = step(e, 0, -1, 0, 0);
    expect(wild.event).toEqual({ kind: "wild", name: "BLOT" });
    expect(wild.e.met).toEqual(["BLOT"]);
    expect(step(NEW_EXPLORE, 1, 0, 0, 0).event.kind).toBe("none");
    expect(new Set(PROGRAMS.map((p) => p.zone))).toEqual(new Set([1, 2, 3]));
  });
  it("syncs a weak program and punishes a miss", () => {
    const f = startFight(newSave(0), 1, 1, 0);
    expect(sync({ ...f, foe: 1 }, 0.5).over).toBe("won");
    expect(sync(f, 0.5).hp).toBeLessThan(f.hp);
  });
});
