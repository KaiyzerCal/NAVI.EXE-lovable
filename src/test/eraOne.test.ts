import { describe, it, expect } from "vitest";
import { heldName, lineFor, loadSave, NEW_SAVE } from "@/lib/eraOne";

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
});
