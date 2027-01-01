import { ReactNode, useEffect, useRef, useState } from "react";
import { active, asBattle, cast, COLS, cost, endTurn, Field, reach, reachable, ROWS, targets, think, tileKey, Unit, walk } from "@/lib/tactics";
import { Battle, Kind, movesOf, stats } from "@/lib/monsters";
import { sfx } from "./chiptune";

const TW = 26;
const TH = 14;
const INK = "#2b1a12";
const iso = (x: number, y: number) => ({ sx: (x - y) * TW, sy: (x + y) * TH });
const LEFT = -ROWS * TW - 6;
const WIDTH = (COLS + ROWS) * TW + 12;
const TOP = -70;
const HEIGHT = (COLS + ROWS) * TH + 90;

/** Each kind of ability lands with its own shapes. */
const SPELL: Record<Kind, [string, string]> = {
  flame: ["#ff7a1a", "▲"], flow: ["#38bdf8", "●"], growth: ["#4ade80", "✿"], signal: ["#fde047", "⚡"],
  static: ["#c084fc", "▚"], data: ["#fb7185", "■"], plain: ["#ffffff", "✦"],
};
function Spell({ kind }: { kind: Kind }) {
  const [color, glyph] = SPELL[kind];
  return (
    <span className="toon-spell absolute bottom-1 left-1/2 h-0 w-0" aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i} className="absolute text-xl font-black" style={{ color, textShadow: "0 0 4px #2b1a12", left: Math.cos((i * 6.28) / 7) * 24 - 8, top: Math.sin((i * 6.28) / 7) * 20 - 22 }}>{glyph}</span>
      ))}
    </span>
  );
}

interface Props {
  start: Field;
  sound: boolean;
  art: (u: Unit) => ReactNode;
  onEnd: (b: Battle) => void;
}

export default function Tactics({ start, sound, art, onEnd }: Props) {
  const [f, setF] = useState(start);
  const [move, setMove] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, []);
  const me = active(f);
  const mine = me.side === "mine" && !f.over;

  // The other side plays one action at a time so you can follow it.
  useEffect(() => {
    if (f.over || me.side === "mine") return;
    const t = window.setTimeout(() => setF((now) => think(now, Math.random())), 700);
    return () => window.clearTimeout(t);
  }, [f, me.side]);
  useEffect(() => { if (sound && f.hit) sfx("hit"); }, [f.hit?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const walkable = mine && !move ? reachable(f, me.id) : new Map<string, number>();
  const aims = mine && move ? targets(f, move) : [];
  const inReach = (x: number, y: number) => !!move && mine && Math.abs(x - me.x) + Math.abs(y - me.y) <= reach(move);

  const press = (x: number, y: number) => {
    if (!mine) return;
    if (move) {
      const t = aims.find((u) => u.x === x && u.y === y);
      if (t) { setF((now) => cast(now, move, t.id, Math.random())); setMove(null); }
      return;
    }
    setF((now) => walk(now, x, y));
  };

  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const p = iso(x, y);
    const k = tileKey(x, y);
    const rock = f.rocks.includes(k);
    const aimed = aims.some((u) => u.x === x && u.y === y);
    const fill = aimed ? "#ff7a59" : walkable.has(k) ? "#8fd0ff" : inReach(x, y) ? "#c9a7ff" : (x + y) % 2 ? "#a9cf6a" : "#b9da78";
    tiles.push(
      <g key={k} transform={`translate(${p.sx} ${p.sy})`}>
        <polygon data-cell={k} points={`${-TW},0 0,${TH} ${TW},0 0,${-TH}`} fill={fill} stroke="#6f9440" strokeWidth={1} onClick={() => press(x, y)} />
        {rock && (<g stroke={INK} strokeWidth={1.5} style={{ pointerEvents: "none" }}><path d="M-15 2 L-12 -13 L-1 -20 L12 -12 L16 2 L0 9 Z" fill="#9aa3ae" /><path d="M-12 -13 L0 -7 L12 -12 M0 -7 L0 9" fill="none" /></g>)}
      </g>,
    );
  }

  return (
    <div ref={top} className="scroll-mt-14 space-y-2" role="dialog" aria-label="Battle">
      <div className="flex gap-1 overflow-x-auto" aria-label="Turn order">
        {f.order.map((id) => f.units.find((u) => u.id === id)!).filter((u) => u.hp > 0).map((u) => (
          <span key={u.id} className={`shrink-0 rounded-full border-2 px-2 py-0.5 text-[10px] ${u.id === me.id ? "border-amber-300 bg-amber-300 font-bold text-slate-950" : u.side === "mine" ? "border-cyan-500 text-cyan-100" : "border-rose-500 text-rose-100"}`}>{u.name}</span>
        ))}
      </div>
      <div className="relative overflow-hidden rounded-xl border-4 border-amber-800 bg-gradient-to-b from-sky-400 to-emerald-900">
        <svg viewBox={`${LEFT} ${TOP} ${WIDTH} ${HEIGHT}`} className="block w-full">{tiles}</svg>
        {[...f.units].filter((u) => u.hp > 0).sort((a, b) => a.x + a.y - b.x - b.y).map((u) => {
          const p = iso(u.x, u.y);
          const max = stats(u).hp;
          return (
            <div key={u.id} className="pointer-events-none absolute flex w-[16%] flex-col items-center justify-end transition-all duration-500" style={{ left: `${((p.sx - LEFT) / WIDTH) * 100}%`, top: `${((p.sy + 5 - TOP) / HEIGHT) * 100}%`, transform: "translate(-50%, -100%)", zIndex: 10 + u.x + u.y }}>
              {f.hit?.id === u.id && <span key={f.hit.n} className="fx-pop absolute -top-3 text-base font-black text-yellow-300" style={{ textShadow: "0 0 3px #000, 0 0 3px #000" }}>{f.hit.text}</span>}
              <span className="h-1.5 w-10 overflow-hidden rounded bg-slate-900"><span className={`block h-full ${u.side === "mine" ? "bg-emerald-400" : "bg-rose-500"}`} style={{ width: `${(u.hp / max) * 100}%` }} /></span>
              <span key={f.hit?.by === u.id ? `strike${f.hit.n}` : "idle"} className={f.hit?.by === u.id ? "toon-lunge" : undefined}>
                <span className={`fx-bob block rounded-full drop-shadow-[0_3px_0_rgba(43,26,18,0.35)] ${u.id === me.id ? "ring-2 ring-amber-300" : ""}`}>{art(u)}</span>
              </span>
              {f.hit?.id === u.id && <Spell key={`s${f.hit.n}`} kind={f.hit.kind} />}
            </div>
          );
        })}
        {f.hit && !f.units.find((u) => u.id === f.hit!.id && u.hp > 0) && <span key={f.hit.n} className="fx-pop absolute left-1/2 top-2 -translate-x-1/2 text-lg font-black text-yellow-300">{f.hit.text} KO!</span>}
      </div>
      <p className="min-h-[2.5rem] rounded border-2 border-amber-800 bg-amber-50 px-3 py-1 text-xs text-slate-900" aria-live="polite">{f.log}</p>
      {f.over ? (
        <button className="w-full rounded-lg border-b-4 border-amber-800 bg-amber-400 py-3 font-bold text-slate-950" onClick={() => onEnd(asBattle(f))}>
          {f.over === "won" ? "Victory! Continue" : "Defeated. Go back"}
        </button>
      ) : (
        <>
          <div className="flex justify-between text-[11px] text-cyan-100">
            <span>{mine ? `${me.name}: ★ ${me.ap} action · 👣 ${me.mp} steps` : `${me.name} is thinking…`}</span>
            <span>{me.hp}/{stats(me).hp} HP</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {mine && movesOf(me).map((n) => (
              <button key={n} aria-pressed={move === n} disabled={me.ap < cost(n)}
                onClick={() => { if (reach(n) === 0) { setF((now) => cast(now, n, me.id, Math.random())); setMove(null); } else setMove((m) => (m === n ? null : n)); }}
                className={`rounded-lg border-2 py-2 text-xs disabled:opacity-40 ${move === n ? "border-amber-300 bg-amber-300/20 text-amber-100" : "border-cyan-700 text-cyan-100"}`}>
                <b className="block">{n}</b>
                <span className="text-muted-foreground">★{cost(n)} · {reach(n) ? `reach ${reach(n)}` : "self"}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button disabled={!mine} className="flex-1 rounded-lg border-b-4 border-emerald-900 bg-emerald-600 py-2 text-sm font-bold text-white disabled:opacity-40" onClick={() => { setMove(null); setF((now) => endTurn(now)); }}>End turn</button>
            <button className="rounded-lg border border-border px-3 text-xs text-muted-foreground" onClick={() => onEnd(asBattle({ ...f, over: "lost" }))}>Give up</button>
          </div>
          <p className="text-[10px] text-muted-foreground">Blue tiles: where you can walk. Pick an ability, then tap a red tile to strike.</p>
        </>
      )}
    </div>
  );
}
