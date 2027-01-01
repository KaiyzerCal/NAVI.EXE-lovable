import { describe, expect, it } from "vitest";
import * as T from "@/lib/town";
import { ensureTown, gatherTown, inTown, newSave, rushTown } from "@/lib/eraTwo";

const rich = { crystals: 1e6, essence: 1e6 };
const freeTile = (t: T.Town) => {
  for (let x = 0; x < T.GRID; x++) for (let y = 0; y < T.GRID; y++) if (T.onLand(T.hallLevel(t), x, y) && !T.at(t, x, y)) return [x, y] as const;
  throw new Error("full");
};

describe("town", () => {
  it("opens more land and new buildings as the hall rises", () => {
    let t = T.newTown(0);
    expect(T.whyNotBuild(t, rich, "lab")).toMatch("Town Hall 5");
    const before = T.landSize(T.hallLevel(t));
    const [w, up] = T.upgradeBuilding(rich, t, T.hallOf(t).id, 0);
    expect(w.essence).toBeLessThan(rich.essence);
    expect(T.hallLevel(up)).toBe(1); // still building
    t = T.finishWork(up, 0, true);
    expect(T.hallLevel(t)).toBe(2);
    expect(T.landSize(2)).toBeGreaterThan(before);
  });

  it("can be grown all the way to the top", () => {
    let t = T.newTown(0);
    for (let round = 0; round < 60; round++) {
      for (const kind of Object.keys(T.DEFS) as T.Kind[]) {
        if (T.DEFS[kind].levels && !T.owned(t, kind) && !T.whyNotBuild(t, rich, kind)) t = T.build(rich, t, kind, ...freeTile(t))[1];
      }
      for (const b of t.built) t = T.finishWork(T.upgradeBuilding(rich, t, b.id, 0)[1], 0, true);
    }
    expect(T.hallLevel(t)).toBe(T.MAX_HALL);
    expect(T.canEndEra({ ...t, raids: 5 })).toBe(true);
    expect(T.staticReset(t, 0).cycle).toBe(1);
  });

  it("digs crystals over time up to what the stores hold", () => {
    const t = T.newTown(0);
    expect(T.waiting(t, 3_600_000)).toBe(T.income(t));
    expect(T.waiting(t, 1e12)).toBe(T.capacity(t));
  });

  it("raids reward a strong town and damage a weak one, which can be repaired", () => {
    const t = T.newTown(0);
    const [, won, good] = T.fightRaid({ crystals: 100, essence: 0 }, t, 60, 3, 0, 0.5);
    expect(good.won).toBe(true);
    expect(won.raids).toBe(1);
    const [w, lost, bad] = T.fightRaid({ crystals: 100, essence: 0 }, { ...t, raids: 20 }, 1, 0, 0, 0.5);
    expect(bad.won).toBe(false);
    expect(w.crystals).toBe(85);
    const broken = lost.built.find((b) => b.broken)!;
    expect(T.repair(rich, lost, broken.id)[1].built.some((b) => b.broken)).toBe(false);
  });

  it("gives an old island save its town and keeps its levels and decorations", () => {
    const old = { ...newSave(0), levels: { mine: 3, forge: 2, dome: 2, gate: 1 }, decor: { 0: "lamp" as const } };
    const s = ensureTown(old, 0);
    expect(s.levels).toEqual(old.levels);
    expect(Object.values(s.decor)).toEqual(["lamp"]);
    expect(gatherTown(s, 3_600_000).crystals).toBeGreaterThan(s.crystals);
    const built = inTown({ ...s, ...rich }, (w, t) => T.build(w, t, "house", ...freeTile(t)), true);
    expect(built.upgrades).toBe(1);
    expect(rushTown(built, 0, true)).toBe(built);
  });
});
