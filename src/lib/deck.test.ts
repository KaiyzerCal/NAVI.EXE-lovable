import { describe, expect, it } from "vitest";
import { bondEdge, cardsFrom, deckOf, grow, playCard, pool, toggleMove } from "./deck";
import { movesOf, startBattle, turn, makeMon } from "./monsters";
import { naviMon, NEW_NAVI } from "./oneNavi";
import { newSave, startFight } from "./eraTwo";

describe("command deck", () => {
  it("unlocks moves as real quests are finished", () => {
    expect(pool(NEW_NAVI, 0)).not.toContain("Overload");
    expect(pool(NEW_NAVI, 10)).toContain("Overload");
  });
  it("takes the chosen moves into battle, and keeps an attack", () => {
    const n = { ...NEW_NAVI, deck: ["Overload", "Patch"] };
    expect(movesOf(naviMon(n))).toEqual(["Overload", "Patch"]);
    expect(toggleMove(n, deckOf(n), "Overload")).toBe(n);
  });
});

describe("skill cards", () => {
  const cards = cardsFrom([{ name: "Running", level: 4, category: "physical" }, { name: "Listening", level: 2, category: "social" }]);
  it("turns real skills into cards, strongest first", () => {
    expect(cards.map((c) => [c.name, c.kind])).toEqual([["Running", "strike"], ["Listening", "mend"]]);
  });
  it("cuts into a program in both kinds of fight", () => {
    const f = startFight(newSave(0), 1, 1, 0);
    expect(playCard(f, cards[0]).foe).toBeLessThan(f.foe);
    const b = startBattle([naviMon(NEW_NAVI)], [makeMon("CINDLET", 5)], { wild: true });
    const after = turn(b, [{ kind: "card", name: "Running", effect: "strike", power: 0.32 }], () => 0.5);
    expect(after.theirs[0].hp).toBeLessThan(b.theirs[0].hp);
  });
});

describe("bond", () => {
  it("counts only a few talks a day and grows with quests", () => {
    let n = NEW_NAVI;
    for (let i = 0; i < 9; i++) n = grow(n, "talks", "d1");
    expect(n.bond!.talks).toBe(3);
    for (let i = 0; i < 12; i++) n = grow(n, "quests", "d1");
    expect(bondEdge(n)).toBe(1);
  });
});
