/** Trees, bushes and rocks painted onto canvases, feet at the bottom centre. */
export type Plant = "oak" | "pine" | "bloom" | "bush" | "rock" | "crystal";
export const PLANT = { w: 96, h: 128 };
const INK = "#3a2416";
type Ctx = CanvasRenderingContext2D;

function blob(c: Ctx, fill: string, x: number, y: number, rx: number, ry: number) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}
function poly(c: Ctx, fill: string, pts: [number, number][]) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = INK;
  c.stroke();
}
/** One outline around several overlapping puffs, then light from above. */
function crown(c: Ctx, dark: string, light: string, puffs: [number, number, number][]) {
  for (const [x, y, r] of puffs) blob(c, INK, x, y, r + 3, r + 3);
  for (const [x, y, r] of puffs) blob(c, dark, x, y, r, r);
  for (const [x, y, r] of puffs) blob(c, light, x - r * 0.2, y - r * 0.28, r * 0.68, r * 0.6);
}

export function drawPlant(c: Ctx, kind: Plant) {
  c.save();
  c.translate(48, 118);
  blob(c, "rgba(0,0,0,0.22)", 4, 2, kind === "bush" || kind === "rock" ? 24 : 32, 9);
  if (kind === "oak" || kind === "bloom") {
    poly(c, "#8a5a34", [[-8, 0], [-5, -40], [5, -40], [8, 0]]);
    crown(c, kind === "oak" ? "#3f8f4a" : "#c2589a", kind === "oak" ? "#6fc25c" : "#f08ac0", [[-20, -52, 20], [20, -52, 20], [0, -74, 26], [0, -48, 22]]);
    if (kind === "bloom") for (const [x, y] of [[-16, -66], [10, -82], [20, -50], [-2, -52]]) blob(c, "#fff3fa", x, y, 3, 3);
  } else if (kind === "pine") {
    poly(c, "#7a4e2e", [[-6, 0], [-5, -20], [5, -20], [6, 0]]);
    for (const [y, w] of [[-16, 32], [-40, 27], [-62, 21]]) poly(c, "#2f7a58", [[-w, y], [0, y - 38], [w, y], [0, y - 8]]);
    poly(c, "#4fa873", [[0, -100], [-14, -74], [0, -80]]);
  } else if (kind === "bush") {
    crown(c, "#3f8f4a", "#7ccf63", [[-14, -10, 13], [14, -10, 13], [0, -18, 16]]);
  } else if (kind === "rock") {
    poly(c, "#97a1b0", [[-22, 0], [-18, -20], [-2, -30], [16, -18], [22, 0], [2, 7]]);
    poly(c, "#c3cbd6", [[-18, -20], [-2, -30], [16, -18], [-2, -12]]);
  } else {
    poly(c, "#38bdf8", [[-18, 0], [-14, -26], [-6, -2]]);
    poly(c, "#67e8f9", [[-8, 2], [0, -50], [10, 2]]);
    poly(c, "#a5f3fc", [[6, 0], [18, -30], [20, 0]]);
  }
  c.restore();
}
