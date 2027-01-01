import { Suspense, useEffect, useState } from "react";
import { skinSprite } from "@/components/SkinArt";
import { act, canMove, Fight, Move } from "@/lib/eraTwo";
import { sfx } from "./chiptune";

interface Props { start: Fight; winLabel: string; partners: string[]; naviArt?: string; sound: boolean; onEnd: (f: Fight) => void }

const title = (k: string) => k[0] + k.slice(1).toLowerCase();

function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded bg-slate-800">
      <div className={`h-full ${tone} transition-all duration-500`} style={{ width: `${(value / max) * 100}%` }} />
    </div>
  );
}

export default function FightView({ start, winLabel, partners, naviArt, sound, onEnd }: Props) {
  const [f, setF] = useState(start);
  const [shake, setShake] = useState(0);
  const Rogue = skinSprite(f.rogue);

  useEffect(() => {
    if (f.over && sound) sfx(f.over === "won" ? "win" : "lose");
  }, [f.over, sound]);

  const move = (m: Move) => {
    if (sound) sfx("hit");
    setShake((n) => n + 1);
    setF((old) => act(old, m, partners, Math.random()));
  };

  const buttons: [Move, string][] = [["strike", "Strike"], ["guard", "Guard"], ["burst", `Burst ${f.charge}/3`], ["assist", "Partner"]];

  return (
    <div className="rounded-lg border-2 border-fuchsia-500/70 bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-950 p-3 space-y-3" role="dialog" aria-label="Fight">
      <div className="flex items-end justify-between gap-3">
        <div className="flex-1 space-y-1 text-center">
          {naviArt && <img key={shake} src={naviArt} alt="Your Navi" className="mx-auto h-28 animate-in slide-in-from-left-4" />}
          <p className="text-xs font-mono text-cyan-100">Your Navi {f.hp}/{f.maxHp}</p>
          <Bar value={f.hp} max={f.maxHp} tone="bg-cyan-400" />
        </div>
        <div className="flex-1 space-y-1 text-center">
          <div key={shake} className={`mx-auto flex h-28 items-center justify-center animate-in slide-in-from-right-4 ${f.winding ? "drop-shadow-[0_0_14px_#f43f5e]" : ""} ${f.over === "won" ? "opacity-40" : ""}`}>
            {Rogue && <Suspense fallback={null}><Rogue size={112} animated /></Suspense>}
          </div>
          <p className="text-xs font-mono text-fuchsia-100">{title(f.rogue)} T{f.tier} {f.foe}/{f.maxFoe}</p>
          <Bar value={f.foe} max={f.maxFoe} tone="bg-fuchsia-500" />
        </div>
      </div>
      <p className="min-h-[2.5rem] font-mono text-sm text-cyan-50" aria-live="polite">{f.line}</p>
      {f.over ? (
        <button className="w-full rounded border border-cyan-400 py-2 text-sm text-cyan-100" onClick={() => onEnd(f)}>
          {f.over === "won" ? winLabel : "Step back and try again"}
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {buttons.filter(([m]) => m !== "assist" || partners.length > 0).map(([m, label]) => (
            <button
              key={m}
              disabled={!canMove(f, m, partners)}
              onClick={() => move(m)}
              className="rounded border border-cyan-700 py-3 text-sm text-cyan-100 disabled:opacity-40"
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
