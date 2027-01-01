import { useEffect, useRef, useState } from "react";
import { BURST_CD, FLOOR, haul, IDLE, Input, Run, startRun, stepRun, VIEW, ZONES } from "@/lib/wilds";
import { Chibi, Critter } from "./Toon";
import { playMusic, sfx, stopMusic } from "./chiptune";

const H = 240;
const INK = "#2b1a12";

interface Props {
  zoneId: string;
  level: number;
  edge: number;
  sound: boolean;
  navi: React.ReactNode;
  onLeave: (result: { crystals: number; xp: number; boss: boolean; kills: number }) => void;
}

export default function Wilds({ zoneId, level, edge, sound, navi, onLeave }: Props) {
  const zone = ZONES.find((z) => z.id === zoneId)!;
  const run = useRef<Run>(startRun(zoneId, level, edge));
  const input = useRef<Input>({ ...IDLE });
  const trail = useRef<{ x: number; y: number }[]>([]);
  const [, setFrame] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const before = run.current;
      run.current = stepRun(before, input.current, dt);
      const now = run.current;
      if (soundRef.current) {
        if (now.kills > before.kills) sfx("win");
        else if (now.hp < before.hp) sfx("hit");
        else if (now.crystals > before.crystals) sfx("gain");
      }
      trail.current.push({ x: now.x, y: now.y });
      if (trail.current.length > 16) trail.current.shift();
      setFrame((f) => f + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    if (soundRef.current) playMusic("island");
    return () => { cancelAnimationFrame(raf); stopMusic(); };
  }, []);

  useEffect(() => {
    const map: Record<string, keyof Input> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "jump", " ": "jump", z: "attack", x: "burst" };
    const set = (on: boolean) => (e: KeyboardEvent) => { const k = map[e.key]; if (k) { e.preventDefault(); input.current[k] = on; } };
    const down = set(true), up = set(false);
    const drop = () => { input.current = { ...IDLE }; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", drop);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", drop); };
  }, []);

  const s = run.current;
  const cam = Math.max(0, Math.min(zone.width - VIEW, s.x - VIEW / 2));
  const behind = trail.current[0] ?? s;
  const boss = s.mobs[s.mobs.length - 1];
  const hold = (k: keyof Input) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); (e.target as Element).releasePointerCapture?.(e.pointerId); input.current[k] = true; },
    onPointerUp: () => { input.current[k] = false; },
    onPointerLeave: () => { input.current[k] = false; },
    onPointerCancel: () => { input.current[k] = false; },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const pad = "h-14 rounded-xl border-b-4 text-lg font-bold active:translate-y-0.5 select-none";

  return (
    <div ref={top} className="scroll-mt-14 space-y-2" role="dialog" aria-label={zone.name}>
      <div className="flex items-center justify-between font-mono text-xs text-cyan-50">
        <b>{zone.name}</b>
        <span>◆ {s.crystals} · ★ {s.xp} xp · {s.kills} beaten</span>
      </div>
      <div className="overflow-hidden rounded-xl border-4 border-amber-800">
        <svg viewBox={`0 0 ${VIEW} ${H}`} className="block w-full touch-none">
          <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={zone.sky[0]} /><stop offset="1" stopColor={zone.sky[1]} /></linearGradient></defs>
          <rect width={VIEW} height={H} fill="url(#sky)" />
          {/* Far things drift past slower than near ones. */}
          <g transform={`translate(${-cam * 0.15} 0)`} opacity={0.9}>
            {Array.from({ length: 9 }, (_, i) => <g key={i} transform={`translate(${i * 130 + 30} ${34 + (i % 3) * 16})`}><ellipse rx={30} ry={11} fill="#fff" opacity={0.8} /><ellipse cx={14} cy={-7} rx={18} ry={11} fill="#fff" opacity={0.8} /></g>)}
          </g>
          {[0.35, 0.6].map((depth, k) => (
            <g key={depth} transform={`translate(${-cam * depth} 0)`}>
              {Array.from({ length: Math.ceil((zone.width * depth + VIEW) / 150) }, (_, i) => (
                <path key={i} d={`M${i * 150 - 90} ${FLOOR} Q${i * 150} ${60 + k * 60 + (i % 3) * 14} ${i * 150 + 90} ${FLOOR} Z`} fill={zone.hills[k]} />
              ))}
            </g>
          ))}
          <g transform={`translate(${-cam} 0)`}>
            <rect x={0} y={FLOOR} width={zone.width} height={H - FLOOR} fill={zone.ground[1]} stroke={INK} strokeWidth={2} />
            <rect x={0} y={FLOOR} width={zone.width} height={9} fill={zone.ground[0]} stroke={INK} strokeWidth={1.5} />
            {Array.from({ length: Math.floor(zone.width / 46) }, (_, i) => (
              <g key={i} transform={`translate(${i * 46 + 20} ${FLOOR})`}>
                <path d="M-5 0 q2 -8 4 0 q2 -11 4 0 q2 -6 3 0" fill={zone.ground[0]} />
                {i % 3 === 0 && <circle cx={14} cy={-3} r={3} fill={["#ff7ab6", "#fff", "#ffd23f"][i % 9 / 3]} stroke={INK} />}
                <circle cx={6} cy={18 + (i % 4) * 4} r={2.5} fill={INK} opacity={0.18} />
              </g>
            ))}
            {zone.platforms.map((p) => (
              <g key={p.x} stroke={INK} strokeWidth={1.8}>
                <path d={`M${p.x} ${p.y} h${p.w} q4 8 -6 13 q-${p.w / 2 - 6} 10 -${p.w - 12} 0 q-10 -5 -6 -13 Z`} fill={zone.ground[1]} />
                <rect x={p.x - 3} y={p.y - 2} width={p.w + 6} height={7} rx={3.5} fill={zone.ground[0]} />
              </g>
            ))}
            {s.drops.map((d, i) => <polygon key={i} points={`${d.x},${d.y - 18} ${d.x + 7},${d.y - 10} ${d.x},${d.y - 2} ${d.x - 7},${d.y - 10}`} fill="#67e8f9" stroke={INK} strokeWidth={1.5} className="animate-pulse" />)}
            {s.mobs.filter((m) => !m.dead).map((m) => (
              <g key={m.id} transform={`translate(${m.x} ${m.y})`}>
                <g transform={`scale(${(m.boss ? 2.3 : 1) * -m.dir} ${m.boss ? 2.3 : 1})`}><Critter beast={m.beast} hurt={m.hurt > 0} boss={m.boss} /></g>
                {(m.hp < m.max || m.boss) && (
                  <g transform={`translate(0 ${m.boss ? -84 : -40})`}>
                    <rect x={-20} width={40} height={5} rx={2} fill={INK} />
                    <rect x={-19} y={1} width={38 * (m.hp / m.max)} height={3} fill="#f43f5e" />
                    {m.boss && <text y={-4} textAnchor="middle" fontSize={10} fontWeight="bold" fill="#fff" stroke={INK} strokeWidth={2.5} paintOrder="stroke">{m.name}</text>}
                  </g>
                )}
              </g>
            ))}
            <foreignObject x={behind.x - 20 - s.face * 26} y={behind.y - 42} width={44} height={46} style={{ pointerEvents: "none" }}>
              <div className="flex h-full w-full items-end justify-center">{navi}</div>
            </foreignObject>
            <g transform={`translate(${s.x} ${s.y}) scale(${s.face} 1)`} opacity={s.safe > 0 && Math.floor(s.safe * 10) % 2 ? 0.4 : 1}>
              <Chibi swing={s.swing > 0.15} walking={s.vx !== 0 && s.grounded} />
              {s.swing > 0.15 && <path d="M18 -40 Q44 -20 18 2" fill="none" stroke="#fff" strokeWidth={4} opacity={0.9} />}
            </g>
            {s.burst > 0 && <circle cx={s.x} cy={s.y - 20} r={(0.4 - s.burst) * 280} fill="none" stroke="#67e8f9" strokeWidth={6} opacity={s.burst * 2.2} />}
            {s.pops.map((p, i) => <text key={i} x={p.x} y={p.y} textAnchor="middle" fontSize={13} fontWeight="bold" fill={p.bad ? "#ff5d73" : "#ffe45e"} stroke={INK} strokeWidth={3} paintOrder="stroke">{p.text}</text>)}
          </g>
          <g transform="translate(8 8)">
            <rect width={104} height={12} rx={6} fill={INK} />
            <rect x={2} y={2} width={100 * (s.hp / s.maxHp)} height={8} rx={4} fill="#ff5d73" />
            <text x={52} y={9} textAnchor="middle" fontSize={8} fontWeight="bold" fill="#fff">{s.hp}/{s.maxHp}</text>
          </g>
          {!boss.dead && s.boss === false && <text x={VIEW - 8} y={17} textAnchor="end" fontSize={9} fontWeight="bold" fill="#fff" stroke={INK} strokeWidth={2.5} paintOrder="stroke">Boss {Math.max(0, Math.round((boss.x - s.x) / 20))}m ▶</text>}
        </svg>
      </div>
      {s.over && <p className="rounded border border-rose-400 p-2 text-center text-sm text-rose-100" role="status">You are knocked out. You keep half of what you carried.</p>}
      {s.boss && <p className="rounded border border-amber-300 p-2 text-center text-sm text-amber-100" role="status">{zone.boss.name} is beaten! Pick up the crystals, then head home.</p>}
      <div className="grid grid-cols-5 gap-2" style={{ touchAction: "none" }}>
        <button aria-label="Run left" className={`${pad} border-slate-900 bg-slate-600 text-white`} {...hold("left")}>◀</button>
        <button aria-label="Run right" className={`${pad} border-slate-900 bg-slate-600 text-white`} {...hold("right")}>▶</button>
        <button aria-label="Jump" className={`${pad} border-emerald-900 bg-emerald-600 text-white`} {...hold("jump")}>⤒</button>
        <button aria-label="Attack" className={`${pad} border-amber-800 bg-amber-500 text-slate-950`} {...hold("attack")}>⚔</button>
        <button aria-label="Burst" className={`${pad} border-cyan-900 bg-cyan-500 text-slate-950 ${s.burstCd > 0 ? "opacity-40" : ""}`} {...hold("burst")}>{s.burstCd > 0 ? Math.ceil(s.burstCd) : "✺"}</button>
      </div>
      <button className="w-full rounded border border-cyan-600 py-2 text-sm text-cyan-100" onClick={() => onLeave({ ...haul(s), boss: s.boss, kills: s.kills })}>
        Head home with ◆ {haul(s).crystals}
      </button>
      <p className="text-[10px] text-muted-foreground">Burst recharges every {BURST_CD} seconds. Keyboard: arrows, space, Z and X.</p>
    </div>
  );
}
