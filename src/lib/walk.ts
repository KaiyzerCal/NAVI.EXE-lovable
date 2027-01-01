export type Spot = [number, number];
const STEPS: Spot[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Shortest way over free tiles. A blocked goal (a building) ends beside it. */
export function findPath(from: Spot, to: Spot, free: (x: number, y: number) => boolean, limit = 900): Spot[] {
  const key = (x: number, y: number) => `${x},${y}`;
  const came = new Map<string, Spot | null>([[key(...from), null]]);
  const queue: Spot[] = [from];
  const dist = ([x, y]: Spot) => Math.abs(x - to[0]) + Math.abs(y - to[1]);
  let best = from;
  for (let i = 0; i < queue.length && queue.length < limit; i++) {
    const at = queue[i];
    if (dist(at) < dist(best)) best = at;
    if (dist(best) === 0) break;
    for (const [dx, dy] of STEPS) {
      const next: Spot = [at[0] + dx, at[1] + dy];
      if (came.has(key(...next)) || !free(...next)) continue;
      came.set(key(...next), at);
      queue.push(next);
    }
  }
  const path: Spot[] = [];
  for (let at: Spot | null = best; at && key(...at) !== key(...from); at = came.get(key(...at)) ?? null) path.unshift(at);
  return path;
}
