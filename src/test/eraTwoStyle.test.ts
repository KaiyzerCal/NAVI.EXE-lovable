import { describe, expect, it } from "vitest";
import { FLOOR, haul, IDLE, startRun, stepRun, ZONES } from "@/lib/wilds";
import { active, cast, endTurn, reachable, ROWS, startField, targets, think, walk } from "@/lib/tactics";
import { makeMon, SPECIES } from "@/lib/monsters";

const play = (r: ReturnType<typeof startRun>, input: Partial<typeof IDLE>, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 30) r = stepRun(r, { ...IDLE, ...input }, 1 / 30, () => 0.5);
  return r;
};

describe("adventure zones", () => {
  it("runs, jumps and lands", () => {
    let r = startRun("shore", 5, 0);
    r = play(r, { right: true }, 0.5);
    expect(r.x).toBeGreaterThan(100);
    r = play(r, { jump: true }, 0.2);
    expect(r.y).toBeLessThan(FLOOR);
    r = play(r, {}, 1.5);
    expect(r.y).toBeLessThanOrEqual(FLOOR);
    expect(r.grounded).toBe(true);
  });
  it("beats monsters, drops crystals you pick up, and opens five zones", () => {
    let r = startRun("shore", 30, 5);
    const m = r.mobs[0];
    r = { ...r, x: m.x - 30, safe: 99 };
    r = play(r, { attack: true }, 1);
    expect(r.kills).toBeGreaterThanOrEqual(1);
    r = play(r, { right: true }, 0.6);
    expect(haul(r).crystals).toBeGreaterThan(0);
    expect(ZONES.length).toBe(5);
    for (const z of ZONES) expect(SPECIES[z.boss.skin]).toBeTruthy();
  });
  it("knocks you out and halves the haul", () => {
    let r = startRun("rift", 1, 0);
    r = { ...r, hp: 1, safe: 0, crystals: 40, x: r.mobs[0].x };
    r = stepRun(r, IDLE, 1 / 30);
    expect(r.over).toBe(true);
    expect(haul(r).crystals).toBe(20);
  });
});

describe("grid battles", () => {
  const field = () => startField([makeMon("NAVI", 30)], [makeMon("AQUACAT", 5)], "Go", 0.3);
  it("limits walking and reach", () => {
    let f = field();
    while (active(f).side !== "mine") f = endTurn(f);
    expect(targets(f, "Ping")).toHaveLength(0);
    for (const k of reachable(f, active(f).id).keys()) expect(ROWS - 1 - Number(k.split(",")[1])).toBeLessThanOrEqual(3);
    const [x, y] = [...reachable(f, active(f).id).keys()][0].split(",").map(Number);
    expect(active(walk(f, x, y)).x).toBe(x);
    expect(walk(f, 0, 0)).toBe(f);
  });
  it("plays itself to a finish", () => {
    let f = field();
    for (let i = 0; i < 400 && !f.over; i++) f = think(f, 0.5);
    expect(f.over).toBe("won");
    expect(cast(f, "Ping", 10, 0.5)).toBe(f);
  });
});
