import { describe, expect, it } from "vitest";
import { findPath } from "@/lib/walk";

const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < 5 && y < 5;

describe("walking the island", () => {
  it("takes the short way", () => {
    expect(findPath([0, 0], [2, 0], inside)).toEqual([[1, 0], [2, 0]]);
  });
  it("goes around what is in the way", () => {
    const path = findPath([0, 0], [2, 0], (x, y) => inside(x, y) && !(x === 1 && y < 2));
    expect(path.length).toBe(6);
    expect(path[path.length - 1]).toEqual([2, 0]);
  });
  it("stops beside a building", () => {
    const path = findPath([0, 0], [2, 2], (x, y) => inside(x, y) && !(x === 2 && y === 2));
    const [x, y] = path[path.length - 1];
    expect(Math.abs(x - 2) + Math.abs(y - 2)).toBe(1);
  });
  it("stays put when already there or boxed in", () => {
    expect(findPath([1, 1], [1, 1], inside)).toEqual([]);
    expect(findPath([1, 1], [4, 4], () => false)).toEqual([]);
  });
});
