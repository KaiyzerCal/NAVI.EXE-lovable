import { describe, expect, it } from "vitest";
import {
  act, canMove, chapterDone, chapterFor, collectMine, finishChapter, harvest, mineStock, newest,
  newSave, startFight, syncQuests, upgrade, winFight, Save, Fight, place, clearSlot, craft, assign, welcomeScout, mineRate, fighters,
} from "@/lib/eraTwo";

const T = 1_000_000_000;

describe("era two rules", () => {
  it("pays essence only for real quests finished after the first look", () => {
    let s = syncQuests(newSave(T), 40);
    expect(s.essence).toBe(60);
    s = syncQuests(s, 42);
    expect([s.essence, s.quests]).toEqual([120, 2]);
    expect(syncQuests(s, 10)).toBe(s);
  });

  it("upgrades only when affordable and banks the mine first", () => {
    const s = { ...newSave(T), crystals: 30, essence: 30 };
    const up = upgrade(s, "mine", T + 3_600_000);
    expect(up.levels.mine).toBe(2);
    expect(up.crystals).toBe(6);
    expect(upgrade(up, "mine", T)).toBe(up);
  });

  it("caps the mine and does not pay twice", () => {
    const s = newSave(T);
    expect(mineStock(s, T + 100 * 3_600_000)).toBe(24);
    const got = collectMine(s, T + 3_600_000);
    expect(mineStock(got, T + 3_600_000)).toBe(0);
  });

  it("makes a harvested patch wait", () => {
    const s = harvest(newSave(T), "a", T);
    expect(harvest(s, "a", T + 60_000)).toBe(s);
    expect(harvest(s, "a", T + 11 * 60_000).harvests).toBe(2);
  });

  it("lets a level 1 player beat tier 1 by guarding the wind-ups", () => {
    for (let seed = 1; seed <= 40; seed++) {
      let x = seed;
      const roll = () => (x = (x * 16807) % 2147483647) / 2147483647;
      let f: Fight = startFight(newSave(T), 1, 1, roll());
      for (let i = 0; i < 40 && !f.over; i++) {
        f = act(f, f.winding ? "guard" : f.charge >= 3 ? "burst" : "strike", [], roll());
      }
      expect(f.over).toBe("won");
    }
  });

  it("only lets a partner help once, and fills the dome by its size", () => {
    const s: Save = { ...newSave(T), partners: ["AQUACAT"] };
    const f = act(startFight(s, 5, 1, 0), "assist", s.partners, 0.1);
    expect(canMove(f, "assist", s.partners)).toBe(false);
    const won = winFight(s, { ...f, over: "won", rogue: "FROSTFOX" });
    expect(won.partners).toEqual(["AQUACAT"]);
    expect(won.wins).toBe(1);
  });

  it("moves the story forward and never runs out", () => {
    let s = newSave(T);
    expect(finishChapter(s, 1)).toBe(s);
    s = harvest(harvest(s, "a", T), "b", T);
    expect(chapterDone(s, 1)).toBe(true);
    s = finishChapter(s, 1);
    expect(s.chapter).toBe(1);
    for (let i = 0; i < 60; i++) {
      const [have, need] = chapterFor(i, 30).count(s);
      expect(need).toBeGreaterThan(0);
      expect(have).toBeLessThanOrEqual(need);
    }
  });

  it("keeps the newest save", () => {
    const a = { ...newSave(T), updatedAt: 5, crystals: 1 };
    const b = { ...newSave(T), updatedAt: 9, crystals: 2 };
    expect(newest(a, b, T).crystals).toBe(2);
    expect(newest(null, null, T).chapter).toBe(0);
  });
  it("builds, removes for half, and never stacks a slot", () => {
    const s = { ...newSave(T), crystals: 100, essence: 100 };
    const a = place(s, 0, "fountain");
    expect(place(a, 0, "lamp")).toBe(a);
    expect(startFight(a, 1, 1, 0).maxHp).toBe(startFight(s, 1, 1, 0).maxHp + 12);
    expect(clearSlot(a, 0).crystals).toBe(70);
  });
  it("only crafts up to the forge level", () => {
    const s = { ...newSave(T), crystals: 500, essence: 500 };
    const one = craft(s, "blade");
    expect(one.gear.blade).toBe(1);
    expect(craft(one, "blade")).toBe(one);
  });
  it("sends partners to work and brings scouts home once", () => {
    const s: Save = { ...newSave(T), partners: ["GOLEM", "AQUACAT"] };
    const m = assign(s, "GOLEM", "mine", T);
    expect([mineRate(m), fighters(m)]).toEqual([9, ["AQUACAT"]]);
    const out = assign(m, "AQUACAT", "scout", T);
    expect(welcomeScout(out, "AQUACAT", T + 1)).toBe(out);
    const home = welcomeScout(out, "AQUACAT", T + 31 * 60_000);
    expect(welcomeScout(home, "AQUACAT", T + 32 * 60_000)).toBe(home);
  });
});
