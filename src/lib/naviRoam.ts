/** Where the on-screen Navi goes: the edges of the screen, partly tucked out of sight. */
export const ROAM_SIZE = 68;

export type Spot = { x: number; y: number };
type Screen = { w: number; h: number };

const between = (a: number, b: number, r: number) => a + Math.max(0, b - a) * r;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/** A resting place. Mostly the bottom edge, sometimes a side. Never the middle. */
export function pickSpot({ w, h }: Screen, rand: () => number = Math.random): Spot {
  const where = rand();
  // The bottom right corner belongs to the feedback button.
  if (where < 0.6) return { x: between(4, w - ROAM_SIZE - 76, rand()), y: h - ROAM_SIZE * 0.75 };
  const y = between(h * 0.45, h - ROAM_SIZE - 90, rand());
  return { x: where < 0.8 ? -ROAM_SIZE * 0.45 : w - ROAM_SIZE * 0.55, y };
}

/** The same place, stepped fully into view to react. */
export function stepOut({ w, h }: Screen, { x, y }: Spot): Spot {
  return { x: clamp(x, 16, w - ROAM_SIZE - 16), y: clamp(y, 16, h - ROAM_SIZE - 24) };
}
