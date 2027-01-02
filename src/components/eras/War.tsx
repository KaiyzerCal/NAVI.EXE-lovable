import { ReactNode, useEffect, useRef, useState } from "react";
import { deploy, KINDS, naviStrike, Soldier, startWar, tick, Unit, UNITS, War as WarState, CAMPS, Army, home, campPay } from "@/lib/war";
import { sfx } from "./chiptune";

interface Props {
  camp: number;
  army: Army;
  dojo: number;
  naviLevel: number;
  navi: ReactNode;
  sound: boolean;
  onLeave: (won: boolean, survivors: Army) => void;
}

const W = 300;
const H = 420;
const laneX = (lane: number) => 50 + lane * 100;
const y = (at: number) => H - 30 - (at / 100) * (H - 90);

function Piece({ s, mine }: { s: Soldier; mine?: boolean }) {
  const x = laneX(s.lane) + (mine ? ((s.id % 5) - 2) * 9 : 0);
  return (
    <g style={{ transform: `translate(${x}px, ${y(s.at)}px)`, transition: "transform 250ms linear" }}>
      {s.kind === "tower" ? (
        <g><path d="M-14 12 L-10 -20 H10 L14 12 Z" fill="#7c3aed" stroke="#c4b5fd" strokeWidth={2} /><circle cy={-22} r={7} fill="#f0abfc" /></g>
      ) : s.kind === "wisp" ? (
        <path d="M-10 6 Q-12 -12 0 -12 Q12 -12 10 6 L5 2 L0 9 L-5 2 Z" fill="#e879f9" />
      ) : s.kind === "guard" ? (
        <g><rect x={-8} y={-8} width={16} height={16} rx={3} fill={UNITS.guard.color} stroke="#0f172a" strokeWidth={2} /><rect x={-5} y={-4} width={10} height={4} fill="#0f172a" /></g>
      ) : s.kind === "ranger" ? (
        <g><circle r={8} fill={UNITS.ranger.color} stroke="#0f172a" strokeWidth={2} /><path d="M-9 -4 Q0 -17 9 -4" stroke="#fef9c3" strokeWidth={2} fill="none" /></g>
      ) : (
        <path d="M0 -11 L10 8 L-10 8 Z" fill={UNITS.breaker.color} stroke="#0f172a" strokeWidth={2} />
      )}
      <rect x={-10} y={13} width={20} height={3} fill="#0f172a" />
      <rect x={-10} y={13} width={Math.max(0, (s.hp / s.max) * 20)} height={3} fill={mine ? "#34d399" : "#fb7185"} />
    </g>
  );
}

export default function War({ camp, army, dojo, naviLevel, navi, sound, onLeave }: Props) {
  const [war, setWar] = useState<WarState>(() => startWar(camp, army, dojo));
  const [pick, setPick] = useState<Unit | "navi">(() => KINDS.find((k) => army[k] > 0) ?? "guard");
  const started = useRef(false);

  useEffect(() => {
    const t = window.setInterval(() => { if (started.current) setWar(tick); }, 250);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => { if (war.over && sound) sfx(war.over === "won" ? "win" : "lose"); }, [war.over, sound]);

  const send = (lane: number) => {
    started.current = true;
    if (sound) sfx(pick === "navi" ? "hit" : "build");
    setWar((w) => {
      const next = pick === "navi" ? naviStrike(w, lane, naviLevel) : deploy(w, pick, lane);
      if (pick !== "navi" && next.left[pick] === 0) setPick(KINDS.find((k) => next.left[k] > 0) ?? "navi");
      return next;
    });
    if (pick === "navi") setPick(KINDS.find((k) => war.left[k] > 0) ?? "navi");
  };
  const choice = (id: Unit | "navi", label: ReactNode, off: boolean) => (
    <button key={id} aria-pressed={pick === id} disabled={off} onClick={() => setPick(id)}
      className={`flex min-h-[4rem] flex-1 flex-col items-center justify-center rounded-xl border-2 bg-slate-950/90 text-xs text-cyan-50 disabled:opacity-40 ${pick === id ? "border-amber-300 shadow-[0_0_12px_#fcd34d]" : "border-indigo-300/60"}`}>
      {label}
    </button>
  );
  const pay = campPay(camp);

  return (
    <div className="space-y-2" role="dialog" aria-label={CAMPS[camp]}>
      <div className="flex items-center justify-between text-sm text-cyan-50">
        <b>{CAMPS[camp]}</b>
        <button className="rounded-full border border-cyan-300/70 px-3 py-1 text-xs" onClick={() => onLeave(war.over === "won", started.current ? home(war) : army)}>{war.over ? "Done" : "Retreat"}</button>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full rounded-2xl border-2 border-indigo-300/70 bg-gradient-to-b from-purple-950 via-indigo-900 to-emerald-900">
        {[0, 1, 2].map((lane) => (
          <g key={lane} onClick={() => send(lane)} role="button" aria-label={`Lane ${lane + 1}`} className="cursor-pointer">
            <rect x={lane * 100 + 4} y={44} width={92} height={H - 52} rx={12} fill="#ffffff" fillOpacity={0.07} />
          </g>
        ))}
        <g className="pointer-events-none">
          <g transform={`translate(${W / 2} 26)`}>
            <path d="M-22 12 L0 -20 L22 12 Z" fill="#c026d3" stroke="#f5d0fe" strokeWidth={2} />
            <rect x={-60} y={16} width={120} height={6} fill="#0f172a" />
            <rect x={-60} y={16} width={(war.core / war.maxCore) * 120} height={6} fill="#f0abfc" />
          </g>
          {war.theirs.map((s) => <Piece key={s.id} s={s} />)}
          {war.mine.map((s) => <Piece key={s.id} s={s} mine />)}
        </g>
      </svg>
      {war.over ? (
        <button className="w-full rounded-xl border-b-4 border-amber-800 bg-amber-400 py-3 font-bold text-slate-950" onClick={() => onLeave(war.over === "won", home(war))}>
          {war.over === "won" ? `Camp destroyed! Take ◆${pay.crystals} ✧${pay.essence}` : "The camp held. Head home"}
        </button>
      ) : (
        <>
          <div className="flex gap-2">
            {KINDS.map((k) => choice(k, <><b>{UNITS[k].name}</b><span>×{war.left[k]}</span></>, war.left[k] === 0))}
            {choice("navi", <><span className="flex h-8 items-end justify-center">{navi}</span><b>{war.struck ? "Used" : "Strike"}</b></>, war.struck)}
          </div>
          <p className="text-center text-xs text-cyan-100">Pick a troop, then tap a lane. Break the core at the top.</p>
        </>
      )}
    </div>
  );
}
