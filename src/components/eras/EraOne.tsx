import { useEffect, useRef, useState } from "react";
import { advance, CHAPTERS, dayKey, EraOneSave, heldName, keepDaily, lineFor, loadSave, NEW_SAVE, Step } from "@/lib/eraOne";
import { Fight, newSave, startFight } from "@/lib/eraTwo";
import PixelRoom from "./PixelRoom";
import PaintedScene from "./PaintedScene";
import FightView from "./FightView";
import BotGame from "./BotGame";
import { useGameArt } from "./art";
import { useEraSave } from "./useEraSave";
import { playMusic, sfx, stopMusic } from "./chiptune";

const OLD_KEY = "navi-era-one-preview";

const pick = (device: EraOneSave | null, account: EraOneSave | null): EraOneSave => {
  const best = [device, account].filter((x): x is EraOneSave => !!x).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return best ? { ...NEW_SAVE, ...best } : loadSave(localStorage.getItem(OLD_KEY));
};

const PLACES = [
  { id: "Computer", x: 27, y: 22 },
  { id: "Shelf", x: 63, y: 20 },
  { id: "Bed", x: 82, y: 38 },
  { id: "Lantern", x: 17, y: 66 },
  { id: "Clock", x: 83, y: 68 },
  { id: "Door", x: 92, y: 84 },
] as const;

const LOOK: Record<string, string> = {
  Computer: "That screen is where I first heard you.",
  Shelf: "So many books. Which one did you never finish?",
  Bed: "Rest counts. I will not count it against you.",
  Lantern: "It stays lit while someone keeps their word.",
  Clock: "Five minutes is enough to start most things.",
  Door: "Not yet. I do not know what is out there without more of your name.",
};

export default function EraOne({ onIsland }: { onIsland?: () => void }) {
  const { save, update, offline } = useEraSave<EraOneSave>(1, "navi-era-one", pick);
  const { urls } = useGameArt(["room.webp", "hero1.webp", "navi1.webp"]);
  const [text, setText] = useState("");
  const [shown, setShown] = useState("");
  const [sound, setSound] = useState(false);
  const [fight, setFight] = useState<Fight | null>(null);
  const [bot, setBot] = useState(false);
  const [remark, setRemark] = useState("");
  const [whole, setWhole] = useState(false);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const inRoom = save?.step === "room";
  const held = save ? heldName(save.name, save.letters) : "";
  const story = !save ? "" : !inRoom ? lineFor(save) : remark || {
    tap: `${held}... something is tapping on the door.`,
    bot: `One letter back. I am still clumsy, ${held}. Calibrate me at the computer.`,
    promise: `Better. There is a lantern by the shelf. Say one more thing you will do, ${held}.`,
    door: `${held}. That is all of you. Whatever knocks now, we answer it together.`,
    done: `The door is open, ${held}. The island is yours, and this room is still here.`,
  }[save.chapter];

  // Type the line out one letter at a time.
  useEffect(() => {
    let i = 0;
    setShown("");
    const timer = window.setInterval(() => {
      i += 2;
      setShown(story.slice(0, i));
      if (i >= story.length) window.clearInterval(timer);
    }, 45);
    return () => window.clearInterval(timer);
  }, [story]);

  useEffect(() => {
    if (sound) playMusic(fight ? "battle" : "room");
    return stopMusic;
  }, [sound, !!fight]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!save) return <p className="text-sm text-muted-foreground">Booting…</p>;

  const play = (kind: Parameters<typeof sfx>[0]) => { if (soundRef.current) sfx(kind); };
  const go = (step: Step, patch: Partial<EraOneSave> = {}) => {
    setText("");
    update((s) => ({ ...s, ...patch, step }));
  };
  const progress = (change: (s: EraOneSave) => EraOneSave) => {
    setRemark("");
    setText("");
    update(change);
    play("win");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    if (save.step === "signal") go("name");
    else if (save.step === "name") go("ask", { name: value.slice(0, 20) });
    else if (save.step === "ask") go("wait", { promise: value.slice(0, 120) });
    else { setRemark(""); setText(""); update((s) => ({ ...s, promise: value.slice(0, 120) })); }
  };

  const door = (second: boolean) => {
    const strength = newSave(0);
    if (second) strength.levels = { mine: 1, forge: 2, dome: 2, gate: 2 };
    const f = startFight(strength, second ? 3 : 1, second ? 2 : 1, Math.random());
    setFight({ ...f, line: second ? "Something bigger pushes the door in." : "A small glitch slips under the door." });
  };

  const visit = (place: string) => {
    if (place === "Door" && save.chapter === "tap") return door(false);
    if (place === "Door" && save.chapter === "door") return door(true);
    if (place === "Door" && save.chapter === "done") return onIsland?.();
    if (place === "Computer" && save.chapter === "bot") return setBot(true);
    setRemark(LOOK[place]);
  };

  const today = dayKey(new Date());
  const lanternDue = inRoom && (save.chapter === "promise" || (save.chapter === "done" && save.lastKept !== today));
  const typing = shown.length >= story.length;
  const opening = !inRoom;
  const todo: [string, boolean][] = opening
    ? [
        ["Answer the voice", save.step !== "signal"],
        ["Give your name", !["signal", "name"].includes(save.step)],
        ["Keep one promise", save.step === "stand"],
      ]
    : (["tap", "bot", "promise", "door"] as const)
        .map((c, i, all): [string, boolean] => [CHAPTERS[c].todo, save.chapter === "done" || i < all.indexOf(save.chapter as typeof c)]);

  const askBox = (label: string) => (
    <form onSubmit={submit} className="flex gap-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={label}
        placeholder={label}
        className="flex-1 min-w-0 rounded border border-cyan-900 bg-black px-3 py-2 text-sm text-cyan-100 outline-none focus:border-cyan-400"
      />
      <button type="submit" className="rounded border border-cyan-700 px-3 text-sm text-cyan-100">Send</button>
    </form>
  );

  const keptButtons = (onKept: () => void, onNot: () => void) => (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Your promise: {save.promise}. Your phone can go down now. Come back when it is done.</p>
      <div className="flex gap-2">
        <button className="flex-1 rounded border border-amber-400 py-2 text-sm text-amber-200" onClick={onKept}>Kept</button>
        <button className="flex-1 rounded border border-border py-2 text-sm text-muted-foreground" onClick={onNot}>Not yet</button>
      </div>
    </div>
  );

  const dialog = (
    <div className="rounded-lg border-2 border-cyan-400/80 bg-slate-950/90 p-3 font-mono shadow-[0_0_14px_rgba(34,211,238,0.35)] space-y-2">
      <p className="min-h-[2.5rem] text-sm leading-relaxed text-cyan-50" aria-live="polite">
        {shown}
        <span className="animate-pulse">▼</span>
      </p>
      {typing && ["signal", "name", "ask"].includes(save.step) &&
        askBox(save.step === "signal" ? "Type anything" : save.step === "name" ? "Your name" : "One small thing")}
      {typing && save.step === "wait" &&
        keptButtons(() => { play("win"); go("stand", { promise: "" }); }, () => go("ask", { smaller: save.smaller + 1 }))}
      {typing && save.step === "stand" && (
        <button className="w-full rounded border border-cyan-700 py-2 text-sm text-cyan-100" onClick={() => go("room")}>Next</button>
      )}
      {lanternDue && !save.promise && askBox(save.chapter === "done" ? "Today's small promise" : "One more small thing")}
      {lanternDue && save.promise &&
        keptButtons(
          () => progress((s) => (s.chapter === "done" ? keepDaily(s, new Date()) : advance({ ...s, promise: "" }))),
          () => update((s) => ({ ...s, promise: "" })),
        )}
      {inRoom && save.chapter === "done" && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Lantern streak: {save.streak} day{save.streak === 1 ? "" : "s"}.{save.lastKept === today ? " Lit for today. Come back tomorrow." : ""}
          </p>
          <button className="w-full rounded border border-amber-400 py-2 text-sm text-amber-100" onClick={() => onIsland?.()}>Step onto the island</button>
        </div>
      )}
    </div>
  );

  const hotspots = inRoom
    ? PLACES.map((p) => ({
        label: p.id,
        x: p.x,
        y: p.y,
        ready: p.id === CHAPTERS[save.chapter].where && (save.chapter !== "done" || save.lastKept !== today),
        onPick: () => visit(p.id),
      }))
    : [];

  return (
    <div className="space-y-3">
      <div className="rounded border-2 border-cyan-500/80 bg-slate-950/85 font-mono text-xs text-cyan-50">
        <p className="bg-cyan-700/80 px-2 py-0.5 font-bold">TO-DO</p>
        <ul className="grid grid-cols-2 gap-x-2 px-2 py-1">
          {todo.map(([label, ticked]) => <li key={label}>{ticked ? "[x]" : "[ ]"} {label}</li>)}
        </ul>
      </div>
      {fight ? (
        <FightView
          start={fight}
          partners={[]}
          naviArt={urls?.["navi1.webp"]}
          sound={sound}
          winLabel="Take back a piece of yourself"
          onEnd={(f) => { setFight(null); if (f.over === "won") progress(advance); }}
        />
      ) : bot ? (
        <BotGame sound={sound} onDone={() => { setBot(false); progress(advance); }} />
      ) : urls ? (
        <>
        <PaintedScene
          className={`${whole ? "aspect-video" : "aspect-[4/5] sm:aspect-video"} transition-[filter] duration-1000 ${save.step === "stand" || save.letters > 1 ? "brightness-125" : ""}`}
          background={urls["room.webp"]}
          alt="A dim bedroom with a glowing computer"
          hero={{ src: urls["hero1.webp"], x: 45.5, y: 62.5, height: 20.3 }}
          navi={{ src: urls["navi1.webp"], x: 54, y: 62, height: 17.3 }}
          area={{ minX: 20, maxX: 82, minY: 44, maxY: 84 }}
          hotspots={hotspots}
        />
        <div className="flex justify-between gap-2 text-xs text-primary">
          <button className="sm:hidden" onClick={() => setWhole((w) => !w)}>{whole ? "Zoom in" : "See the whole room"}</button>
          {hotspots.filter((h) => h.ready).map((h) => (
            <button key={h.label} className="ml-auto rounded border border-amber-400 px-3 py-1 text-amber-100" onClick={h.onPick}>
              Go to the {h.label.toLowerCase()}
            </button>
          ))}
        </div>
        </>
      ) : (
        <>
          {(save.step === "stand" || inRoom) && <PixelRoom tapping={inRoom && save.chapter === "tap"} />}
          <div className="grid grid-cols-3 gap-2">
            {hotspots.map((h) => <button key={h.label} className="rounded border border-border py-2 text-sm" onClick={h.onPick}>{h.label}</button>)}
          </div>
        </>
      )}
      {!fight && !bot && dialog}
      <div className="flex justify-between text-xs text-muted-foreground">
        <button
          onClick={() => {
            if (!window.confirm("Restart Era 1 from the beginning?")) return;
            localStorage.removeItem(OLD_KEY);
            setFight(null); setBot(false); setRemark(""); setText("");
            update(() => ({ ...NEW_SAVE }));
          }}
        >
          Start over
        </button>
        <span>{offline ? "Saved on this device only." : "Progress saved."}</span>
        <button onClick={() => setSound((s) => !s)} aria-pressed={sound}>Music {sound ? "on" : "off"}</button>
      </div>
    </div>
  );
}
