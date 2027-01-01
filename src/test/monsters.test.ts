import { describe, it, expect } from "vitest";
import { DEX, effect, gainXp, makeMon, movesOf, MOVES, SPECIES, spoils, startBattle, stats, turn, xpNeeded } from "@/lib/monsters";
import { draw } from "@/lib/pixelMon";

const calm = () => 0.5;
const strike = (move: string, target = 0) => ({ kind: "move" as const, move, target });

describe("the creature rules", () => {
  it("has 48 species and three legends whose evolutions and moves all exist", () => {
    expect(DEX.length).toBe(48);
    for (const n of DEX) {
      const s = SPECIES[n];
      if (s.evolves) expect(DEX).toContain(s.evolves.to);
      for (const [, m] of s.learns) expect(MOVES[m]).toBeTruthy();
    }
  });
  it("gives every species its own picture", () => {
    expect(new Set(DEX.map((n) => JSON.stringify(draw(n)))).size).toBe(DEX.length);
  });
  it("knows what beats what", () => {
    expect([effect("flame", "growth"), effect("flame", "flow"), effect("plain", "flow")]).toEqual([2, 0.5, 1]);
  });
  it("learns, levels and evolves", () => {
    let m = makeMon("CINDLET", 13);
    m = gainXp(m, xpNeeded(13)).mon;
    expect([m.level, m.species, m.name]).toEqual([14, "CINDERAK", "CINDERAK"]);
    expect(movesOf(makeMon("CINDLET", 40)).length).toBe(4);
    expect(m.hp).toBe(stats(m).hp);
  });
  it("fights to a finish and pays experience", () => {
    let b = startBattle([makeMon("CINDLET", 30)], [makeMon("NODLING", 5)], { wild: true });
    b = turn(b, [strike("Spark")], calm);
    expect(b.over).toBe("won");
    expect(spoils(b).team[0].xp + spoils(b).team[0].level).toBeGreaterThan(30);
  });
  it("sends in the next one, and loses when none are left", () => {
    let b = startBattle([makeMon("BLIPIX", 2), makeMon("BLOT", 2)], [makeMon("WARDOG", 40)]);
    b = turn(b, [strike("Ping")], calm);
    expect(b.mine[b.out.mine[0]].species).toBe("BLOT");
    expect(turn(b, [strike("Ping")], calm).over).toBe("lost");
    expect(turn(b, [{ kind: "run" }], calm).over).toBeNull();
  });
  it("fields two a side with abilities from Era 2", () => {
    const b = startBattle([makeMon("NAVI", 10), makeMon("GOLEM", 10)], [makeMon("BANSHEE", 10), makeMon("TEMPEST", 10)], { doubles: true, abilities: true });
    expect([b.out.mine.length, b.out.theirs.length, b.mine[0].atkDown]).toEqual([2, 2, 1]);
    const after = turn(b, [strike("Ping"), strike("Ping", 1)], calm);
    expect(after.theirs[0].hp).toBeLessThan(b.theirs[0].hp);
    expect(after.theirs[1].hp).toBeLessThan(b.theirs[1].hp);
  });
});
