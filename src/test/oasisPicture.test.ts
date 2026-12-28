import { describe, expect, it } from "vitest";
import { picturePrompt } from "../../supabase/functions/_shared/oasisPicture";

describe("Oasis pictures", () => {
  it("draws only from the design's own words", () => {
    const prompt = picturePrompt({ look: "a tall lamp", color: "gold", private_notes: "SECRET" });
    expect(prompt).toContain("look: a tall lamp");
    expect(prompt).not.toContain("SECRET");
  });
});
