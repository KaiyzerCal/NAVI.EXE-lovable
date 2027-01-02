import { describe, expect, it } from "vitest";
import { income, newTown, Town } from "./town";
import { LANDS, settle, trade, whyNot } from "./world";

const rich = { crystals: 99999, essence: 99999 };
const grown = (level: number): Town => { const t = newTown(0); return { ...t, camps: 10, built: [...t.built.map((b) => (b.kind === "hall" ? { ...b, level } : b)), { id: 20, kind: "harbor" as const, x: 2, y: 2, level: 1 }] }; };

describe("world map", () => {
  it("opens outward, one land at a time, as the hall grows", () => {
    expect(whyNot(newTown(0), rich, "shoals")).toMatch("Town Hall 2");
    expect(whyNot(grown(10), rich, "reef")).toMatch("Driftwood");
    const [, t] = settle(rich, grown(10), "shoals");
    expect(whyNot(t, rich, "reef")).toBeNull();
    expect(trade(t)).toBe(10);
    expect(income(t)).toBe(income(grown(10)) + 10);
  });
  it("can all be settled by a grown town", () => {
    let t = grown(10);
    for (const l of LANDS) t = settle(rich, t, l.id)[1];
    expect(Object.keys(t.lands!).length).toBe(LANDS.length);
  });
});
