import { describe, expect, it } from "vitest";
import { ROAM_SIZE, pickSpot, stepOut } from "@/lib/naviRoam";

describe("navi roaming", () => {
  const screen = { w: 390, h: 844 };

  it("only rests on an edge, never over the middle of the page", () => {
    for (let i = 0; i < 500; i++) {
      const { x, y } = pickSpot(screen);
      const bottom = y >= screen.h - ROAM_SIZE;
      const side = x <= 0 || x >= screen.w - ROAM_SIZE * 0.6;
      expect(bottom || side).toBe(true);
    }
  });

  it("steps fully into view to react", () => {
    const out = stepOut(screen, { x: -30, y: 830 });
    expect(out.x).toBeGreaterThanOrEqual(0);
    expect(out.y + ROAM_SIZE).toBeLessThanOrEqual(screen.h);
  });
});
