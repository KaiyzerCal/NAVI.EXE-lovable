import { describe, expect, it } from "vitest";
import { picturePrompt } from "../../supabase/functions/_shared/oasisPicture";

describe("Oasis pictures", () => {
  it("draws from the design's own words and adds to the world when there is one", () => {
    const design = { look: "a tall lamp", color: "gold", private_notes: "SECRET" };
    expect(picturePrompt(design, false)).toContain("look: a tall lamp");
    expect(picturePrompt(design, false)).not.toContain("SECRET");
    expect(picturePrompt(design, true)).toContain("world so far");
  });
});
