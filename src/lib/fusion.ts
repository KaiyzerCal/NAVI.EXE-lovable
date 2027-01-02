// Merging two captured programs into a third you have never had. Pure rules.
import { DEX, LEGENDS, SPECIES } from "./monsters";
import type { Navi } from "./oneNavi";

export const FUSE_COST = 40;
const pairKey = (a: string, b: string) => [a, b].sort().join("+");
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** What these two would make: always the same answer for the same pair and collection. */
export function fusionOf(n: Navi, a: string, b: string): string | null {
  if (a === b || a === "NAVI" || b === "NAVI" || !n.skins.includes(a) || !n.skins.includes(b) || n.fused?.includes(pairKey(a, b))) return null;
  const kinds = [SPECIES[a].kind, SPECIES[b].kind];
  // Five fusions in, the rare ones start to answer.
  const rare = (n.fused?.length ?? 0) >= 5;
  const open = DEX.filter((s) => s !== "NAVI" && !n.skins.includes(s) && (rare || !LEGENDS.includes(s)));
  const kin = open.filter((s) => kinds.includes(SPECIES[s].kind));
  const from = rare && LEGENDS.some((l) => open.includes(l)) ? open.filter((s) => LEGENDS.includes(s)) : kin.length ? kin : open;
  return from.length ? from[hash(pairKey(a, b)) % from.length] : null;
}

export function fuse(n: Navi, a: string, b: string): Navi {
  const child = fusionOf(n, a, b);
  return child ? { ...n, skins: [...n.skins, child], fused: [...(n.fused ?? []), pairKey(a, b)] } : n;
}
