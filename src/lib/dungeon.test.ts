import { describe, expect, it } from "vitest";
import { begin, Dir, DUNGEONS, Run, SIZE, step } from "./dungeon";

const DIRS: Dir[] = ["up", "down", "left", "right"];
const mark = (r: Run) => [r.room, r.x, r.y, r.keys, r.tools.join(), [...r.done].filter((d) => !d.endsWith("clear")).sort().join(";"), [...r.blocks].sort().join(";"), r.bossHp].join("|");

/** Walk every reachable position, wisps aside, until the guardian falls. */
function solve(id: string): number | null {
  const start = { ...begin(id), wisps: [] };
  const seen = new Set([mark(start)]);
  let queue: Run[] = [start];
  for (let depth = 1; queue.length && depth < 600; depth++) {
    const next: Run[] = [];
    for (const r of queue) for (const d of DIRS) {
      const n = { ...step(r, d), wisps: [] };
      if (n.over === "won") return depth;
      const k = mark(n);
      if (!seen.has(k)) { seen.add(k); next.push(n); }
    }
    queue = next;
  }
  return null;
}

describe("dungeons", () => {
  it("has well formed rooms", () => {
    for (const d of Object.values(DUNGEONS)) for (const rows of Object.values(d.rooms)) {
      expect(rows.length).toBe(SIZE);
      for (const row of rows) expect(row.length).toBe(SIZE);
    }
  });
  it.each(Object.keys(DUNGEONS))("can be finished: %s", (id) => {
    expect(solve(id)).toBeGreaterThan(20);
  }, 120_000);
});
