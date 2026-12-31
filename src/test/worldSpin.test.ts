import { describe, expect, it } from "vitest";
import { project, unproject } from "@/components/oasis/OasisWorld";

describe("turning the world", () => {
  it("leaves the unturned view as it was", () => {
    expect(project(1, 0, 0, 90)).toEqual([90, 45]);
  });
  it("goes all the way round", () => {
    const [x, y] = project(2, 1, 360, 90);
    expect(x).toBeCloseTo(90); expect(y).toBeCloseTo(135);
  });
  it("finds the same ground again from the screen", () => {
    const [x, y] = unproject(...project(3, -2, 135, 56), 135, 56);
    expect(x).toBeCloseTo(3); expect(y).toBeCloseTo(-2);
  });
});
