import { describe, expect, it } from "vitest";
import { AP, Battle, current, endTurn, moveTo, reachable, think, Unit, use } from "@/lib/tactics";

const unit = (id: string, side: "mine" | "foe", x: number, y: number, hp = 40): Unit => ({
  id, name: id, side, x, y, hp, maxHp: 40, atk: 10, ap: AP, mp: 3,
  abilities: [{ id: "hit", name: "Hit", ap: 3, min: 1, max: 1, power: 1 }],
});
const battle = (units: Unit[], blocked: string[] = []): Battle => ({ units, turn: 0, blocked, size: 6, over: null });

describe("grid battles", () => {
  it("moves no further than MP and never through walls or units", () => {
    const b = battle([unit("a", "mine", 0, 0), unit("b", "foe", 1, 0)], ["0,1"]);
    expect(reachable(b).size).toBe(0);
    const open = battle([unit("a", "mine", 0, 0), unit("b", "foe", 5, 5)]);
    expect(moveTo(open, { x: 5, y: 0 })).toBe(open);
    expect(current(moveTo(open, { x: 2, y: 1 })).mp).toBe(0);
  });

  it("spends AP on a hit in range and wins when the last foe falls", () => {
    const b = battle([unit("a", "mine", 0, 0), unit("b", "foe", 1, 0, 5)]);
    const { battle: after, hit } = use(b, "hit", { x: 1, y: 0 }, 0.5);
    expect(hit).toEqual({ unit: "b", amount: 5, heal: false, down: true });
    expect(after.units[0].ap).toBe(AP - 3);
    expect(after.over).toBe("won");
    expect(use(b, "hit", { x: 3, y: 0 }, 0.5).hit).toBeNull();
  });

  it("skips the fallen when passing the turn", () => {
    const b = battle([unit("a", "mine", 0, 0), unit("b", "foe", 1, 0, 0), unit("c", "foe", 4, 4)]);
    expect(current(endTurn(b)).id).toBe("c");
  });

  it("has programs close in, then attack", () => {
    const b = battle([unit("f", "foe", 5, 0), unit("a", "mine", 0, 0)]);
    const first = think(b);
    expect(first).toEqual({ type: "move", to: { x: 2, y: 0 } });
    const close = battle([unit("f", "foe", 1, 0), unit("a", "mine", 0, 0)]);
    expect(think(close)).toEqual({ type: "use", ability: "hit", at: { x: 0, y: 0 } });
  });
});
