import { ReactNode, useEffect, useRef, useState } from "react";

// A painted room or base that the hero and Navi walk around in. Positions are
// percentages of the picture; on a narrow screen the camera follows the hero.
export interface Walker { src: string; x: number; y: number; height: number }
export interface Hotspot { label: string; x: number; y: number; onPick: () => void }
export interface Area { minX: number; maxX: number; minY: number; maxY: number }

interface Props {
  background: string;
  hero: Walker;
  navi: Walker;
  area: Area;
  alt: string;
  hotspots?: Hotspot[];
  className?: string;
  children?: ReactNode;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export default function PaintedScene({ background, hero, navi, area, alt, hotspots, className = "", children }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const heroEl = useRef<HTMLImageElement>(null);
  const naviEl = useRef<HTMLImageElement>(null);
  const me = useRef({ x: hero.x, y: hero.y });
  const pal = useRef({ x: navi.x, y: navi.y });
  const goal = useRef({ x: hero.x, y: hero.y });
  const [moved, setMoved] = useState(false);

  const walkTo = (x: number, y: number) => {
    setMoved(true);
    goal.current = { x: clamp(x, area.minX, area.maxX), y: clamp(y, area.minY, area.maxY) };
  };

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const step = (a: { x: number; y: number }, x: number, y: number, speed: number) => {
      const d = Math.hypot(x - a.x, y - a.y);
      if (d <= speed) { a.x = x; a.y = y; return false; }
      a.x += ((x - a.x) / d) * speed;
      a.y += ((y - a.y) / d) * speed;
      return true;
    };
    const place = (el: HTMLImageElement | null, at: { x: number; y: number }, lift: number, flip: boolean) => {
      if (!el) return;
      el.style.left = `${at.x}%`;
      el.style.top = `${at.y}%`;
      el.style.zIndex = String(Math.round(at.y * 10));
      el.style.transform = `translate(-50%, calc(-100% - ${lift}px)) scaleX(${flip ? -1 : 1})`;
    };
    let heroFlip = false;
    let naviFlip = false;
    const loop = (t: number) => {
      const dt = Math.min(3, last ? (t - last) / 16.7 : 1);
      last = t;
      const dx = goal.current.x - me.current.x;
      const walking = step(me.current, goal.current.x, goal.current.y, 0.28 * dt);
      if (walking && Math.abs(dx) > 1) heroFlip = dx < 0;
      // The Navi trails a few steps behind.
      let trailing = false;
      if (Math.hypot(me.current.x - pal.current.x, me.current.y - pal.current.y) > 8) {
        const px = me.current.x - pal.current.x;
        trailing = step(pal.current, me.current.x, me.current.y, 0.24 * dt);
        if (Math.abs(px) > 1) naviFlip = px < 0;
      }
      place(heroEl.current, me.current, walking ? Math.abs(Math.sin(t / 90)) * 4 : 0, heroFlip);
      place(naviEl.current, pal.current, trailing ? Math.abs(Math.sin(t / 90)) * 4 : (Math.sin(t / 500) + 1) * 1.5, naviFlip);
      const f = frame.current;
      const w = world.current;
      if (f && w) {
        const left = clamp(f.clientWidth / 2 - ((me.current.x + pal.current.x) / 200) * w.clientWidth, f.clientWidth - w.clientWidth, 0);
        w.style.transform = `translateX(${left}px)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const move: Record<string, [number, number]> = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] };
      const m = move[e.key];
      if (!m) return;
      e.preventDefault();
      walkTo(me.current.x + m[0], me.current.y + m[1]);
    };
    window.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", key); };
    // walkTo only reads the area, which does not change for a scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={frame} className={`relative overflow-hidden rounded-lg border border-cyan-900 bg-black ${className}`}>
      <div
        ref={world}
        className="absolute left-0 top-0 h-full aspect-video touch-manipulation select-none"
        data-moved={moved}
        onPointerDown={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          walkTo(((e.clientX - box.left) / box.width) * 100, ((e.clientY - box.top) / box.height) * 100);
        }}
      >
        <img src={background} alt={alt} draggable={false} className="h-full w-full" />
        <img ref={heroEl} src={hero.src} alt="You" draggable={false} className="pointer-events-none absolute drop-shadow-lg" style={{ height: `${hero.height}%` }} />
        <img ref={naviEl} src={navi.src} alt="Your Navi" draggable={false} className="pointer-events-none absolute drop-shadow-lg" style={{ height: `${navi.height}%` }} />
        {hotspots?.map((h) => (
          <button
            key={h.label}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={h.onPick}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded border border-cyan-300/70 bg-slate-950/80 px-2 py-1 font-mono text-[11px] text-cyan-100"
            style={{ left: `${h.x}%`, top: `${h.y}%`, zIndex: 2000 }}
          >
            {h.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
