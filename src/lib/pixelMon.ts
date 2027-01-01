// Draws each Era 1 creature from its recipe: a 32 by 32 sprite in four shades,
// mirrored like the old handheld monsters, with a dark outline.
import { Kind, Look, SPECIES } from "./monsters";

export const SIZE = 32;

/** 0 light, 1 mid, 2 dark, 3 outline. */
export const SHADES: Record<Kind, string[]> = {
  plain: ["#f4ead8", "#c8a878", "#7c5c3c", "#1c140c"],
  flame: ["#ffe8b0", "#f87838", "#a82818", "#280804"],
  flow: ["#d0f4ff", "#48a8f0", "#2048a8", "#040c30"],
  growth: ["#e4f8b8", "#68c048", "#246838", "#041c0c"],
  signal: ["#fff8b8", "#f0c820", "#986808", "#201400"],
  static: ["#ecd8ff", "#a060e0", "#50207c", "#14042c"],
  data: ["#ffd0e0", "#e84880", "#881850", "#24041c"],
};

export function draw(species: string): (number | null)[][] {
  const look: Look = SPECIES[species].look;
  const g: (number | null)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  // Everything is drawn on the left half and mirrored.
  const put = (x: number, y: number, v: number) => {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 1 || xi > 15 || yi < 1 || yi > SIZE - 2) return;
    g[yi][xi] = v;
    g[yi][SIZE - 1 - xi] = v;
  };
  const oval = (cx: number, cy: number, rx: number, ry: number, v: number) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) put(x, y, v);
  };
  const stroke = (x0: number, y0: number, x1: number, y1: number, w: number, v: number) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) * 2;
    for (let i = 0; i <= n; i++) oval(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, w, w, v);
  };
  const dim = { orb: [8, 8, 20], tall: [6.5, 10.5, 17], wide: [10.5, 7.5, 20], serpent: [5.5, 7, 13] }[look.body];
  const [rx, ry, cy] = dim;

  if (look.wings) { stroke(12, cy - 2, 2, cy - 10, 1.6, 2); stroke(2, cy - 10, 4, cy + 1, 1.6, 1); stroke(8, cy - 2, 3, cy - 7, 2, 0); stroke(8, cy, 5, cy + 2, 1.5, 1); }
  if (look.tail) { stroke(15, cy + ry - 3, 6, cy + ry, 1.4, 2); oval(5, cy + ry - 2, 2, 2, 0); }
  if (look.body === "serpent") { oval(15.5, 25, 9, 4, 1); oval(15.5, 26, 7, 2, 2); stroke(15, 24, 14, cy, 3.5, 1); }
  for (let i = 0; i < (look.legs ?? 0) / 2; i++) { const x = 11 - i * 5; stroke(x + 1, cy + ry - 4, x - i * 2, 29, 1.6, 2); oval(x - i * 2, 29.5, 2.4, 1.2, 1); }
  oval(15.5, cy, rx, ry, 1);
  oval(15.5, cy + ry * 0.35, rx * 0.6, ry * 0.5, 0);
  if (look.spikes) for (let i = 0; i < 3; i++) stroke(15.5 - rx + 1, cy - ry / 2 + i * 4, 15.5 - rx - 3, cy - ry / 2 + i * 4 - 2, 0.7, 2);
  const top = cy - ry;
  if (look.head === "ears") { stroke(11, top + 3, 7, top - 4, 1.8, 1); stroke(10, top + 1, 8, top - 2, 0.6, 0); }
  if (look.head === "horns") { stroke(11, top + 2, 6, top - 2, 1.4, 2); stroke(6, top - 2, 7, top - 6, 0.8, 0); }
  if (look.head === "antenna") { stroke(13, top + 1, 9, top - 5, 0.5, 2); oval(9, top - 5, 1.6, 1.6, 0); }
  if (look.head === "crest") { stroke(15.5, top + 1, 15.5, top - 6, 1.2, 2); stroke(13, top + 1, 11, top - 3, 0.9, 1); }

  const ey = cy - ry * 0.3;
  if (look.eye === 1) { oval(15.5, ey, 3.2, 3.2, 0); oval(15.5, ey + 0.5, 1.4, 1.6, 3); }
  else { const ex = 15.5 - Math.max(2.6, rx * 0.42); oval(ex, ey, 2, 2.2, 0); oval(ex + 0.6, ey + 0.4, 0.9, 1.4, 3); }
  // Faces grow up with the creature: fangs on the spiked ones, a heavy brow under horns.
  if (look.spikes) { stroke(12.5, ey + 5, 15.5, ey + 5, 0.4, 3); put(13, ey + 6, 0); put(13, ey + 7, 3); }
  else if (look.body === "orb") put(15, ey + 5, 3);
  else stroke(13.5, ey + 5, 15.5, ey + 5.6, 0.4, 3);
  if (look.head === "horns" && look.eye !== 1) stroke(10, ey - 3.5, 14, ey - 1.5, 0.5, 3);
  if (look.eye === 2) oval(15.5, ey - 3, 1.1, 1.1, 3);

  // Shade the lower edge, then outline.
  for (let y = SIZE - 2; y > 0; y--) for (let x = 0; x < SIZE; x++) if (g[y][x] === 1 && g[y + 1][x] === null) g[y][x] = 2;
  const out = g.map((row) => row.slice());
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if (g[y][x] !== null) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy]?.[x + dx] != null)) out[y][x] = 3;
  }
  return out;
}
