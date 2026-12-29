import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, Minus, Plus } from "lucide-react";

export interface Landmark { id: string; n: number; design: Record<string, string>; picture: string }

/** Where the nth landmark stands: the first in the middle, the rest spiralling out around it. */
export function place(i: number): [number, number] {
  let x = 0, y = 0, dx = 1, dy = 0, leg = 1, walked = 0, turns = 0;
  for (let k = 0; k < i; k++) {
    x += dx; y += dy;
    if (++walked === leg) { walked = 0; [dx, dy] = [-dy, dx]; if (++turns % 2 === 0) leg++; }
  }
  return [x, y];
}

const W = 180, H = 90; // one ground tile, seen at a tilt
const at = (x: number, y: number) => [(x - y) * (W / 2), (x + y) * (H / 2)] as const;
const diamond = (cx: number, cy: number) => `${cx},${cy - H / 2} ${cx + W / 2},${cy} ${cx},${cy + H / 2} ${cx - W / 2},${cy}`;
const FADE = "radial-gradient(ellipse 50% 50% at 50% 50%, #000 62%, transparent 100%)";

/**
 * The world seen from above at a tilt. Everything standing on it is the picture both people
 * approved; the ground, the dark around it and the two Navi lights are drawn here.
 */
export default function OasisWorld({ landmarks, pictures, navis, selected, onSelect, title = "The Oasis world", empty = "Genesis. Nothing built yet.", glow = [], numbers = true, focus = 0 }: {
  title?: string;
  empty?: string;
  /** Landmarks to mark as new. */
  glow?: string[];
  numbers?: boolean;
  /** Changes when the view should travel to the selected landmark. */
  focus?: number;
  landmarks: Landmark[];
  pictures: Record<string, string>;
  navis: string[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const [zoom, setZoom] = useState(0.8);
  const [full, setFull] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  const spots = landmarks.map((l, i) => ({ l, cell: place(i) }));
  const reach = Math.max(1, ...spots.map(({ cell }) => Math.max(Math.abs(cell[0]), Math.abs(cell[1])))) + 1;
  const cells: [number, number][] = [];
  for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) cells.push([x, y]);
  const width = (reach * 2 + 1) * W, height = (reach * 2 + 1) * H + 160;
  const ox = width / 2, oy = height / 2;
  // Lit ground reaches one tile past what has been built; the rest is undiscovered.
  const lit = (x: number, y: number) => !spots.length ? Math.abs(x) <= 1 && Math.abs(y) <= 1
    : spots.some(({ cell }) => Math.abs(cell[0] - x) <= 1 && Math.abs(cell[1] - y) <= 1);

  // Open looking at the middle of the world.
  useLayoutEffect(() => {
    const v = view.current;
    if (!v) return;
    v.scrollLeft = (width * zoom - v.clientWidth) / 2;
    v.scrollTop = (height * zoom - v.clientHeight) / 2;
  }, [width, height, zoom, full]);

  useEffect(() => {
    const v = view.current;
    const i = spots.findIndex(({ l }) => l.id === selected);
    if (!focus || !v || i < 0) return;
    const [cx, cy] = at(...spots[i].cell);
    v.scrollTo({ left: (ox + cx) * zoom - v.clientWidth / 2, top: (oy + cy - 40) * zoom - v.clientHeight / 2, behavior: "smooth" });
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [full]);

  const open = landmarks.find((l) => l.id === selected);
  const control = "h-8 w-8 flex items-center justify-center rounded border border-border bg-background/90";

  return (
    <div className={full ? "fixed inset-0 z-[70] bg-black" : "relative"}>
      <style>{`
        @keyframes oasis-wander { 0%,100% { transform: translate(0,0) } 25% { transform: translate(52px,14px) } 50% { transform: translate(8px,34px) } 75% { transform: translate(-48px,12px) } }
        @keyframes oasis-glow { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
        @media (prefers-reduced-motion: reduce) { .oasis-live { animation: none !important } }
      `}</style>
      <div ref={view} aria-label={title}
        className={`flex overflow-auto overscroll-contain rounded bg-black cursor-grab ${full ? "h-full w-full" : "h-[60vh] min-h-[320px]"}`}
        onPointerDown={(e) => { if (e.pointerType === "mouse") drag.current = { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop }; }}
        onPointerMove={(e) => { const d = drag.current; if (d) { e.currentTarget.scrollLeft = d.left - (e.clientX - d.x); e.currentTarget.scrollTop = d.top - (e.clientY - d.y); } }}
        onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
        <div className="m-auto shrink-0" style={{ width: width * zoom, height: height * zoom }}>
          <div className="relative origin-top-left" style={{ width, height, transform: `scale(${zoom})` }}>
            <svg width={width} height={height} className="absolute inset-0" aria-hidden>
              {cells.map(([x, y]) => {
                const [cx, cy] = at(x, y);
                return lit(x, y)
                  ? <polygon key={`${x},${y}`} points={diamond(ox + cx, oy + cy)} className="fill-primary/10 stroke-primary/40" />
                  : <polygon key={`${x},${y}`} points={diamond(ox + cx, oy + cy)} className="fill-transparent stroke-primary/5" />;
              })}
              {!spots.length && <ellipse cx={ox} cy={oy} rx={W * 0.7} ry={H * 0.7} className="oasis-live fill-primary/25" style={{ animation: "oasis-glow 4s ease-in-out infinite" }} />}
            </svg>

            {!spots.length && (
              <p className="absolute w-full text-center text-[11px] font-mono text-primary" style={{ top: oy - 8 }}>{empty}</p>
            )}

            {spots.map(({ l, cell }) => {
              const [cx, cy] = at(cell[0], cell[1]);
              const src = pictures[l.picture];
              return (
                <button key={l.id} onClick={() => onSelect(l.id)} aria-label={l.design.look}
                  className="absolute flex flex-col items-center" style={{ left: ox + cx - W / 2, top: oy + cy + H / 2 - 156, width: W, zIndex: Math.round(oy + cy) }}>
                  {src
                    ? <img src={src} alt="" draggable={false} loading="lazy"
                        className={`h-[140px] w-[180px] object-cover transition-transform ${selected === l.id ? "scale-110" : ""}`}
                        style={{ WebkitMaskImage: FADE, maskImage: FADE }} />
                    : <span className="flex h-[140px] items-center justify-center text-2xl font-display text-primary">{l.n}</span>}
                  {glow.includes(l.id) && <span aria-label="New" className="oasis-live -mt-3 h-2 w-2 rounded-full bg-primary shadow-[0_0_12px_5px_hsl(var(--primary))]" style={{ animation: "oasis-glow 2s ease-in-out infinite" }} />}
                  {numbers && <span className={`-mt-2 rounded-full border px-2 text-[10px] font-mono ${selected === l.id ? "border-primary text-primary" : "border-border text-muted-foreground"} bg-black/80`}>{l.n}</span>}
                </button>
              );
            })}

            {navis.map((name, i) => (
              <div key={i} className="oasis-live pointer-events-none absolute flex flex-col items-center"
                style={{ left: ox + (i ? 40 : -90), top: oy + (i ? 26 : 8), zIndex: 9999, animation: `oasis-wander ${14 + i * 5}s ease-in-out infinite` }}>
                <span className="h-3 w-3 rounded-full bg-primary shadow-[0_0_14px_4px_hsl(var(--primary))]" />
                <span className="mt-1 text-[10px] font-mono text-primary bg-black/70 px-1 rounded">{name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <button className={control} aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.6, z + 0.2))}><Plus size={14} /></button>
        <button className={control} aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.4, z - 0.2))}><Minus size={14} /></button>
        <button className={control} aria-label={full ? "Leave full screen" : "Full screen"} onClick={() => setFull((f) => !f)}>{full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button>
      </div>

      {full && open && (
        <p className="absolute inset-x-2 bottom-2 rounded border border-primary bg-background/95 p-2 text-xs font-body">
          <span className="font-display text-primary">{open.n}.</span> {open.design.look}{open.design.purpose ? ` ${open.design.purpose}` : ""}
        </p>
      )}
    </div>
  );
}
