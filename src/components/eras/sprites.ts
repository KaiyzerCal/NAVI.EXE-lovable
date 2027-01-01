/** Animation frames painted onto canvases: every pose is its own drawing. */
export type Pose = "idle" | "walk" | "swing" | "hurt";
export const FRAMES: Record<Pose, number> = { idle: 2, walk: 6, swing: 4, hurt: 2 };
export const SIZE = { w: 96, h: 112 };
const INK = "#3a2416";

type Ctx = CanvasRenderingContext2D;
function shape(c: Ctx, fill: string, draw: () => void) {
  c.beginPath();
  draw();
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = INK;
  c.stroke();
}
const oval = (c: Ctx, fill: string, x: number, y: number, rx: number, ry: number) => shape(c, fill, () => c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2));
function limb(c: Ctx, color: string, x: number, y: number, angle: number, len: number, w: number, tip?: () => void) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  shape(c, color, () => c.roundRect(-w / 2, -3, w, len, w / 2));
  c.translate(0, len - 4);
  tip?.();
  c.restore();
}

/** A person facing right, feet at the bottom centre of the frame. */
export function drawPerson(c: Ctx, pose: Pose, i: number, hair: string, shirt: string) {
  const t = (i / FRAMES[pose]) * Math.PI * 2;
  const walk = pose === "walk" ? Math.sin(t) : 0;
  const bob = pose === "walk" ? -Math.abs(Math.cos(t)) * 4 : pose === "idle" ? i * 2 : 0;
  const lean = pose === "hurt" ? -0.25 : pose === "swing" ? [-0.12, -0.05, 0.22, 0.1][i] : 0;
  // Front arm: raised, brought down, followed through.
  const arm = pose === "swing" ? [-2.9, -2.2, -0.9, -0.3][i] : pose === "hurt" ? 2.2 : -walk * 0.8;

  c.save();
  c.translate(48, 104);
  oval(c, "rgba(0,0,0,0.22)", 0, 2, 22, 6);
  limb(c, "#2f3b55", -8, -30, walk * 0.7, 28, 11, () => oval(c, "#6b4226", 3, 3, 8, 5));
  limb(c, "#3d4a68", 8, -30, -walk * 0.7, 28, 11, () => oval(c, "#7c4d2c", 3, 3, 8, 5));
  c.translate(0, bob - 30);
  c.rotate(lean);
  limb(c, shirt, -13, -24, walk * 0.8, 22, 9, () => oval(c, "#f2c29b", 0, 2, 5, 5));
  shape(c, shirt, () => c.roundRect(-16, -30, 32, 34, 11));
  shape(c, "#fbbf24", () => c.rect(-15, -2, 30, 5));
  oval(c, "#f2c29b", 2, -48, 23, 22);
  shape(c, hair, () => {
    c.moveTo(-22, -46);
    c.bezierCurveTo(-30, -82, 30, -86, 26, -54);
    c.lineTo(15, -60);
    c.lineTo(8, -52);
    c.lineTo(-2, -63);
    c.bezierCurveTo(-14, -58, -12, -44, -16, -36);
    c.closePath();
  });
  if (pose === "hurt") {
    for (const x of [5, 17]) { c.beginPath(); c.moveTo(x - 3, -50); c.lineTo(x + 3, -45); c.moveTo(x + 3, -50); c.lineTo(x - 3, -45); c.stroke(); }
    oval(c, "#7c2d12", 12, -36, 4, 5);
  } else {
    for (const x of [6, 18]) { oval(c, INK, x, -47, 2.5, pose === "idle" && i === 1 ? 1 : 4.5); }
    c.beginPath(); c.arc(12, -40, 4, 0.2, Math.PI - 0.2); c.stroke();
  }
  limb(c, shirt, 12, -24, arm, 22, 9, () => {
    oval(c, "#f2c29b", 0, 2, 5, 5);
    if (pose === "swing") shape(c, "#67e8f9", () => { c.moveTo(-4, 6); c.lineTo(4, 6); c.lineTo(2, 34); c.lineTo(0, 40); c.lineTo(-2, 34); c.closePath(); });
  });
  c.restore();
  if (pose === "swing" && i >= 2) {
    c.beginPath();
    c.arc(58, 58, i === 2 ? 36 : 40, -1.2, 1.1);
    c.strokeStyle = i === 2 ? "rgba(255,255,255,0.95)" : "rgba(103,232,249,0.5)";
    c.lineWidth = i === 2 ? 8 : 4;
    c.stroke();
  }
}

/** A small program (yours, or a rogue one) hopping along. */
export function drawCritter(c: Ctx, pose: Pose, i: number, body: string, rogue: boolean) {
  const t = (i / FRAMES[pose]) * Math.PI * 2;
  const hop = pose === "walk" ? Math.abs(Math.sin(t)) * 16 : pose === "idle" ? i * 2 : 0;
  const squash = pose === "walk" ? 1 - Math.abs(Math.cos(t)) * 0.18 : pose === "hurt" ? 0.75 : 1;
  c.save();
  c.translate(48, 102);
  oval(c, "rgba(0,0,0,0.22)", 0, 3, 24 - hop / 3, 6);
  c.translate(0, -hop);
  c.scale(2 - squash, squash);
  for (const s of [-1, 1]) shape(c, body, () => { c.moveTo(s * 20, -30); c.lineTo(s * 26, -62); c.lineTo(s * 4, -46); c.closePath(); });
  oval(c, body, 0, -24, 28, 25);
  for (const x of [-9, 11]) {
    oval(c, "#fff", x, -30, 8, 9);
    oval(c, rogue ? "#dc2626" : INK, x + 2, -28, 3.5, pose === "hurt" ? 1 : 4.5);
  }
  if (rogue) { c.beginPath(); c.moveTo(-18, -44); c.lineTo(-3, -37); c.moveTo(20, -44); c.lineTo(5, -37); c.stroke(); }
  else { c.beginPath(); c.arc(2, -18, 5, 0.2, Math.PI - 0.2); c.stroke(); }
  c.restore();
}
