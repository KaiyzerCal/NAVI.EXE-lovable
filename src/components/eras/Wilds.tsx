import { useEffect, useRef, useState } from "react";
import { BURST_CD, haul, IDLE, Input, Run, startRun, stepRun, VIEW, ZONES } from "@/lib/wilds";
import type { WildScene } from "./wildScene";
import { useStage } from "./useStage";
import { playMusic, sfx, stopMusic } from "./chiptune";

const H = 240;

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
  const box = useRef<HTMLDivElement>(null);
  const { scene, failed } = useStage<WildScene>(async () => {
    const { WildScene, startWildGame } = await import("./wildScene");
    if (!box.current) return null;
    const made = new WildScene(zone, run.current);
    return { scene: made, game: startWildGame(box.current, made) };
  }, box);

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
      scene.current?.draw(now);
      setFrame((f) => f + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    if (soundRef.current) playMusic("island");
    return () => { cancelAnimationFrame(raf); stopMusic(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map: Record<string, keyof Input> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "jump", " ": "jump", z: "attack", x: "burst", c: "cast", v: "mend" };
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
      <div className="relative overflow-hidden rounded-xl border-4 border-amber-800" style={{ background: zone.sky[0] }}>
        <div ref={box} className="aspect-[3/2] w-full" />
        {/* Your Navi, in whatever skin it wears, drawn over the game. */}
        <div className="pointer-events-none absolute flex h-0 w-0 items-end justify-center" style={{ left: `${((behind.x - s.face * 26 - cam) / VIEW) * 100}%`, top: `${(behind.y / H) * 100}%` }}>
          <div className="absolute bottom-0 flex h-16 w-16 items-end justify-center">{navi}</div>
        </div>
        <div className="absolute left-2 top-2 h-3 w-28 overflow-hidden rounded-full border border-black bg-slate-900">
          <div className="h-full bg-rose-500" style={{ width: `${(s.hp / s.maxHp) * 100}%` }} />
          <span className="absolute inset-0 text-center text-[8px] font-bold leading-[10px] text-white">{s.hp}/{s.maxHp}</span>
        </div>
        {!boss.dead && !s.boss && <span className="absolute right-2 top-1 text-[10px] font-bold text-white" style={{ textShadow: "0 0 3px #000, 0 0 3px #000" }}>Boss {Math.max(0, Math.round((boss.x - s.x) / 20))}m ▶</span>}
        {failed && <p className="absolute inset-0 flex items-center justify-center bg-slate-950/80 text-sm text-white" role="status">The zone did not load. Head home and try again.</p>}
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
      <div className="flex items-center gap-2" style={{ touchAction: "none" }}>
        <button className={`${pad} flex-1 border-purple-900 bg-purple-600 text-sm text-white ${s.mp < 1 ? "opacity-40" : ""}`} {...hold("cast")}>✦ Data Bolt (1)</button>
        <button className={`${pad} flex-1 border-rose-900 bg-rose-600 text-sm text-white ${s.mp < 2 ? "opacity-40" : ""}`} {...hold("mend")}>✚ Patch (2)</button>
        <span className="text-sm text-cyan-100" aria-label={`${s.mp} energy`}>{"◆".repeat(s.mp)}<span className="opacity-30">{"◆".repeat(3 - s.mp)}</span></span>
      </div>
      {s.combo > 1 && <p className="text-center text-sm font-black text-amber-300">{s.combo === 3 ? "FINISHER!" : "Combo ×2"}</p>}
      <button className="w-full rounded border border-cyan-600 py-2 text-sm text-cyan-100" onClick={() => onLeave({ ...haul(s), boss: s.boss, kills: s.kills })}>
        Head home with ◆ {haul(s).crystals}
      </button>
      <p className="text-[10px] text-muted-foreground">Burst recharges every {BURST_CD} seconds. Three quick hits chain a finisher; beating a foe restores energy. Keyboard: arrows, space, Z, X, C, V.</p>
    </div>
  );
}
