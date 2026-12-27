import { describe, expect, it } from "vitest";
import { highestForm, shownForm } from "@/lib/evolution";

describe("evolution", () => {
  it("evolves at 15 and 25, armored at 35", () => {
    expect([14, 15, 24, 25, 34, 35].map(highestForm)).toEqual(["base", "stage2", "stage2", "stage3", "stage3", "armor"]);
  });
  it("keeps a picked form only once it is unlocked, except for the owner", () => {
    expect(shownForm(40, "stage2")).toBe("stage2");
    expect(shownForm(10, "armor")).toBe("base");
    expect(shownForm(10, "armor", true)).toBe("armor");
    expect(shownForm(16, null, true)).toBe("stage2");
  });
});
