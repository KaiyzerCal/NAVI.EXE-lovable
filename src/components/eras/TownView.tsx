import { useEffect, useMemo, useRef, useState } from "react";
import { ageOf, Building, GRID, hallLevel, onLand, residents, size, Town } from "@/lib/town";
import { BuildingArt, iso, TH, TW } from "./TownArt";

const GRASS = [["#5b8c4a", "#639650"], ["#5fa052", "#68ab59"], ["#5aa86a", "#62b473"], ["#3f8f84", "#47998d"], ["#54508f", "#5c589c"]];
const SHIRTS = ["#f43f5e", "#38bdf8", "#fbbf24", "#a78bfa", "#34d399", "#fb923c"];
const W = GRID * TW * 2;
const H = GRID * TH * 2 + 110;

interface Walker { x: number; y: number; who: string | null; shirt: string }

interface Props {
  town: Town;
  partners: string[];
  /** Tiles glow when you are placing or moving something. */
  placing: boolean;
  selected: number | null;
  raiding: boolean;
  onTile: (x: number, y: number) => void;
  onBuilding: (b: Building) => void;
  onTalk: (who: string | null) => void;
  navi: React.ReactNode;
}

export default function TownView({ town, partners, placing, selected, raiding, onTile, onBuilding, onTalk, navi }: Props) {
  const hall = hallLevel(town);
  const age = ageOf(hall);
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.9);
  const taken = useMemo(() => {
    const s = new Set<string>();
    for (const b of town.built) if (b.kind !== "road") for (let i = 0; i < size(b.kind); i++) for (let j = 0; j < size(b.kind); j++) s.add(`${b.x + i},${b.y + j}`);
    return s;
  }, [town.built]);
  const free = (x: number, y: number) => onLand(hall, x, y) && !taken.has(`${x},${y}`);
  const freeRef = useRef(free);
  freeRef.current = free;

  // Residents and partners go about their day.
  const [walkers, setWalkers] = useState<Walker[]>([]);
  const count = Math.min(14, 2 + residents(town));
  const partnerKey = partners.join();
  useEffect(() => {
    const spots: [number, number][] = [];
    for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) if (freeRef.current(x, y)) spots.push([x, y]);
    const who = [...partnerKey.split(",").filter(Boolean).slice(0, 4), ...Array<null>(count).fill(null)];
    setWalkers(who.map((w, i) => {
      const [x, y] = spots[(i * 47 + 11) % Math.max(1, spots.length)] ?? [GRID / 2, GRID / 2];
      return { x, y, who: w, shirt: SHIRTS[i % SHIRTS.length] };
    }));
  }, [count, partnerKey]);
  useEffect(() => {
    const t = window.setInterval(() => {
      setWalkers((list) => list.map((w) => {
        if (Math.random() < 0.35) return w;
        const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(Math.random() * 4)];
        return freeRef.current(w.x + dx, w.y + dy) ? { ...w, x: w.x + dx, y: w.y + dy } : w;
      }));
    }, 1400);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (el) { el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; el.scrollTop = (el.scrollHeight - el.clientHeight) / 2; }
  }, [zoom]);

  const tiles: { x: number; y: number }[] = [];
  for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) if (onLand(hall, x, y)) tiles.push({ x, y });
  const lo = tiles[0]?.x ?? 0;
  const n = Math.round(Math.sqrt(tiles.length));
  const corner = (x: number, y: number) => { const p = iso(x, y); return `${p.sx},${p.sy - TH}`; };
  const [west, south, east] = [corner(lo, lo + n), corner(lo + n, lo + n), corner(lo + n, lo)];
  const below = (p: string) => { const [x, y] = p.split(",").map(Number); return `${x},${y + 38}`; };

  // Back to front, so nearer things cover farther ones.
  const things = [
    ...town.built.map((b) => {
      const p = iso(b.x + (size(b.kind) - 1) / 2, b.y + (size(b.kind) - 1) / 2);
      return {
        depth: b.kind === "road" ? -100 : b.x + b.y + size(b.kind) - 1,
        node: (
          <g key={b.id} transform={`translate(${p.sx} ${p.sy})`} onClick={() => (placing ? onTile(b.x, b.y) : onBuilding(b))} style={{ cursor: "pointer" }} role="button" aria-label={`${b.kind} level ${b.level}`}>
            {selected === b.id && <polygon points={`${-TW},0 0,${TH} ${TW},0 0,${-TH}`} fill="none" stroke="#fde047" strokeWidth={3} />}
            <BuildingArt b={b} age={age} />
          </g>
        ),
      };
    }),
    ...walkers.map((w, i) => {
      const p = iso(w.x, w.y);
      return {
        depth: w.x + w.y + 0.5,
        node: (
          <g key={`w${i}`} style={{ transform: `translate(${p.sx}px, ${p.sy}px)`, transition: "transform 1.3s linear", cursor: "pointer" }} onClick={() => onTalk(w.who)}>
            <g className="fx-bob">
              <ellipse cx={0} cy={3} rx={6} ry={2.5} fill="rgba(0,0,0,0.3)" />
              {w.who ? (
                <><circle cx={0} cy={-6} r={8} fill={w.shirt} stroke="#0f172a" /><circle cx={-3} cy={-8} r={2} fill="#fff" /><circle cx={3} cy={-8} r={2} fill="#fff" /><polygon points="-7,-11 -10,-19 -2,-13" fill={w.shirt} /><polygon points="7,-11 10,-19 2,-13" fill={w.shirt} /></>
              ) : (
                <><rect x={-4} y={-10} width={8} height={11} rx={3} fill={w.shirt} /><circle cx={0} cy={-14} r={4.5} fill="#f1c9a5" /><path d="M-4.5 -15 q4.5 -7 9 0" fill="#3f2a1d" /></>
              )}
            </g>
          </g>
        ),
      };
    }),
  ].sort((a, b) => a.depth - b.depth);

  const heart = iso(GRID / 2 + 0.6, GRID / 2 + 0.6);

  return (
    <div className="relative overflow-hidden rounded-xl border-2 border-cyan-600/60 bg-gradient-to-b from-sky-500 via-sky-700 to-indigo-950">
      <div ref={box} className="h-[62vh] min-h-[340px] overflow-auto">
        <svg width={W * zoom} height={H * zoom} viewBox={`${-W / 2} -90 ${W} ${H}`} aria-label="Your town">
          <polygon points={`${west} ${south} ${below(south)} ${below(west)}`} fill="#6b4a32" />
          <polygon points={`${south} ${east} ${below(east)} ${below(south)}`} fill="#543723" />
          {tiles.map(({ x, y }) => {
            const p = iso(x, y);
            const open = placing && free(x, y);
            return (
              <polygon
                key={`${x},${y}`}
                data-tile={`${x},${y}`}
                points={`${p.sx - TW},${p.sy} ${p.sx},${p.sy + TH} ${p.sx + TW},${p.sy} ${p.sx},${p.sy - TH}`}
                fill={GRASS[age][(x + y) % 2]}
                stroke={open ? "#fef08a" : "none"}
                strokeDasharray={open ? "3 3" : undefined}
                onClick={() => placing && onTile(x, y)}
              />
            );
          })}
          {things.map((t) => t.node)}
          <foreignObject x={heart.sx - 30} y={heart.sy - 44} width={60} height={64} style={{ pointerEvents: "none" }}>
            <div className="fx-bob flex h-full w-full items-end justify-center">{navi}</div>
          </foreignObject>
          {raiding && Array.from({ length: 22 }, (_, i) => (
            <circle key={i} cx={((i * 137) % W) - W / 2} cy={(i * 61) % (H - 120)} r={9 + (i % 4) * 5} fill="#d946ef" opacity={0.55} className="animate-ping" style={{ transformBox: "fill-box", transformOrigin: "center", animationDelay: `${(i % 7) * 0.15}s` }} />
          ))}
        </svg>
      </div>
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <button className="h-8 w-8 rounded bg-slate-950/80 text-lg text-cyan-100" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.5, z + 0.2))}>+</button>
        <button className="h-8 w-8 rounded bg-slate-950/80 text-lg text-cyan-100" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))}>−</button>
      </div>
    </div>
  );
}
