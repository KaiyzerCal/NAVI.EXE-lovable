import { Suspense, useEffect, useState } from "react";
import { skinSprite } from "@/components/SkinArt";
import { act, canMove, Fight, Move } from "@/lib/eraTwo";
import { sfx } from "./chiptune";
import SkillCards from "./SkillCards";
import { Card, playCard } from "@/lib/deck";

interface Props { start: Fight; winLabel: string; tea?: number; onTea?: () => void; foeArt?: string; foeHue?: number; retro?: boolean; chips?: number; onSync?: (f: Fight) => Fight; partners: string[]; naviArt?: string; naviNode?: React.ReactNode; sound: boolean; onEnd: (f: Fight) => void }

const title = (k: string) => k[0] + k.slice(1).toLowerCase();

function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded bg-slate-800">
      <div className={`h-full ${tone} transition-all duration-500`} style={{ width: `${(value / max) * 100}%` }} />
    </div>
  );
}

export default function FightView({ start, winLabel, tea = 0, onTea, foeArt, foeHue = 0, retro = false, chips = 0, onSync, partners, naviArt, naviNode, sound, onEnd }: Props) {
  const [f, setF] = useState(start);
  const [shake, setShake] = useState(0);
  const [used, setUsed] = useState<string[]>([]);
  const [floats, setFloats] = useState({ me: 0, foe: 0 });
  const Rogue = skinSprite(f.rogue);

  useEffect(() => {
    if (f.over && sound) sfx(f.over === "won" ? "win" : "lose");
  }, [f.over, sound]);

  const move = (m: Move) => {
    if (sound) sfx("hit");
    setShake((n) => n + 1);
    if (m === "item") onTea?.();
    const next = act(f, m, partners, Math.random());
    setFloats({ me: next.hp - f.hp, foe: next.foe - f.foe });
    setF(next);
  };

  const card = (c: Card) => {
    if (sound) sfx("hit");
    setShake((n) => n + 1);
    const next = playCard(f, c);
    setFloats({ me: next.hp - f.hp, foe: next.foe - f.foe });
    setUsed((u) => [...u, c.name]);
    setF(next);
  };

  const trySync = () => {
    if (!onSync) return;
    if (sound) sfx("build");
    setShake((n) => n + 1);
    const next = onSync(f);
    setFloats({ me: next.hp - f.hp, foe: 0 });
    setF(next);
  };

  const buttons: [Move, string][] = [["strike", "Strike"], ["guard", "Guard"], ["burst", `Burst ${f.charge}/3`], ["assist", "Partner"]];

  return (
    <div className={retro ? "retro-fight rounded-lg border-4 border-slate-600 p-3 space-y-3" : "rounded-lg border-2 border-fuchsia-500/70 bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-950 p-3 space-y-3"} role="dialog" aria-label="Fight">
      <div className={retro ? "flex flex-col gap-1" : "flex items-end justify-between gap-3"}>
        <div className={retro ? "w-3/5 space-y-1 self-start text-center" : "flex-1 space-y-1 text-center"}>
          <div className="relative">
            {naviNode ? <div key={shake} className={`mx-auto flex h-28 justify-center ${shake ? "fight-lunge" : ""}`}>{naviNode}</div> : naviArt && <img key={shake} src={naviArt} alt="Your Navi" className={`mx-auto h-28 ${shake ? "fight-lunge" : ""} ${floats.me < 0 ? "fight-hurt" : ""}`} />}
            {floats.me !== 0 && <span key={`me${shake}`} className={`damage-float ${floats.me < 0 ? "text-rose-300" : "text-emerald-300"}`}>{floats.me > 0 ? "+" : ""}{floats.me}</span>}
          </div>
          <p className="text-xs font-mono text-cyan-100">Your Navi {f.hp}/{f.maxHp}</p>
          <Bar value={f.hp} max={f.maxHp} tone="bg-cyan-400" />
        </div>
        <div className={retro ? "order-first w-3/5 space-y-1 self-end text-center" : "flex-1 space-y-1 text-center"}>
          <div className="relative">
            <div key={shake} className={`mx-auto flex h-28 items-center justify-center ${floats.foe < 0 ? "fight-hit" : "fight-idle"} ${f.winding ? "drop-shadow-[0_0_14px_#f43f5e]" : ""} ${f.over === "won" ? "fight-gone" : ""}`}>
              {foeArt ? <img src={foeArt} alt="" className="h-28 w-auto" style={{ filter: `hue-rotate(${foeHue}deg)` }} /> : Rogue ? <Suspense fallback={null}><Rogue size={112} animated /></Suspense> : <span className="h-20 w-20 rounded-full bg-fuchsia-600/80 blur-[1px]" />}
            </div>
            {floats.foe < 0 && <span key={`foe${shake}`} className="damage-float text-amber-300">{floats.foe}</span>}
          </div>
          <p className="text-xs font-mono text-fuchsia-100">{title(f.rogue)} T{f.tier} {f.foe}/{f.maxFoe}</p>
          <Bar value={f.foe} max={f.maxFoe} tone="bg-fuchsia-500" />
        </div>
      </div>
      <p className={retro ? "min-h-[3.5rem] rounded border-4 border-double border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900" : "min-h-[2.5rem] font-mono text-sm text-cyan-50"} aria-live="polite">{f.line}</p>
      {f.over ? (
        <button className="w-full rounded border border-cyan-400 py-2 text-sm text-cyan-100" onClick={() => onEnd(f)}>
          {f.over === "won" ? winLabel : "Step back and try again"}
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2"><SkillCards used={used} onPlay={card} /></div>
          {chips > 0 && onSync && (
            <button onClick={trySync} className="rounded border border-amber-500 py-3 text-sm text-amber-100">SYNC ({chips})</button>
          )}
          {tea > 0 && (
            <button onClick={() => move("item")} className="rounded border border-emerald-600 py-3 text-sm text-emerald-100">Warm tea ({tea})</button>
          )}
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
