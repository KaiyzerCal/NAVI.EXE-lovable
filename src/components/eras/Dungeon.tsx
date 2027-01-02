import { ReactNode, useEffect, useRef, useState } from "react";
import { useAppData } from "@/contexts/AppDataContext";
import { begin, Dir, DUNGEONS, resetRoom, Run, shielded, SIZE, step, tileAt, TOOLS } from "@/lib/dungeon";
import { sfx } from "./chiptune";

const T = 40;

interface Props {
  id: string;
  /** Era 1 draws it like an old handheld. */
  retro?: boolean;
  navi: ReactNode;
  sound: boolean;
  onLeave: (won: boolean, treasures: number) => void;
}

function Tile({ t, x, y, retro, open }: { t: string; x: number; y: number; retro?: boolean; open: boolean }) {
  const c = retro
    ? { floor: (x + y) % 2 ? "#9bbc0f" : "#93b30f", wall: "#306230", edge: "#0f380f", accent: "#0f380f", gap: "#0f380f", light: "#c4dc50" }
    : { floor: (x + y) % 2 ? "#3b3a78" : "#42418a", wall: "#1e1b4b", edge: "#818cf8", accent: "#fcd34d", gap: "#04071c", light: "#67e8f9" };
  const wall = t === "#" || t === "c";
  return (
    <g transform={`translate(${x * T} ${y * T})`}>
      <rect width={T} height={T} fill={wall ? c.wall : t === "w" ? c.gap : c.floor} />
      {wall && <path d={`M0 ${T / 2}H${T}M${T / 2} 0V${T / 2}M${T / 4} ${T / 2}V${T}`} stroke={c.edge} strokeOpacity={0.35} strokeWidth={2} />}
      {wall && <rect width={T} height={5} fill={c.edge} fillOpacity={0.5} />}
      {t === "c" && <path d="M22 4 L15 16 L24 20 L14 36 M24 20 L33 27" stroke={retro ? "#9bbc0f" : "#fcd34d"} strokeWidth={2.5} fill="none" />}
      {t === "w" && <path d="M4 12 q8 -6 16 0 t16 0 M4 28 q8 -6 16 0 t16 0" stroke={c.light} strokeOpacity={0.5} fill="none" />}
      {t === "D" && <rect x={5} y={5} width={T - 10} height={T - 10} rx={4} fill={c.light} fillOpacity={0.25} />}
      {t === "s" && <g><circle cx={20} cy={20} r={13} fill="none" stroke={c.accent} strokeWidth={3} /><circle cx={20} cy={20} r={5} fill={c.accent} /></g>}
      {t === "G" && [8, 16, 24, 32].map((i) => <rect key={i} x={i - 2} y={2} width={4} height={36} fill={c.accent} />)}
      {t === "L" && <g><rect x={3} y={3} width={34} height={34} rx={5} fill={c.accent} /><circle cx={20} cy={17} r={6} fill={c.edge === "#0f380f" ? "#9bbc0f" : "#1e1b4b"} /><rect x={17} y={19} width={6} height={12} fill={retro ? "#9bbc0f" : "#1e1b4b"} /></g>}
      {t === "k" && <path d="M13 14a7 7 0 1 0 0.1 0 M19 22 L33 34 M28 30 l5 -5 M23 26 l5 -5" stroke={c.accent} strokeWidth={4} fill="none" />}
      {t === "P" && <g fill={c.accent}><rect x={9} y={8} width={22} height={12} rx={2} /><rect x={17} y={18} width={6} height={18} /></g>}
      {t === "T" && <path d="M10 30 C10 8 34 8 30 22 M30 22 l-7 -2 M30 22 l3 -7" stroke={c.accent} strokeWidth={4} fill="none" />}
      {t === "*" && <path d="M20 6 L32 20 L20 34 L8 20 Z" fill={c.light} stroke={c.edge} strokeWidth={2} />}
      {t === "B" && (
        <g>
          <circle cx={20} cy={20} r={18} fill={retro ? "#0f380f" : "#a21caf"} />
          <circle cx={13} cy={17} r={4} fill="#fff" /><circle cx={27} cy={17} r={4} fill="#fff" />
          <path d="M11 30 l5 -5 l4 5 l4 -5 l5 5" stroke="#fff" strokeWidth={2.5} fill="none" />
          {!open && <circle cx={20} cy={20} r={22} fill="none" stroke={c.light} strokeWidth={3} strokeDasharray="7 4" />}
        </g>
      )}
    </g>
  );
}

export default function Dungeon({ id, retro, navi, sound, onLeave }: Props) {
  const { quests } = useAppData();
  // Every real quest finished today is an extra heart, up to three.
  const [run, setRun] = useState<Run>(() => {
    const today = new Date().toDateString();
    return begin(id, quests.filter((q) => q.completed && new Date(q.updated_at).toDateString() === today).length);
  });
  const treasures = useRef(0);
  const d = DUNGEONS[id];

  const go = (dir: Dir) => setRun((r) => step(r, dir));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dir = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const)[e.key as "ArrowUp"];
      if (dir) { e.preventDefault(); go(dir); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!run.log) return;
    if (run.log === "A cache of crystals.") treasures.current += 1;
    if (sound) sfx(run.over === "won" ? "win" : run.over === "lost" ? "lose" : run.log.startsWith("Static") ? "hit" : "gain");
  }, [run.log, run.steps]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Tap a tile to step toward it. */
  const tap = (x: number, y: number) => {
    const dx = x - run.x;
    const dy = y - run.y;
    if (!dx && !dy) return;
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  const tiles = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    tiles.push(<g key={`${x},${y}`} data-cell={`${x},${y}`} onClick={() => tap(x, y)}><Tile t={tileAt(run, x, y)} x={x} y={y} retro={retro} open={!shielded(run)} /></g>);
  }
  const pad = (dir: Dir, label: string) => (
    <button type="button" aria-label={`Move ${dir}`} className="h-14 w-16 select-none rounded-xl border-2 border-indigo-300/70 bg-slate-900 text-2xl text-cyan-100 active:bg-indigo-600" onClick={() => go(dir)}>{label}</button>
  );
  const [rx, ry] = run.room.split(",").map(Number);

  return (
    <div className="space-y-2" role="dialog" aria-label={d.name}>
      <div className="flex items-center justify-between font-mono text-sm text-cyan-50">
        <b>{d.name}</b>
        <button className="rounded-full border border-cyan-300/70 px-3 py-1 text-xs" onClick={() => onLeave(false, treasures.current)}>Leave</button>
      </div>
      <div className="flex items-center justify-between text-sm text-cyan-50">
        <span aria-label={`${run.hearts} of ${run.maxHearts} hearts`} className="text-rose-400">{"♥".repeat(run.hearts)}<span className="opacity-30">{"♥".repeat(run.maxHearts - run.hearts)}</span></span>
        <span className="text-xs">🗝 {run.keys}{run.tools.map((t) => ` · ${TOOLS[t].name}`)}</span>
        <svg viewBox="0 0 30 30" className="h-8 w-8" aria-label="Map">
          {Object.keys(d.rooms).map((k) => { const [x, y] = k.split(",").map(Number); return <rect key={k} x={x * 10 + 1} y={y * 10 + 1} width={8} height={8} rx={1} fill={x === rx && y === ry ? "#fcd34d" : d.rooms[k].join("").includes("B") ? "#c026d3" : "#475569"} />; })}
        </svg>
      </div>
      <div className={`relative overflow-hidden rounded-xl border-4 ${retro ? "border-slate-600" : "border-indigo-300/70 shadow-[0_0_18px_rgba(129,140,248,0.6)]"}`}>
        <svg viewBox={`0 0 ${SIZE * T} ${SIZE * T}`} className="block w-full touch-manipulation">
          {tiles}
          {run.blocks.map((b) => { const [x, y] = b.split(",").map(Number); return <g key={b} transform={`translate(${x * T} ${y * T})`} className="pointer-events-none"><rect x={3} y={3} width={34} height={34} rx={5} fill={retro ? "#306230" : "#0e7490"} stroke={retro ? "#0f380f" : "#67e8f9"} strokeWidth={3} /><path d="M12 12 L28 28 M28 12 L12 28" stroke={retro ? "#9bbc0f" : "#a5f3fc"} strokeWidth={3} /></g>; })}
          {run.wisps.map((w, i) => <g key={i} transform={`translate(${w.x * T + 20} ${w.y * T + 20})`} className="pointer-events-none"><g className="fx-bob"><path d="M-13 8 Q-16 -14 0 -15 Q16 -14 13 8 L8 3 L4 12 L0 4 L-4 12 L-8 3 Z" fill={retro ? "#0f380f" : "#e879f9"} /><circle cx={-5} cy={-4} r={3} fill="#fff" /><circle cx={5} cy={-4} r={3} fill="#fff" /></g></g>)}
        </svg>
        <div className="pointer-events-none absolute flex items-end justify-center transition-all duration-150" style={{ left: `${(run.x / SIZE) * 100}%`, top: `${(run.y / SIZE) * 100}%`, width: `${100 / SIZE}%`, height: `${100 / SIZE}%` }}>
          <div className="flex shrink-0 items-end justify-center">{navi}</div>
        </div>
      </div>
      <p className="min-h-[3rem] rounded-lg border border-indigo-300/50 bg-slate-950/90 px-3 py-2 text-sm text-cyan-50" aria-live="polite">{run.log}</p>
      {run.over ? (
        <div className="space-y-2">
          <button className="w-full rounded-xl border-b-4 border-amber-800 bg-amber-400 py-3 font-bold text-slate-950" onClick={() => onLeave(run.over === "won", treasures.current)}>
            {run.over === "won" ? "Claim your reward" : "Head back"}
          </button>
          {run.over === "lost" && <button className="w-full rounded border border-cyan-500 py-2 text-sm text-cyan-100" onClick={() => { treasures.current = 0; setRun(begin(id, run.maxHearts - 3)); }}>Try again</button>}
        </div>
      ) : (
        <div className="flex items-end justify-between">
          <button className="rounded border border-border px-3 py-2 text-xs text-muted-foreground" onClick={() => setRun(resetRoom)}>Reset room</button>
          <div className="grid grid-cols-3 gap-1">
            <span />{pad("up", "▲")}<span />
            {pad("left", "◀")}{pad("down", "▼")}{pad("right", "▶")}
          </div>
        </div>
      )}
    </div>
  );
}
