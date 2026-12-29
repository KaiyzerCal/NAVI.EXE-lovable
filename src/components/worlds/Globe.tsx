import { useEffect, useRef } from "react";

export interface Point { id: string; label: string; mine?: boolean }

/** A fixed latitude and longitude for each world, from its id. The Oasis sits in front. */
export function spotFor(id: string): [number, number] {
  if (id === "oasis") return [0.25, 0.5];
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return [((h % 1000) / 1000 - 0.5) * 1.6, (((h >>> 10) % 1000) / 1000) * Math.PI * 2];
}

/** Where that spot appears when the globe is turned by `spin`. z above 0 faces the viewer. */
export function project(lat: number, lon: number, spin: number, radius: number) {
  const a = lon + spin, tilt = 0.35;
  const x = Math.cos(lat) * Math.sin(a), y0 = Math.sin(lat), z0 = Math.cos(lat) * Math.cos(a);
  const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt), z = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);
  return { x: x * radius, y: -y * radius, z };
}

/** The multiverse: each world is a point of light. Drag to turn it, tap a point to fly in. */
export default function Globe({ points, onPick }: { points: Point[]; onPick: (id: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Opens with your own world facing you.
  const spin = useRef(-spotFor(points.find((p) => p.mine)?.id ?? "oasis")[1] - 0.4);
  const drag = useRef<{ x: number; spin: number; moved: boolean } | null>(null);
  const shown = useRef(points);
  shown.current = points;

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let frame = 0, last = 0;
    const draw = (t: number) => {
      frame = requestAnimationFrame(draw);
      if (document.hidden || t - last < 33) return; // 30 frames a second is plenty
      last = t;
      if (!still && !drag.current) spin.current += 0.002;
      const size = c.clientWidth, dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (c.width !== Math.round(size * dpr)) c.width = c.height = Math.round(size * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, size, size);
      g.translate(size / 2, size / 2);
      const r = size * 0.42;
      const ink = `hsl(${getComputedStyle(c).getPropertyValue("--primary")})`;
      g.strokeStyle = g.fillStyle = ink;
      g.globalAlpha = 0.5;
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
      for (let la = -1.25; la <= 1.3; la += 0.25) for (let lo = 0; lo < Math.PI * 2; lo += 0.22) {
        const p = project(la, lo, spin.current, r);
        if (p.z < 0) continue;
        g.globalAlpha = 0.08 + p.z * 0.3;
        g.fillRect(p.x, p.y, 1.5, 1.5);
      }
      for (const w of shown.current) {
        const p = project(...spotFor(w.id), spin.current, r);
        g.globalAlpha = p.z < 0 ? 0.15 : 1;
        g.shadowColor = ink; g.shadowBlur = p.z < 0 ? 0 : 16;
        g.beginPath(); g.arc(p.x, p.y, w.mine ? 7 : 5, 0, Math.PI * 2); g.fill();
        g.shadowBlur = 0;
        if (p.z > 0.2) { g.font = "11px monospace"; g.textAlign = "center"; g.fillText(w.label, p.x, p.y + 20); }
      }
      g.globalAlpha = 1;
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  const pick = (e: React.PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2;
    const hit = shown.current
      .map((w) => ({ w, p: project(...spotFor(w.id), spin.current, box.width * 0.42) }))
      .filter(({ p }) => p.z > 0 && Math.hypot(p.x - x, p.y - y) < 24)
      .sort((a, b) => Math.hypot(a.p.x - x, a.p.y - y) - Math.hypot(b.p.x - x, b.p.y - y))[0];
    if (hit) onPick(hit.w.id);
  };

  // The buttons under the globe are the same worlds, for keyboards and screen readers.
  return (
    <canvas ref={canvas} aria-hidden className="mx-auto block aspect-square w-full max-w-sm touch-pan-y cursor-grab rounded bg-black"
      onPointerDown={(e) => { drag.current = { x: e.clientX, spin: spin.current, moved: false }; e.currentTarget.setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { const d = drag.current; if (!d) return; if (Math.abs(e.clientX - d.x) > 6) d.moved = true; spin.current = d.spin + (e.clientX - d.x) / 120; }}
      onPointerUp={(e) => { if (drag.current && !drag.current.moved) pick(e); drag.current = null; }}
      onPointerCancel={() => (drag.current = null)} />
  );
}
