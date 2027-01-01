import { useEffect, useRef, useState } from "react";
import { sfx } from "./chiptune";

const PADS = ["bg-cyan-500", "bg-amber-400", "bg-fuchsia-500", "bg-emerald-500"];
const ROUNDS = [3, 4, 5];

/** The bot blinks a pattern; tap it back. A miss just replays it. */
export default function BotGame({ sound, onDone }: { sound: boolean; onDone: () => void }) {
  const [round, setRound] = useState(0);
  const [pattern, setPattern] = useState<number[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const [showing, setShowing] = useState(true);
  const [hits, setHits] = useState(0);
  const [note, setNote] = useState("Watch the lights.");
  const [replay, setReplay] = useState(0);
  const flash = useRef<number>();

  useEffect(() => {
    setPattern(Array.from({ length: ROUNDS[round] }, () => Math.floor(Math.random() * 4)));
  }, [round]);

  useEffect(() => {
    if (!pattern.length) return;
    setShowing(true);
    setHits(0);
    const timers = pattern.flatMap((p, i) => [
      window.setTimeout(() => setLit(p), 700 + i * 600),
      window.setTimeout(() => setLit(null), 1100 + i * 600),
    ]);
    timers.push(window.setTimeout(() => { setShowing(false); setNote("Your turn."); }, 700 + pattern.length * 600));
    return () => timers.forEach(window.clearTimeout);
  }, [pattern, replay]);

  const tap = (i: number) => {
    setLit(i);
    window.clearTimeout(flash.current);
    flash.current = window.setTimeout(() => setLit(null), 200);
    if (i !== pattern[hits]) {
      setShowing(true);
      setNote("Not quite. Watch again.");
      setReplay((n) => n + 1);
      return;
    }
    if (sound) sfx("gain");
    if (hits + 1 < pattern.length) return setHits(hits + 1);
    if (round + 1 < ROUNDS.length) { setShowing(true); setNote("Good. One longer."); setRound(round + 1); }
    else onDone();
  };

  return (
    <div className="rounded-lg border-2 border-cyan-400/80 bg-slate-950 p-3 space-y-2" role="dialog" aria-label="Calibrate bot">
      <p className="font-mono text-xs text-cyan-100" aria-live="polite">CALIBRATE {round + 1}/{ROUNDS.length} · {note}</p>
      <div className="grid grid-cols-2 gap-2">
        {PADS.map((tone, i) => (
          <button
            key={tone}
            aria-label={`Light ${i + 1}`}
            data-lit={lit === i}
            disabled={showing}
            onClick={() => tap(i)}
            className={`h-20 rounded-lg ${tone} transition-opacity ${lit === i ? "opacity-100 ring-2 ring-white" : "opacity-30"}`}
          />
        ))}
      </div>
    </div>
  );
}
