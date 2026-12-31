import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanLines } from "@/lib/lines";
import { GESTURES, inVoice, PERSONALITIES } from "@/lib/naviEmotes";

describe("Navi talk", () => {
  it("keeps only short, real lines", () => {
    expect(cleanLines({ idle: [" Hi  there ", 3, "", "x".repeat(90)], poke: "no", other: ["a"] })).toEqual({ idle: ["Hi there"] });
  });
  it("uses its own words when it has them", () => {
    const habit = PERSONALITIES.HYPE.habits[0];
    expect(inVoice(habit, ["Mine."]).say).toBe("Mine.");
    expect(inVoice(habit, []).say).toBe(habit.say);
  });
  it("only asks for gestures that exist", () => {
    for (const p of Object.values(PERSONALITIES)) for (const h of p.habits) expect(GESTURES[h.gesture]).toBeDefined();
  });
  it("cleans lines the same way on the server", () => {
    expect(readFileSync("src/lib/lines.ts", "utf8")).toBe(readFileSync("supabase/functions/_shared/lines.ts", "utf8"));
  });
});
