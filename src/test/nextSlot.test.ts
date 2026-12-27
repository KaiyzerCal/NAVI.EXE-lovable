import { describe, it, expect } from "vitest";
import { nextSlot } from "@/lib/nextSlot";

describe("nextSlot", () => {
  it("offers this evening early in the day and tomorrow morning later", () => {
    expect(nextSlot(new Date(2026, 11, 27, 10)).at.getHours()).toBe(18);
    const late = nextSlot(new Date(2026, 11, 27, 20)).at;
    expect([late.getDate(), late.getHours()]).toEqual([28, 9]);
  });
});
