import { ReactNode, useEffect, useRef, useState } from "react";
import { cardPower } from "@/lib/deck";
import { Action, ABILITIES, Battle, Fighter, Side, MOVES, movesOf, SPECIES, stats, syncChance, turn } from "@/lib/monsters";
import { sfx } from "./chiptune";
import SkillCards from "./SkillCards";

interface Props {
  start: Battle;
  /** Era 1 looks like an old handheld, Era 2 like a newer one. */
  retro?: boolean;
  art: (m: Fighter, side: Side) => ReactNode;
  chips?: number;
  tea?: number;
  sound: boolean;
  onSpend?: (what: "sync" | "tea") => void;
  onEnd: (b: Battle) => void;
}

function Card({ m, side, art, retro, abilities, hit, motion }: { m: Fighter; side: Side; art: Props["art"]; retro?: boolean; abilities: boolean; hit: number; motion?: string }) {
  const max = stats(m).hp;
  const part = m.hp / max;
  return (
    <div className="flex-1 space-y-1 text-center">
      <div key={hit} className={`mx-auto flex h-24 items-end justify-center ${m.hp <= 0 ? "fight-gone" : motion ?? (hit ? "fight-hit" : "fight-idle")}`}>{art(m, side)}</div>
      <div className={retro ? "rounded border-2 border-slate-800 bg-slate-50 px-1 py-0.5 text-slate-900" : "rounded-lg border border-cyan-800 bg-slate-950/90 px-1 py-0.5 text-cyan-50"}>
        <p className="truncate font-mono text-[11px] font-bold">{m.name} Lv{m.level}{m.status ? ` ${m.status === "lag" ? "LAG" : "CRPT"}` : ""}</p>
        <div className="h-1.5 overflow-hidden rounded bg-slate-300/40">
          <div className={`h-full transition-all duration-500 ${part > 0.5 ? "bg-emerald-500" : part > 0.2 ? "bg-amber-400" : "bg-rose-500"}`} style={{ width: `${part * 100}%` }} />
        </div>
        <p className="font-mono text-[10px]">{m.hp}/{max} · {SPECIES[m.species].kind}</p>
        {abilities && <p className="font-mono text-[10px] opacity-70" title={ABILITIES[SPECIES[m.species].ability]}>{SPECIES[m.species].ability}</p>}
      </div>
    </div>
  );
}

/** Text that types itself out, as on the old handhelds. */
function Typed({ text, delay }: { text: string; delay: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let timer = 0;
    const start = window.setTimeout(() => { timer = window.setInterval(() => setN((v) => { if (v >= text.length) window.clearInterval(timer); return v + 2; }), 30); }, delay);
    return () => { window.clearTimeout(start); window.clearInterval(timer); };
  }, [text, delay]);
  return <><span>{text.slice(0, n)}</span><span className="opacity-0">{text.slice(n)}</span></>;
}

export default function MonBattle({ start, retro, art, chips = 0, tea = 0, sound, onSpend, onEnd }: Props) {
  const [b, setB] = useState(start);
  const [orders, setOrders] = useState<Action[]>([]);
  const [menu, setMenu] = useState<"moves" | "team">("moves");
  const [turns, setTurns] = useState(0);
  const [used, setUsed] = useState<string[]>([]);
  const [aim, setAim] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, []);

  const out = b.out.mine.filter((i) => b.mine[i].hp > 0);
  // Orders are given one program at a time; slots that are down stay empty.
  const slot = b.out.mine.findIndex((i, s) => b.mine[i].hp > 0 && !orders[s]);
  const actor = b.mine[b.out.mine[slot]] as Fighter | undefined;
  const foes = b.out.theirs.filter((i) => b.theirs[i].hp > 0);
  const target = foes.includes(aim) ? aim : foes[0];
  const bench = b.mine.map((m, i) => ({ m, i })).filter(({ m, i }) => m.hp > 0 && !b.out.mine.includes(i) && !orders.some((o) => o?.kind === "switch" && o.to === i));

  // Handheld style: whoever lost health blinks, whoever struck jumps forward.
  const [was, setWas] = useState<{ mine: number[]; theirs: number[] } | null>(null);
  const motionFor = (side: Side, i: number) => {
    if (!retro) return undefined;
    if (!was) return side === "mine" ? "gb-from-right" : "gb-from-left";
    const other = side === "mine" ? "theirs" : "mine";
    if (b[side][i].hp < was[side][i]) return "gb-blink";
    if (b[other].some((m, j) => m.hp < was[other][j])) return side === "mine" ? "gb-lunge-up" : "gb-lunge-down";
    return "";
  };

  const give = (a: Action) => {
    const next = [...orders];
    next[slot] = a;
    setMenu("moves");
    const waiting = b.out.mine.some((i, s) => b.mine[i].hp > 0 && !next[s]);
    if (waiting && a.kind !== "run") return setOrders(next);
    for (const o of next) if (o?.kind === "sync" || o?.kind === "tea") onSpend?.(o.kind);
    const after = turn(b, a.kind === "run" ? [a] : next);
    setWas({ mine: b.mine.map((m) => m.hp), theirs: b.theirs.map((m) => m.hp) });
    setOrders([]);
    setTurns((n) => n + 1);
    setB(after);
    if (sound) sfx(after.over ? (after.over === "lost" ? "lose" : "win") : "hit");
  };

  const pick = "rounded border py-2 text-sm disabled:opacity-40";
  return (
    <div ref={top} className={retro ? "retro-fight scroll-mt-14 space-y-2 rounded-lg border-4 border-slate-600 p-2" : "scroll-mt-14 space-y-2 rounded-xl border-2 border-cyan-500/60 bg-gradient-to-b from-sky-900 via-indigo-950 to-slate-950 p-2"} role="dialog" aria-label="Fight">
      <div className="ml-auto flex w-4/5 gap-2">
        {b.out.theirs.map((i) => (
          <button key={i} type="button" className={`flex flex-1 rounded ${b.doubles && i === target ? "ring-2 ring-amber-300" : ""}`} onClick={() => setAim(i)} aria-label={`Aim at ${b.theirs[i].name}`}>
            <Card m={b.theirs[i]} side="theirs" art={art} retro={retro} abilities={b.abilities} hit={turns} motion={motionFor("theirs", i)} />
          </button>
        ))}
      </div>
      <div className="flex w-4/5 gap-2">
        {b.out.mine.map((i) => <Card key={i} m={b.mine[i]} side="mine" art={art} retro={retro} abilities={b.abilities} hit={turns} motion={motionFor("mine", i)} />)}
      </div>
      <div className={`min-h-[4rem] max-h-28 overflow-y-auto rounded px-3 py-2 font-mono text-xs ${retro ? "border-4 border-double border-slate-300 bg-slate-50 text-slate-900" : "bg-slate-950/80 text-cyan-50"}`} aria-live="polite">
        {b.log.map((line, i) => <p key={`${turns}-${i}`}>{retro ? <Typed text={line} delay={i * 350} /> : line}</p>)}
      </div>
      {b.over ? (
        <button className="w-full rounded border border-cyan-400 py-3 text-sm text-cyan-100" onClick={() => onEnd(b)}>Continue</button>
      ) : actor && menu === "moves" ? (
        <>
          {out.length > 1 && <p className="font-mono text-[11px] text-cyan-200">What will {actor.name} do? Tap a rival to aim.</p>}
          <div className="grid grid-cols-2 gap-2">
            {movesOf(actor).map((name) => (
              <button key={name} className={`${pick} border-cyan-600 text-cyan-100`} onClick={() => give({ kind: "move", move: name, target })}>
                {name} <span className="text-[10px] opacity-60">{MOVES[name].kind}</span>
              </button>
            ))}
          </div>
          {retro && <SkillCards used={used} onPlay={(c) => { setUsed((u) => [...u, c.name]); give({ kind: "card", name: c.name, effect: c.kind, power: cardPower(c) }); }} />}
          <div className="grid grid-cols-4 gap-2 text-xs">
            <button className={`${pick} border-slate-500 text-slate-100`} disabled={!bench.length} onClick={() => setMenu("team")}>Team</button>
            <button className={`${pick} border-amber-500 text-amber-100`} disabled={!b.wild || chips <= 0} onClick={() => give({ kind: "sync" })} title={b.wild ? `${Math.round(syncChance(b.theirs[target]) * 100)}% chance` : "Only wild programs can be synced"}>
              Sync {b.wild ? chips : ""}
            </button>
            <button className={`${pick} border-emerald-600 text-emerald-100`} disabled={tea <= 0} onClick={() => give({ kind: "tea" })}>Tea {tea}</button>
            <button className={`${pick} border-slate-500 text-slate-100`} disabled={!b.wild} onClick={() => give({ kind: "run" })}>Run</button>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {bench.map(({ m, i }) => (
            <button key={i} className={`${pick} border-cyan-600 text-cyan-100`} onClick={() => give({ kind: "switch", to: i })}>{m.name} Lv{m.level} · {m.hp}hp</button>
          ))}
          <button className={`${pick} border-slate-500 text-slate-100`} onClick={() => setMenu("moves")}>Back</button>
        </div>
      )}
    </div>
  );
}
