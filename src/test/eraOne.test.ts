import { describe, it, expect } from "vitest";
import { advance, heldName, keepDaily, lineFor, loadSave, NEW_SAVE } from "@/lib/eraOne";
import { act, Fight, newSave, startFight } from "@/lib/eraTwo";

describe("era 1 opening", () => {
  it("drops inner letters and gives one back", () => {
    expect(heldName("Cal")).toBe("C_l");
    expect(heldName("Cal", 1)).toBe("Cal");
    expect(heldName("Johnathon")).toBe("J___athon");
    expect(heldName("Al")).toBe("Al");
  });
  it("never fails the first day", () => {
    expect(lineFor({ ...NEW_SAVE, step: "ask", name: "Cal", smaller: 1 })).toContain("make it smaller");
  });
  it("starts over from a broken save", () => {
    expect(loadSave("{nope")).toEqual(NEW_SAVE);
    expect(loadSave(JSON.stringify({ step: "wait", name: "Cal" })).step).toBe("wait");
  });
  it("gives the whole name back by the time the last door opens", () => {
    let s = { ...NEW_SAVE, name: "Johnathon" };
    for (let i = 0; i < 6; i++) s = advance(s);
    expect([s.chapter, heldName(s.name, s.letters)]).toEqual(["done", "Johnathon"]);
  });
  it("counts one kept promise a day and forgives a gap", () => {
    let s = keepDaily(NEW_SAVE, new Date(2027, 0, 1, 9));
    expect(keepDaily(s, new Date(2027, 0, 1, 22))).toBe(s);
    s = keepDaily(s, new Date(2027, 0, 2, 9));
    expect(s.streak).toBe(2);
    expect(keepDaily(s, new Date(2027, 0, 5)).streak).toBe(1);
  });
  it("keeps both door fights winnable", () => {
    for (const second of [false, true]) {
      for (let seed = 1; seed <= 60; seed++) {
        let x = seed * 7919;
        const roll = () => (x = (x * 16807) % 2147483647) / 2147483647;
        const save = newSave(0);
        if (second) save.levels = { mine: 1, forge: 2, dome: 2, gate: 2 };
        let f: Fight = startFight(save, second ? 3 : 1, second ? 2 : 1, roll());
        for (let i = 0; i < 60 && !f.over; i++) f = act(f, f.winding ? "guard" : f.charge >= 3 ? "burst" : "strike", [], roll());
        expect(f.over).toBe("won");
      }
    }
  });
});
