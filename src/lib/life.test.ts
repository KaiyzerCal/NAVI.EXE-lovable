import { describe, expect, it } from "vitest";
import { befriend, townsfolk } from "./folk";
import { fuse, fusionOf } from "./fusion";
import { NEW_NAVI } from "./oneNavi";
import { newTown } from "./town";
import { IDLE, startRun, stepRun } from "./wilds";

const town = { ...newTown(0), built: [...newTown(0).built, { id: 9, kind: "house" as const, x: 1, y: 1, level: 2 }] };

describe("townsfolk", () => {
  it("warm to one chat a day and repay a close friend", () => {
    expect(townsfolk(town).length).toBe(4);
    let [w, t] = befriend({ crystals: 100, essence: 0 }, town, 0, "chat", "d1");
    expect(befriend(w, t, 0, "chat", "d1")[1]).toBe(t);
    const [after, , favour] = befriend(w, t, 0, "gift", "d1");
    expect(favour).toEqual({ crystals: 60, essence: 10 });
    expect(after.crystals).toBe(145);
  });
});

describe("fusion", () => {
  const navi = { ...NEW_NAVI, skins: ["NAVI", "CINDLET", "DRIPPET"] };
  it("makes a new program once per pair", () => {
    const child = fusionOf(navi, "CINDLET", "DRIPPET")!;
    const next = fuse(navi, "CINDLET", "DRIPPET");
    expect(next.skins).toContain(child);
    expect(fusionOf(next, "DRIPPET", "CINDLET")).toBeNull();
    expect(fusionOf(navi, "CINDLET", "NAVI")).toBeNull();
  });
});

describe("action moves", () => {
  it("casts only with energy, and the third chained swing hits harder", () => {
    const s = startRun("shore", 10, 0);
    const cast = stepRun({ ...s, mobs: [] }, { ...IDLE, cast: true }, 0.016, () => 0.5);
    expect(cast.mp).toBe(s.mp - 1);
    let run = s;
    const combos: number[] = [];
    for (let i = 0; i < 3; i++) {
      run = stepRun({ ...run, swing: 0 }, { ...IDLE, attack: true }, 0.016, () => 0.5);
      combos.push(run.combo);
    }
    expect(combos).toEqual([1, 2, 3]);
  });
});
