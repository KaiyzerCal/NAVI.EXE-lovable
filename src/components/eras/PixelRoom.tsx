import { useEffect, useRef } from "react";

// A tiny tiled room drawn in code (original art). Tap or use arrow keys to walk.
const W = 160;
const H = 112;

function draw(ctx: CanvasRenderingContext2D, t: number, me: { x: number; y: number }, navi: { x: number; y: number }, tapping: boolean) {
  const r = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  r(0, 0, W, H, "#05070c");
  r(8, 8, 144, 22, "#101a2b"); // back wall
  for (let y = 30; y < 104; y += 12) for (let x = 8; x < 152; x += 12) r(x, y, 11, 11, (x + y) % 24 ? "#17202f" : "#1a2436");
  r(52, 56, 56, 34, "#12343a"); r(58, 60, 44, 26, "#17454b"); // rug
  // window, which taps
  const lit = tapping && Math.floor(t / 180) % 12 < 2;
  r(68, 10, 24, 17, "#2b3a55"); r(70, 12, 20, 13, lit ? "#8a4dd6" : "#04050a"); r(79, 12, 2, 13, "#2b3a55");
  // desk, screen, lamp
  r(14, 28, 34, 14, "#4a3426"); r(20, 16, 18, 13, "#223047"); r(22, 18, 14, 9, "#37d6c4"); r(25, 31, 14, 4, "#223047");
  ctx.fillStyle = "rgba(255,190,90,0.10)"; ctx.beginPath(); ctx.arc(46, 30, 24, 0, Math.PI * 2); ctx.fill();
  r(44, 22, 6, 5, "#ffc566"); r(46, 27, 2, 8, "#8a6a3a");
  // bed and shelf
  r(118, 34, 28, 42, "#243357"); r(120, 36, 24, 11, "#c9d4ee"); r(120, 49, 24, 25, "#34507f");
  r(108, 11, 30, 18, "#3a2a1f"); for (let i = 0; i < 9; i++) r(110 + i * 3, 14, 2, 12, ["#b5524a", "#4a8fb5", "#c9a24a"][i % 3]);
  const bob = Math.floor(t / 420) % 2;
  // you
  r(me.x - 4, me.y + 6, 9, 2, "rgba(0,0,0,0.4)");
  r(me.x - 3, me.y - 10, 7, 6, "#e0ac82"); r(me.x - 3, me.y - 12, 7, 3, "#1b1410");
  r(me.x - 4, me.y - 4, 9, 8, "#27303f"); r(me.x, me.y - 3, 1, 6, "#37d6c4");
  r(me.x - 3, me.y + 4, 3, 3, "#11151d"); r(me.x + 1, me.y + 4, 3, 3, "#11151d");
  // the Navi
  r(navi.x - 4, navi.y + 6, 9, 2, "rgba(0,0,0,0.4)");
  r(navi.x, navi.y - 13 - bob, 1, 3, "#6fa8ad"); r(navi.x - 1, navi.y - 15 - bob, 3, 2, "#ffd34d");
  r(navi.x - 4, navi.y - 10 - bob, 9, 7, "#2f7f86"); r(navi.x - 2, navi.y - 8 - bob, 2, 2, "#aef8ff"); r(navi.x + 1, navi.y - 8 - bob, 2, 2, "#aef8ff");
  r(navi.x - 3, navi.y - 3 - bob, 7, 7, "#235f66"); r(navi.x - 1, navi.y - 1 - bob, 3, 3, "#ffd34d");
  r(navi.x - 3, navi.y + 4, 2, 3, "#2f7f86"); r(navi.x + 2, navi.y + 4, 2, 3, "#2f7f86");
}

export default function PixelRoom({ tapping }: { tapping: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const me = useRef({ x: 68, y: 74 });
  const navi = useRef({ x: 90, y: 74 });
  const goal = useRef({ x: 68, y: 74 });

  const walkTo = (x: number, y: number) => {
    goal.current = { x: Math.max(14, Math.min(112, x)), y: Math.max(46, Math.min(96, y)) };
  };

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    const step = (a: { x: number; y: number }, x: number, y: number, speed: number) => {
      const dx = x - a.x;
      const dy = y - a.y;
      const d = Math.hypot(dx, dy);
      if (d <= speed) { a.x = x; a.y = y; } else { a.x += (dx / d) * speed; a.y += (dy / d) * speed; }
    };
    const loop = (t: number) => {
      step(me.current, goal.current.x, goal.current.y, 0.6);
      // The Navi follows a few steps behind.
      if (Math.hypot(me.current.x - navi.current.x, me.current.y - navi.current.y) > 20) step(navi.current, me.current.x, me.current.y, 0.5);
      draw(ctx, t, me.current, navi.current, tapping);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent) => {
      const move: Record<string, [number, number]> = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] };
      const m = move[e.key];
      if (!m) return;
      e.preventDefault();
      walkTo(me.current.x + m[0], me.current.y + m[1]);
    };
    window.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("keydown", key); };
  }, [tapping]);

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      aria-label="A small pixel room. Tap to walk."
      className="w-full rounded border border-border touch-manipulation"
      style={{ imageRendering: "pixelated" }}
      onPointerDown={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        walkTo(((e.clientX - box.left) / box.width) * W, ((e.clientY - box.top) / box.height) * H);
      }}
    />
  );
}
