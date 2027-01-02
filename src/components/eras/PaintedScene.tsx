import { ReactNode, useEffect, useRef, useState } from "react";

// A painted room or base that the hero and Navi walk around in. Positions are
// percentages of the picture; on a narrow screen the camera follows the hero.
export interface Walker { src: string; x: number; y: number; height: number; /** Drawn instead of the painted picture. */ node?: ReactNode }
export interface Hotspot { label: string; x: number; y: number; onPick: () => void; ready?: boolean; instant?: boolean }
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
  /** Scenery drawn on the picture itself, so it scrolls with it. */
  layer?: ReactNode;
  onNavi?: () => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const HIP = 64;

// One painted figure cut into a body and two legs, so it can take steps.
function Figure({ src, alt, height, node, refs, onTap }: { src: string; alt: string; height: number; node?: ReactNode; refs: { root: (e: HTMLDivElement | null) => void }; onTap?: () => void }) {
  return (
    <div
      ref={refs.root}
      className={`absolute drop-shadow-lg ${onTap ? "cursor-pointer" : "pointer-events-none"}`}
      style={{ height: `${height}%` }}
      onPointerDown={onTap ? (e) => { e.stopPropagation(); onTap(); } : undefined}
    >
      {node ? <div className="flex h-full items-end" role="img" aria-label={alt}>{node}</div> : (<>
      <img src={src} alt={alt} draggable={false} className="h-full w-auto max-w-none" style={{ clipPath: `inset(0 0 ${100 - HIP}% 0)` }} />
      {[[0, 50], [50, 0]].map(([l, r], i) => (
        <img
          key={i}
          src={src}
          alt=""
          data-leg={i}
          draggable={false}
          className="absolute left-0 top-0 h-full w-auto max-w-none"
          style={{ clipPath: `inset(${HIP - 2}% ${r}% 0 ${l}%)`, transformOrigin: `50% ${HIP}%` }}
        />
      ))}
      </>)}
    </div>
  );
}

export default function PaintedScene({ background, hero, navi, area, alt, hotspots, className = "", children, layer, onNavi }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const heroEl = useRef<HTMLDivElement | null>(null);
  const naviEl = useRef<HTMLDivElement | null>(null);
  const me = useRef({ x: hero.x, y: hero.y });
  const pal = useRef({ x: navi.x, y: navi.y });
  const goal = useRef({ x: hero.x, y: hero.y });
  const arrive = useRef<(() => void) | null>(null);
  const [moved, setMoved] = useState(false);

  const walkTo = (x: number, y: number, then?: () => void) => {
    setMoved(true);
    goal.current = { x: clamp(x, area.minX, area.maxX), y: clamp(y, area.minY, area.maxY) };
    arrive.current = then ?? null;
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
    const place = (el: HTMLDivElement | null, at: { x: number; y: number }, lift: number, flip: boolean, stride: number) => {
      if (!el) return;
      el.style.left = `${at.x}%`;
      el.style.top = `${at.y}%`;
      el.style.zIndex = String(Math.round(at.y * 10));
      el.style.transform = `translate(-50%, calc(-100% - ${lift}px)) scaleX(${flip ? -1 : 1})`;
      el.querySelectorAll<HTMLImageElement>("[data-leg]").forEach((leg) => {
        leg.style.transform = `rotate(${(leg.dataset.leg === "0" ? 1 : -1) * stride}deg)`;
      });
    };
    let heroFlip = false;
    let naviFlip = false;
    const loop = (t: number) => {
      const dt = Math.min(3, last ? (t - last) / 16.7 : 1);
      last = t;
      const dx = goal.current.x - me.current.x;
      const walking = step(me.current, goal.current.x, goal.current.y, 0.28 * dt);
      if (walking && Math.abs(dx) > 1) heroFlip = dx < 0;
      if (!walking && arrive.current) {
        const then = arrive.current;
        arrive.current = null;
        then();
      }
      // The Navi trails a few steps behind.
      let trailing = false;
      if (Math.hypot(me.current.x - pal.current.x, me.current.y - pal.current.y) > 7) {
        const px = me.current.x - pal.current.x;
        trailing = step(pal.current, me.current.x, me.current.y, 0.25 * dt);
        if (Math.abs(px) > 1) naviFlip = px < 0;
      }
      const swing = Math.sin(t / 95);
      place(heroEl.current, me.current, walking ? Math.abs(swing) * 3 : 0, heroFlip, walking ? swing * 13 : 0);
      place(naviEl.current, pal.current, trailing ? Math.abs(swing) * 3 : (Math.sin(t / 500) + 1) * 1.5, naviFlip, trailing ? swing * 10 : 0);
      const f = frame.current;
      const w = world.current;
      if (f && w) {
        const left = clamp(f.clientWidth / 2 - (me.current.x / 100) * w.clientWidth, f.clientWidth - w.clientWidth, 0);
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
    <div ref={frame} className={`relative overflow-clip rounded-lg border border-cyan-900 bg-black ${className}`}>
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
        <Figure src={hero.src} alt="You" height={hero.height} refs={{ root: (e) => { heroEl.current = e; } }} />
        <Figure src={navi.src} alt="Your Navi" height={navi.height} node={navi.node} refs={{ root: (e) => { naviEl.current = e; } }} onTap={onNavi} />
        {layer}
        {hotspots?.map((h) => (
          <button
            key={`${h.label}-${h.x}-${h.y}`}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              // Building goes down at once; everything else you walk to first.
              if (h.instant) { h.onPick(); walkTo(h.x, h.y + 6); } else walkTo(h.x, h.y + 6, h.onPick);
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded border bg-slate-950/80 px-2 py-1 font-mono text-[11px] ${h.ready ? "border-amber-300 text-amber-100 animate-pulse" : "border-cyan-300/70 text-cyan-100"}`}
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
