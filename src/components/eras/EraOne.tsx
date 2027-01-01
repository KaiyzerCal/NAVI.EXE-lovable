import { useEffect, useRef, useState } from "react";
import { EraOneSave, NEW_SAVE, Step, lineFor, loadSave } from "@/lib/eraOne";
import PixelRoom from "./PixelRoom";
import PaintedScene from "./PaintedScene";
import { useGameArt } from "./art";

// Preview only: saved on this device, never touches XP, quests or the account.
const KEY = "navi-era-one-preview";

let audio: AudioContext | null = null;
function beep(freq: number, seconds: number, volume: number) {
  try {
    audio = audio ?? new AudioContext();
    void audio.resume();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "square";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + seconds);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + seconds);
  } catch {
    /* sound is a bonus */
  }
}

export default function EraOne() {
  const [save, setSave] = useState<EraOneSave>(() => loadSave(localStorage.getItem(KEY)));
  const [text, setText] = useState("");
  const [shown, setShown] = useState("");
  const [sound, setSound] = useState(true);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const line = lineFor(save);
  const { urls } = useGameArt(["room.webp", "hero1.webp", "navi1.webp"]);

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(save)); }, [save]);

  // Type the line out one letter at a time, with a blip.
  useEffect(() => {
    let i = 0;
    setShown("");
    const timer = setInterval(() => {
      i += 1;
      setShown(line.slice(0, i));
      if (soundRef.current && i % 3 === 0 && line[i - 1] !== " ") beep(520, 0.04, 0.02);
      if (i >= line.length) clearInterval(timer);
    }, 38);
    return () => clearInterval(timer);
  }, [line]);

  const go = (step: Step, patch: Partial<EraOneSave> = {}) => {
    setText("");
    setSave((s) => ({ ...s, ...patch, step }));
  };
  const done = shown.length >= line.length;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    if (save.step === "signal") go("name");
    else if (save.step === "name") go("ask", { name: value.slice(0, 20) });
    else if (save.step === "ask") go("wait", { promise: value.slice(0, 120) });
  };

  const kept = save.step === "stand" || save.step === "room";
  const todo: [string, boolean][] = [
    ["Answer the voice", save.step !== "signal"],
    ["Give your name", !["signal", "name"].includes(save.step)],
    ["Keep one promise", kept],
  ];

  const dialog = (
    <div className="rounded-lg border-2 border-cyan-400/80 bg-slate-950/90 p-3 font-mono shadow-[0_0_14px_rgba(34,211,238,0.35)] space-y-2">
      <p className="min-h-[2.5rem] text-sm leading-relaxed text-cyan-50" aria-live="polite">
        {shown}
        <span className="animate-pulse">▼</span>
      </p>
      {done && ["signal", "name", "ask"].includes(save.step) && (
        <form onSubmit={submit} className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label={save.step === "signal" ? "Your answer" : save.step === "name" ? "Your name" : "One small thing"}
            placeholder={save.step === "signal" ? "Type anything" : save.step === "name" ? "Your name" : "One small thing"}
            className="flex-1 min-w-0 rounded border border-cyan-900 bg-black px-3 py-2 text-sm text-cyan-100 outline-none focus:border-cyan-400"
          />
          <button type="submit" className="rounded border border-cyan-700 px-3 text-sm text-cyan-100">Send</button>
        </form>
      )}
      {done && save.step === "wait" && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Your promise: {save.promise}. Your phone can go down now. Come back when it is done.</p>
          <div className="flex gap-2">
            <button
              className="flex-1 rounded border border-amber-400 py-2 text-sm text-amber-200"
              onClick={() => { if (soundRef.current) beep(440, 1.2, 0.05); go("stand"); }}
            >
              Kept
            </button>
            <button className="flex-1 rounded border border-border py-2 text-sm text-muted-foreground" onClick={() => go("ask", { smaller: save.smaller + 1 })}>
              Not yet
            </button>
          </div>
        </div>
      )}
      {done && save.step === "stand" && (
        <button className="w-full rounded border border-cyan-700 py-2 text-sm text-cyan-100" onClick={() => go("room")}>Next</button>
      )}
      {save.step === "room" && <p className="text-xs text-muted-foreground">Tap the floor to walk. End of the opening.</p>}
    </div>
  );

  return (
    <div className="space-y-3">
      {urls ? (
        <>
          <PaintedScene
            className={`aspect-[4/5] sm:aspect-video transition-[filter] duration-1000 ${kept ? "brightness-125" : ""}`}
            background={urls["room.webp"]}
            alt="A dim bedroom with a glowing computer"
            hero={{ src: urls["hero1.webp"], x: 45.5, y: 62.5, height: 20.3 }}
            navi={{ src: urls["navi1.webp"], x: 54, y: 62, height: 17.3 }}
            area={{ minX: 30, maxX: 70, minY: 52, maxY: 72 }}
          >
            <div className="pointer-events-none absolute left-2 top-2 rounded border-2 border-cyan-500/80 bg-slate-950/85 font-mono text-[11px] text-cyan-50">
              <p className="bg-cyan-700/80 px-2 py-0.5 font-bold">TO-DO</p>
              <ul className="px-2 py-1">
                {todo.map(([label, ticked]) => (
                  <li key={label}>{ticked ? "[x]" : "[ ]"} {label}</li>
                ))}
              </ul>
            </div>
          </PaintedScene>
          {dialog}
        </>
      ) : (
        <>
          {kept && <PixelRoom tapping={save.step === "room"} />}
          {dialog}
        </>
      )}
      <div className="flex justify-between text-xs text-muted-foreground">
        <button onClick={() => { localStorage.removeItem(KEY); go("signal", NEW_SAVE); }}>Start over</button>
        <button onClick={() => setSound((s) => !s)} aria-pressed={sound}>Sound {sound ? "on" : "off"}</button>
      </div>
    </div>
  );
}
