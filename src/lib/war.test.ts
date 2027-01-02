import { describe, expect, it } from "vitest";
import { Army, deploy, home, KINDS, startWar, tick, train } from "./war";
import { newTown } from "./town";

function fight(camp: number, army: Army) {
  let w = startWar(camp, army);
  for (const k of KINDS.flatMap((k) => Array(army[k]).fill(k) as (typeof KINDS)[number][])) w = deploy(w, k, 1);
  while (!w.over) w = tick(w);
  return w;
}

describe("war", () => {
  it("a small army takes the first camp, and not the last", () => {
    const army = { guard: 3, ranger: 3, breaker: 2 };
    expect(fight(0, army).over).toBe("won");
    expect(fight(9, army).over).toBe("lost");
  });
  it("survivors come home", () => {
    const w = fight(0, { guard: 3, ranger: 3, breaker: 2 });
    expect(home(w).guard + home(w).ranger + home(w).breaker).toBeGreaterThan(0);
  });
  it("needs a barracks to train", () => {
    const t = newTown(0);
    expect(train({ crystals: 500, essence: 0 }, t, "guard")[1]).toBe(t);
  });
  it("can beat the final camp with a fully grown army", () => {
    expect(fight(9, { guard: 20, ranger: 20, breaker: 4 }).over).toBe("won");
  });
});
