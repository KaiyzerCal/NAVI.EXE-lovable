import { useEffect, useRef, useState } from "react";
import { advance, CHAPTERS, dayKey, EraOneSave, heldName, keepDaily, lineFor, loadSave, NEW_SAVE, Step } from "@/lib/eraOne";
import { Fight, newSave, startFight } from "@/lib/eraTwo";
import PixelRoom from "./PixelRoom";
import PaintedScene from "./PaintedScene";
import FightView from "./FightView";
import BotGame from "./BotGame";
import Overworld from "./Overworld";
import { explorer } from "@/lib/eraOneMap";
import { questXp, train } from "@/lib/oneNavi";
import { useNavi } from "./useNavi";
import NaviFigure from "./NaviFigure";
import Trophies from "./Trophies";
import { RoomScenery } from "./Scenery";
import QuestLog from "./QuestLog";
import DataDive from "./DataDive";
import Dungeon from "./Dungeon";
import { reward } from "@/lib/dungeon";
import { capture } from "@/lib/oneNavi";
import { BondCard } from "./CommandDeck";
import { Deed, grow, nature, NATURES } from "@/lib/deck";
import { useAppData } from "@/contexts/AppDataContext";
import { brew, canReset, NEW_WORLD, eraOneArt, eraOneRogue, ERA_ONE_ROGUES, countQuests, drink, newDay, restore, ROOM_GIFTS, roomTrophies, TEA_COST, tune, restoreCost, RESET_NEEDS, settle, World } from "@/lib/eraOneWorld";
import { useGameArt } from "./art";
import { useEraSave } from "./useEraSave";
import { playMusic, sfx, stopMusic } from "./chiptune";

const OLD_KEY = "navi-era-one-preview";

const pick = (device: EraOneSave | null, account: EraOneSave | null): EraOneSave => {
  const best = [device, account].filter((x): x is EraOneSave => !!x).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  // Saves from before something was added to the room get its starting value.
  return best ? { ...NEW_SAVE, ...best, world: { ...NEW_WORLD, ...best.world } } : loadSave(localStorage.getItem(OLD_KEY));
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
  // Loaded apart, so the room still shows if a creature picture is missing.
  const { urls: foes } = useGameArt(ERA_ONE_ROGUES.map(eraOneArt));
  const [text, setText] = useState("");
  const [shown, setShown] = useState("");
  const [sound, setSound] = useState(false);
  const [fight, setFight] = useState<Fight | null>(null);
  const [bot, setBot] = useState(false);
  const [remark, setRemark] = useState("");
  const [whole, setWhole] = useState(false);
  const [boss, setBoss] = useState(false);
  const [inside, setInside] = useState(false);
  const [diving, setDiving] = useState(false);
  const [delve, setDelve] = useState(false);
  const { navi, updateNavi } = useNavi();
  const [wiping, setWiping] = useState(false);
  const { quests, questsLoading } = useAppData();
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const inRoom = save?.step === "room";
  const held = save ? heldName(save.name, save.letters) : "";
  const story = !save ? "" : !inRoom ? lineFor(save) : remark || {
    tap: `${held}... something is tapping on the door.`,
    bot: `One letter back. I am still clumsy, ${held}. Calibrate me at the computer.`,
    promise: `Better. There is a lantern by the shelf. Say one more thing you will do, ${held}.`,
    door: `${held}. That is all of you. Whatever knocks now, we answer it together.`,
    done: save.world.reset
      ? `The static took this room once, ${held}. We remember it. The island is where we are now.`
      : canReset(save.world)
        ? `${held}. Hear that? The static is gathering. Say when, and we go through it together.`
        : save.world.waiting
          ? `${save.world.waiting === 1 ? "Something is" : "Some things are"} at the door, ${held}. Finish what you meant to, and we push the static back.`
          : `Quiet for now, ${held}. Log what you will do next.`,
  }[save.chapter];

  const ready = !!save && save.step === "room";
  const finished = quests.filter((q) => q.completed).map((q) => q.id).join(",");
  // Feed the world from real life, and let a new day in.
  useEffect(() => {
    if (!ready || questsLoading) return;
    update((s) => {
      const world = countQuests(newDay(s.world, dayKey(new Date())), finished ? finished.split(",") : []);
      return world === s.world ? s : { ...s, world };
    });
  }, [ready, questsLoading, finished, update]);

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
    if (inside) return;
    if (sound) playMusic(fight ? "battle" : "room");
    return stopMusic;
  }, [sound, !!fight, inside]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!save) return <p className="text-sm text-muted-foreground">Booting…</p>;

  const play = (kind: Parameters<typeof sfx>[0]) => { if (soundRef.current) sfx(kind); };
  const bond = (deed: Deed) => updateNavi((n) => grow(n, deed, dayKey(new Date())));
  const finishedOne = () => { play("gain"); world((w) => ({ ...w, explore: { ...explorer(w.explore), chips: explorer(w.explore).chips + 1 } })); updateNavi((n) => train(n, questXp(n)).navi); bond("quests"); };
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

  const world = (change: (w: World) => World) => update((s) => ({ ...s, world: change(s.world) }));

  const roam = () => {
    const strength = newSave(0);
    const hard = save.world.static >= 70;
    if (hard) strength.levels = { mine: 1, forge: 2, dome: 2, gate: 2 };
    const f = startFight(strength, hard ? 3 : 1, hard ? 2 : 1, Math.random());
    setFight({ ...f, rogue: eraOneRogue(Math.random()), line: hard ? "The static is thick. Something big comes through." : "A rogue program noses in." });
  };

  const faceStatic = () => {
    const strength = newSave(0);
    strength.levels = { mine: 1, forge: 3, dome: 3, gate: 2 };
    setBoss(true);
    setFight({ ...startFight(strength, 5, 2, Math.random()), rogue: "HUSHWISP", line: "The static takes a shape. This is the last night of this universe." });
  };

  const afterReset = () => {
    setWiping(false);
    onIsland?.();
  };

  const door = (second: boolean) => {
    const strength = newSave(0);
    if (second) strength.levels = { mine: 1, forge: 2, dome: 2, gate: 2 };
    const f = startFight(strength, second ? 3 : 1, second ? 2 : 1, Math.random());
    setFight({ ...f, rogue: second ? "BITCRAB" : "BLOT", line: second ? "Something bigger pushes the door in." : "A small glitch slips under the door." });
  };

  const visit = (place: string) => {
    if (place === "Door" && save.chapter === "tap") return door(false);
    if (place === "Door" && save.chapter === "door") return door(true);
    if (place === "Door" && save.chapter === "done" && save.world.waiting > 0 && !save.world.reset) return roam();
    if (place === "Computer" && save.chapter === "bot") return setBot(true);
    // Once the bot is calibrated, the computer is the way out into the world.
    if (place === "Computer" && save.chapter !== "tap") return setInside(true);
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
        <p className="text-xs text-muted-foreground">
          Lantern streak: {save.streak} day{save.streak === 1 ? "" : "s"}.{save.lastKept === today ? " Lit for today." : ""}
        </p>
      )}
    </div>
  );

  const hotspots = inRoom
    ? PLACES.map((p) => ({
        label: p.id,
        x: p.x,
        y: p.y,
        ready: p.id === CHAPTERS[save.chapter].where && (save.chapter !== "done" || (!save.world.reset && save.world.waiting > 0)),
        onPick: () => visit(p.id),
      }))
    : [];

  return (
    <div className="era-play era-one space-y-3" style={{ "--aura": NATURES[nature(navi?.bond)].aura } as React.CSSProperties}>
      {!inside && !diving && !delve && (
      <div className="rounded border-2 border-cyan-500/80 bg-slate-950/85 font-mono text-xs text-cyan-50">
        <p className="bg-cyan-700/80 px-2 py-0.5 font-bold">TO-DO</p>
        <ul className="grid grid-cols-2 gap-x-2 px-2 py-1">
          {todo.map(([label, ticked]) => <li key={label}>{ticked ? "[x]" : "[ ]"} {label}</li>)}
        </ul>
      </div>)}
      {delve && navi ? (
        <Dungeon
          id="drive"
          retro
          sound={sound}
          navi={<NaviFigure skin={navi.skin} pixel px={40} />}
          onLeave={(won, treasures) => {
            const got = reward("drive", navi.cleared ?? [], won, treasures);
            setDelve(false);
            const sparks = won ? (got.first ? 10 : 3) : treasures;
            world((w) => ({ ...w, sparks: w.sparks + sparks }));
            if (won) {
              updateNavi((n) => ({ ...capture(train(n, questXp(n) * (got.first ? 3 : 1)).navi, "HEXCORE"), cleared: [...new Set([...(n.cleared ?? []), "drive"])] }));
              bond("wins");
              setRemark(`The Old Drive is clear. ✦${sparks}.`);
            }
          }}
        />
      ) : diving ? (
        <DataDive onExit={() => setDiving(false)} onClear={() => { finishedOne(); world((w) => ({ ...w, sparks: w.sparks + 1 })); }} />
      ) : inside && navi ? (
        <Overworld
          explore={explorer(save.world.explore)}
          sparks={save.world.sparks}
          tea={save.world.tea}
          sound={sound}
          navi={navi}
          naviArt={urls?.["navi1.webp"]}
          onNavi={updateNavi}
          onChange={(explore) => world((w) => ({ ...w, explore }))}
          onWin={(n) => { bond("wins"); world((w) => ({ ...w, sparks: w.sparks + n, wins: w.wins + 1, static: Math.max(0, w.static - n) })); play("win"); }}
          onTea={() => world(drink)}
          onFindTea={() => world((w) => ({ ...w, tea: Math.min(3, w.tea + 1) }))}
          onSpendSparks={(n) => world((w) => ({ ...w, sparks: Math.max(0, w.sparks - n) }))}
          onBrew={() => { world(brew); play("gain"); }}
          onExit={() => setInside(false)}
        />
      ) : fight ? (
        <FightView
          start={fight}
          partners={[]}
          naviArt={urls?.["navi1.webp"]}
          naviNode={navi ? <NaviFigure skin={navi.skin} pixel px={112} back /> : undefined}
          sound={sound}
          tea={save.world.tea}
          foeArt={foes?.[eraOneArt(fight.rogue)]}
          onTea={() => world(drink)}
          winLabel={save.chapter !== "done" ? "Take back a piece of yourself" : boss ? "Let it wash over us" : "Settle it"}
          onEnd={(f) => {
            setFight(null);
            setBoss(false);
            if (f.over !== "won") {
              if (save.chapter === "done" && !boss) world((w) => ({ ...w, static: Math.min(100, w.static + 5) }));
              return;
            }
            bond("wins");
            if (save.chapter !== "done") return progress(advance);
            if (boss) { world((w) => ({ ...w, reset: true, waiting: 0, static: 0 })); setWiping(true); window.setTimeout(afterReset, 3200); return; }
            world((w) => settle(w, f.rogue));
            play("win");
          }}
        />
      ) : bot ? (
        <BotGame
          sound={sound}
          onDone={() => {
            setBot(false);
            if (save.chapter === "bot") return progress(advance);
            world((w) => tune(w, dayKey(new Date())));
            setRemark("Tuned. One spark for the trouble.");
            play("win");
          }}
        />
      ) : urls ? (
        <>
        <PaintedScene
          layer={<RoomScenery restored={save.world.restored} noise={save.chapter === "done" ? save.world.static : 0} />}
          onNavi={() => {
            const lines = [`I am here, ${held}.`, "Tell me what you are doing next.", "That lantern is our favourite thing.", save.world.static > 60 ? "The static is loud today. One small quest would help." : "It is quiet. Good quiet."];
            setRemark(lines[Math.floor(Math.random() * lines.length)]);
            play("gain");
            bond("talks");
          }}
          className={`${whole ? "aspect-video" : "aspect-[4/5] sm:aspect-video"} transition-[filter] duration-1000 ${save.step === "stand" || save.world.restored > 2 ? "brightness-125" : ""}`}
          background={urls["room.webp"]}
          alt="A dim bedroom with a glowing computer"
          hero={{ src: urls["hero1.webp"], x: 45.5, y: 62.5, height: 20.3 }}
          navi={{ src: urls["navi1.webp"], x: 54, y: 62, height: 17.3, node: <NaviFigure skin={navi?.skin ?? "NAVI"} px={96} /> }}
          area={{ minX: 20, maxX: 82, minY: 44, maxY: 84 }}
          hotspots={hotspots}
        />
        {save.chapter !== "tap" && save.chapter !== "bot" && (
          <button className="w-full rounded border-2 border-cyan-400 py-3 font-mono text-sm text-cyan-100" onClick={() => setInside(true)}>
            ▶ Dive into the computer
          </button>
        )}
        {save.chapter !== "tap" && save.chapter !== "bot" && (
          <button className="w-full rounded border-2 border-fuchsia-400 py-3 font-mono text-sm text-fuchsia-100" onClick={() => setDiving(true)}>
            ◆ Data dive: repair your open quests
          </button>
        )}
        {save.chapter !== "tap" && save.chapter !== "bot" && (
          <button className="w-full rounded border-2 border-amber-400 py-3 font-mono text-sm text-amber-100" onClick={() => setDelve(true)}>
            🗝 The Old Drive (dungeon)
          </button>
        )}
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
      {!fight && !bot && !inside && !diving && !delve && dialog}
      {!fight && !bot && !diving && !delve && inRoom && (
        <>
          {!inside && save.chapter === "done" && !save.world.reset && (
            <div className="rounded-lg border border-fuchsia-500/50 bg-slate-950/90 p-3 font-mono space-y-2">
              <div className="flex justify-between text-xs text-fuchsia-100">
                <span>STATIC {save.world.static}%</span>
                <span>✦ {save.world.sparks} sparks · {save.world.wins} settled</span>
              </div>
              <div className="h-2 overflow-hidden rounded bg-slate-800">
                <div className="h-full bg-fuchsia-500 transition-all duration-700" style={{ width: `${save.world.static}%` }} />
              </div>
              <div className="flex gap-2">
                <button
                  className="flex-1 rounded border border-cyan-700 py-2 text-xs text-cyan-100 disabled:opacity-40"
                  disabled={!save.world.waiting}
                  onClick={roam}
                >
                  Rogue programs: {save.world.waiting}
                </button>
                <button
                  className="flex-1 rounded border border-amber-400 py-2 text-xs text-amber-100 disabled:opacity-40"
                  disabled={save.world.sparks < restoreCost(save.world.restored)}
                  onClick={() => { world(restore); play("build"); }}
                >
                  Restore room {save.world.restored} → {save.world.restored + 1} (✦{restoreCost(save.world.restored)})
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  className="flex-1 rounded border border-emerald-600 py-2 text-xs text-emerald-100 disabled:opacity-40"
                  disabled={save.world.sparks < TEA_COST || save.world.tea >= 3}
                  onClick={() => { world(brew); play("gain"); }}
                >
                  Brew warm tea (✦{TEA_COST}) · {save.world.tea}/3
                </button>
                <button
                  className="flex-1 rounded border border-cyan-700 py-2 text-xs text-cyan-100 disabled:opacity-40"
                  disabled={save.world.tuned === today}
                  onClick={() => setBot(true)}
                >
                  {save.world.tuned === today ? "Bot tuned today" : "Daily tune-up (+✦1)"}
                </button>
              </div>
              {save.world.restored < ROOM_GIFTS.length && <p className="text-[11px] text-emerald-300">Next in the room: {ROOM_GIFTS[save.world.restored]}.</p>}
              {canReset(save.world) ? (
                <button
                  className="w-full animate-pulse rounded border-2 border-fuchsia-400 py-2 text-sm text-fuchsia-100"
                  onClick={() => { if (window.confirm("Face the static? Win and this universe resets into Era 2. Your real quests, level and Navi stay.")) faceStatic(); }}
                >
                  Face the static
                </button>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  The reset unlocks at room {RESET_NEEDS.restored} and {RESET_NEEDS.wins} programs settled. Stay as long as you like.
                </p>
              )}
              {save.world.dex.length > 0 && <p className="text-[11px] capitalize text-muted-foreground">Settled: {save.world.dex.join(", ").toLowerCase()}</p>}
            </div>
          )}
          <QuestLog onFinish={finishedOne} />
          {navi && <BondCard navi={navi} />}
          {save.chapter === "done" && save.world.reset && (
            <button className="w-full rounded border border-cyan-500/60 py-2 text-xs text-cyan-100" onClick={() => world((w) => ({ ...w, reset: false, static: 30, waiting: 1 }))}>
              Return to living in this universe
            </button>
          )}
          {!inside && save.chapter === "done" && <Trophies list={roomTrophies(save.world, save.streak)} />}
        </>
      )}
      {wiping && (
        <div className="static-reset fixed inset-0 z-[70] flex items-center justify-center p-6 text-center" role="status">
          <p className="bg-black/80 px-4 py-3 font-mono text-cyan-100">The static resets the universe. Hold on to me.</p>
        </div>
      )}
      <div className="flex justify-between text-xs text-muted-foreground">
        <button
          onClick={() => {
            if (!window.confirm("Restart Era 1 from the beginning?")) return;
            localStorage.removeItem(OLD_KEY);
            setFight(null); setBoss(false); setBot(false); setRemark(""); setText("");
            update((old) => ({ ...NEW_SAVE, world: { ...NEW_SAVE.world, seen: old.world.seen } }));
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
