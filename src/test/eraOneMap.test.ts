import { describe, it, expect } from "vitest";
import { AREAS, canEnter, explorer, fly, HEIGHT, MAPS, NEW_EXPLORE, RELAYS, rivalTeam, step, tileAt, WIDTH } from "@/lib/eraOneMap";
import { SPECIES } from "@/lib/monsters";

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const OPPOSITE = { n: "s", s: "n", e: "w", w: "e" } as const;

/** Every square you can stand on, starting from the middle. */
function reach(area: string) {
  const seen = new Set(["7,7"]);
  const queue = [[7, 7]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!'."=ID'.includes(tileAt(area, nx, ny)) || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

describe("the digital world", () => {
  it("is a big region whose roads lead back the way they came", () => {
    expect(Object.keys(AREAS).length).toBeGreaterThanOrEqual(22);
    expect(RELAYS).toBe(8);
    for (const a of Object.values(AREAS)) {
      for (const [d, to] of Object.entries(a.exits)) expect([a.id, AREAS[to!].exits[OPPOSITE[d as "n"]]]).toEqual([a.id, a.id]);
    }
  });
  it("can walk up to everyone and out of every exit", () => {
    for (const a of Object.values(AREAS)) {
      expect(MAPS[a.id].length).toBe(HEIGHT);
      expect(MAPS[a.id].every((r) => r.length === WIDTH)).toBe(true);
      const seen = reach(a.id);
      const things: Record<string, number> = {};
      MAPS[a.id].forEach((row, y) => [...row].forEach((t, x) => {
        if (!/[RTMZCID1-9]/.test(t)) return;
        things[t] = (things[t] ?? 0) + 1;
        expect([a.id, t, DIRS.concat([[0, 0]]).some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`))]).toEqual([a.id, t, true]);
      }));
      expect([a.id, things.T ?? 0, things.I ?? 0]).toEqual([a.id, a.rivals?.length ?? 0, a.caches ?? 0]);
      const door = { n: "7,0", s: `7,${HEIGHT - 1}`, w: "0,7", e: `${WIDTH - 1},7` };
      for (const d of Object.keys(a.exits)) expect([a.id, d, seen.has(door[d as "n"])]).toEqual([a.id, d, true]);
    }
  });
  it("only names programs that exist", () => {
    for (const a of Object.values(AREAS)) {
      for (const s of [...(a.wild?.day ?? []), ...(a.wild?.night ?? [])]) expect([a.id, s, !!SPECIES[s]]).toEqual([a.id, s, true]);
      for (const t of [a.leader, ...(a.rivals ?? [])]) if (t) expect(rivalTeam(t).every((m) => SPECIES[m.species])).toBe(true);
    }
  });
  it("shuts gates until the badges are earned, and flies only to towns you know", () => {
    expect(canEnter(NEW_EXPLORE, "cave")).toMatch("2 badges");
    expect(canEnter(NEW_EXPLORE, "deep")).toBeTruthy();
    expect(canEnter({ ...NEW_EXPLORE, core: true }, "deep")).toBeNull();
    expect(fly(NEW_EXPLORE, "loop").area).toBe("boot");
    expect(fly({ ...NEW_EXPLORE, visited: ["boot", "loop"] }, "loop").area).toBe("loop");
  });
  it("walks from one place into the next, and meets programs in the grass", () => {
    const edge = { ...NEW_EXPLORE, x: 7, y: 1 };
    const over = step(edge, 0, -1, 1, 0);
    expect([over.e.area, over.e.y, over.event]).toEqual(["r1", HEIGHT - 2, { kind: "area", first: true }]);
    const y = MAPS.r1.findIndex((row, i) => i > 0 && row[3] === '"' && MAPS.r1[i - 1][3] !== "#");
    const x = 3;
    const inGrass = { ...NEW_EXPLORE, area: "r1", x, y: y - 1 };
    const wild = step(inGrass, 0, 1, 0, 0);
    if (tileAt("r1", x, y - 1) !== "#") expect(wild.event).toEqual({ kind: "wild", species: "PIXPUP", level: 3 });
    expect(step({ ...inGrass, jam: 5 }, 0, 1, 0, 0).event.kind).not.toBe("wild");
  });
  it("carries badges over from the smaller world", () => {
    const old = explorer({ relays: ["a", "b"], chips: 9, x: 3, y: 26 } as never);
    expect([old.area, old.relays, old.chips]).toEqual(["boot", ["loop", "root"], 9]);
  });
});
