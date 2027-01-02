import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  chapterDone, chapterFor, arenaRank, arenaPay, arenaRival, arenaTeams, gateTeams, winArena, fightPay, finishChapter, harvest, assign, canCraft, craft, GEAR, GearId, gearCost, trophies, welcomeScout,
  edge, newest, newSave, nodeReady, syncQuests, winFight, Save, ensureTown, gatherTown, helpers, inTown, rushTown,
} from "@/lib/eraTwo";
import * as Town from "@/lib/town";
import TownView from "./TownView";
import { BuildingArt } from "./TownArt";
import QuestLog from "./QuestLog";
import Tactics from "./Tactics";
import Wilds from "./Wilds";
import { Chibi } from "./Toon";
import { startField, Field } from "@/lib/tactics";
import { ZONES } from "@/lib/wilds";
import NaviFigure from "./NaviFigure";
import CommandDeck, { BondCard } from "./CommandDeck";
import DataDive from "./DataDive";
import Dungeon from "./Dungeon";
import War from "./War";
import ArmyPanel from "./ArmyPanel";
import FolkPanel from "./FolkPanel";
import FusionLab from "./FusionLab";
import WorldMap from "./WorldMap";
import { LANDS, settle } from "@/lib/world";
import Friends, { Rival } from "./Friends";
import { SPECIES } from "@/lib/monsters";
import { NEW_NAVI, naviMon } from "@/lib/oneNavi";
import { befriend } from "@/lib/folk";
import { FUSE_COST } from "@/lib/fusion";
import { campPay, train as drill } from "@/lib/war";
import { DUNGEONS, reward } from "@/lib/dungeon";
import { Deed, grow, nature, NATURES } from "@/lib/deck";
import { dayKey } from "@/lib/eraOne";
import SkinPicker from "./SkinPicker";
import { useNavi } from "./useNavi";
import { capture, lesson, questXp, train, wear } from "@/lib/oneNavi";
import { skinSprite } from "@/components/SkinArt";
import { Link } from "react-router-dom";
import Trophies from "./Trophies";
import { useGameArt } from "./art";
import { useEraSave } from "./useEraSave";
import { playMusic, sfx, stopMusic } from "./chiptune";

const NODES = ["north", "east", "south"];

const pick = (a: Save | null, b: Save | null) => newest(a, b, Date.now());

export default function EraTwo() {
  const { user } = useAuth();
  const { urls } = useGameArt(["hero2.webp", "navi2.webp"]);
  const { save, update, offline } = useEraSave<Save>(2, "navi-era-two", pick);
  const [level, setLevel] = useState(1);
  const [arena, setArena] = useState<Field | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const [levelled, setLevelled] = useState(0);
  const [diving, setDiving] = useState(false);
  const [sailing, setSailing] = useState(false);
  const [delve, setDelve] = useState<string | null>(null);
  const [march, setMarch] = useState<number | null>(null);
  const [duel, setDuel] = useState<{ field: Field; rival: Rival } | null>(null);
  const [playing, setPlaying] = useState(true);
  const [sheet, setSheet] = useState<"build" | "adventure" | "quests" | "navi" | null>(null);
  const wasLevel = useRef(0);
  const [gate, setGate] = useState<{ field: Field; tier: number } | null>(null);
  const [wardrobe, setWardrobe] = useState(false);
  const { navi, updateNavi } = useNavi();
  const [placing, setPlacing] = useState<Town.Kind | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [moving, setMoving] = useState(false);
  const [raid, setRaid] = useState<"running" | Town.Raid | null>(null);
  const [line, setLine] = useState(0);
  const [note, setNote] = useState("");
  const [sound, setSound] = useState(false);
  const [now, setNow] = useState(Date.now);
  const ready = !!save;

  const readLife = useCallback(async () => {
    if (!user) return;
    const [{ data: p }, { count }] = await Promise.all([
      supabase.from("profiles").select("operator_level").eq("id", user.id).maybeSingle(),
      supabase.from("quests").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("completed", true),
    ]);
    setLevel(p?.operator_level ?? 1);
    // A real quest finishes whatever is being built.
    if (typeof count === "number") update((s) => { const next = syncQuests(s, count); return next.quests > s.quests ? rushTown(next, Date.now(), true) : next; });
  }, [user, update]);

  useEffect(() => {
    if (!ready) return;
    void readLife();
    const onFocus = () => void readLife();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [ready, readLife]);

  useEffect(() => {
    if (ready) update((s) => ensureTown(s, Date.now()));
  }, [ready, update]);

  useEffect(() => {
    const t = window.setInterval(() => { setNow(Date.now()); update((s) => rushTown(s, Date.now(), false)); }, 5000);
    return () => window.clearInterval(t);
  }, [update]);

  useEffect(() => {
    if (sound && !zone) playMusic(gate || arena ? "battle" : "island");
    return stopMusic;
  }, [sound, !!gate, !!arena, !!zone]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(""), 5000);
    return () => window.clearTimeout(t);
  }, [note]);

  // A burst of light when your Navi grows.
  useEffect(() => {
    if (!navi) return;
    if (wasLevel.current && navi.level > wasLevel.current) setLevelled(navi.level);
    wasLevel.current = navi.level;
  }, [navi?.level]); // eslint-disable-line react-hooks/exhaustive-deps

  const bond = (deed: Deed) => updateNavi((n) => grow(n, deed, dayKey(new Date())));
  const aura = { "--aura": NATURES[nature(navi?.bond)].aura } as React.CSSProperties;

  if (!save || !save.town || !navi) return <p className="text-sm text-muted-foreground">Waking the island…</p>;

  const chapter = chapterFor(save.chapter, level);
  const done = chapterDone(save, level);
  const [have, need] = chapter.count(save);
  const play = (kind: Parameters<typeof sfx>[0]) => { if (sound) sfx(kind); };
  const say = (text: string) => setNote(text);

  const town = save.town;
  const hall = Town.hallLevel(town);
  const chosen = town.built.find((x) => x.id === selected);

  const gather = () => {
    const t = Date.now();
    const node = NODES.find((n) => nodeReady(save, n, t));
    const got = Town.waiting(town, t, helpers(save));
    if (!node && !got) return say("Nothing to gather yet. Give the mines a little time.");
    update((s) => { const a = gatherTown(s, t); return node ? harvest(a, node, t) : a; });
    setNow(t);
    play("gain");
    say(`◆ ${got + (node ? 10 : 0)} crystals gathered.`);
  };

  const onTile = (x: number, y: number) => {
    if (moving && selected !== null) {
      const next = Town.move(town, selected, x, y);
      if (next === town) return say("It will not fit there.");
      update((s) => inTown(s, (w, t) => [w, Town.move(t, selected, x, y)]));
      setMoving(false);
      play("build");
      return;
    }
    if (!placing) return;
    const why = Town.whyNotBuild(town, save, placing, x, y);
    if (why) return say(why);
    update((s) => inTown(s, (w, t) => Town.build(w, t, placing, x, y), placing !== "road"));
    play("build");
    say(`${Town.DEFS[placing].name} built.`);
    // Keep laying walls and paths; put other things down one at a time.
    if (placing !== "road" && placing !== "wall") setPlacing(null);
  };

  const defend = () => {
    setRaid("running");
    play("hit");
    const roll = Math.random();
    window.setTimeout(() => {
      let result: Town.Raid | null = null;
      update((s) => inTown(s, (w, t) => {
        const [wallet, next, r] = Town.fightRaid(w, t, navi.level, s.partners.length, Date.now(), roll);
        result = r;
        return [wallet, next];
      }));
      window.setTimeout(() => { setRaid(result); play(result?.won ? "win" : "lose"); }, 0);
    }, 2400);
  };

  // What you can build now comes first, then what is still locked, then what you have all of.
  const rank = (k: Town.Kind) => (hall < Town.DEFS[k].hall ? 100 + Town.DEFS[k].hall : Town.owned(town, k) >= Town.DEFS[k].count(hall) ? 200 : Town.DEFS[k].hall);

  const CHATTER = [
    "I like it here. Especially with you in it.",
    town.built.length > 8 ? "Look how big it is getting. You did that." : "There is room to grow. Pick something to build.",
    "Finish something real and every builder finishes at once.",
    save.partners.length ? `${save.partners[0].toLowerCase()} says hello. In static.` : "The dome is quiet. Maybe the gate has a friend for us.",
  ];
  const RESIDENT = ["Nice day on the island.", "The mines are humming.", "I heard you finished something out there.", "Keep the walls up; the Static is restless.", "A park would be lovely."];
  const talk = (who: string | null) => { const list = who === "navi" ? CHATTER : RESIDENT; say(who && who !== "navi" ? `${who.toLowerCase()}: brrzt. (It seems happy.)` : list[Math.floor(Math.random() * list.length)]); play("gain"); };

  const story = save.told ? (done ? chapter.done : null) : chapter.intro[Math.min(line, chapter.intro.length - 1)];
  const art = urls?.["navi2.webp"];
  const program = (species: string, side: "mine" | "theirs") => <NaviFigure skin={species} art={art} px={58} back={side === "mine"} />;

  const stage = (screen: React.ReactNode, island = false) => (
    <div className="era-play era-two era-twilight fixed inset-0 z-[60] !m-0 overflow-y-auto" style={aura}>
      {/* Battles are fought on your island, which stays in view behind the board. */}
      {island && (
        <div className="pointer-events-none fixed inset-0 opacity-60" aria-hidden="true">
          <TownView town={town} partners={[]} placing={false} selected={null} raiding={false} onTile={() => {}} onBuilding={() => {}} onTalk={() => {}} navi={null} fill />
        </div>
      )}
      <div className="relative mx-auto max-w-md p-3">{screen}</div>
    </div>
  );

  if (zone) {
    return stage(
      <Wilds
        zoneId={zone}
        level={navi.level}
        edge={edge(save, level)}
        sound={sound}
        navi={<NaviFigure skin={navi.skin} art={art} px={56} />}
        onLeave={(r) => {
          const z = ZONES.find((q) => q.id === zone)!;
          setZone(null);
          const fresh = r.boss && !navi.skins.includes(z.boss.skin);
          updateNavi((n) => { const t = train(n, r.xp).navi; return r.boss ? capture(t, z.boss.skin) : t; });
          if (r.boss) bond("wins");
          update((s) => ({ ...s, crystals: s.crystals + r.crystals, wins: s.wins + (r.boss ? 1 : 0) }));
          say(`Back from ${z.name}: ◆${r.crystals}, ${r.xp} xp, ${r.kills} beaten.${fresh ? ` Your Navi can now wear ${z.boss.skin}.` : ""}`);
        }}
      />,
    );
  }

  if (gate) {
    return stage(
      <Tactics
        start={gate.field}
        sound={sound}
        art={(u) => program(u.species, u.side)}
        onEnd={(b) => {
          setGate(null);
          if (b.over !== "won") return say("Back to the island. Switch skins or finish a real quest, then try again.");
          const rogue = b.theirs[0].species;
          const fresh = !navi.skins.includes(rogue);
          updateNavi((n) => capture(train(n, lesson(b)).navi, rogue));
          bond("wins");
          update((s) => winFight(s, { over: "won", rogue, tier: gate.tier } as Parameters<typeof winFight>[1]));
          play("win");
          say(`◆${fightPay(gate.tier, save)} crystals.${fresh ? ` Your Navi can now wear ${rogue}.` : ""}`);
        }}
      />,
      true,
    );
  }

  if (arena) {
    const rival = arenaRival(save.arena);
    return stage(
      <Tactics
        start={arena}
        sound={sound}
        art={(u) => (
          <span className="flex items-end">
            <svg viewBox="-16 -50 40 52" className="h-9 w-7" aria-hidden="true"><Chibi shirt={u.side === "mine" ? "#2e86de" : "#c0392b"} hair={u.side === "mine" ? "#5a3420" : "#1f2937"} /></svg>
            {program(u.species, u.side)}
          </span>
        )}
        onEnd={(b) => {
          setArena(null);
          if (b.over !== "won") return say(`${rival.who} and ${rival.navi} take it. Train up and come back.`);
          updateNavi((n) => train(n, lesson(b)).navi);
          bond("wins");
          update(winArena);
          play("win");
          say(`You beat ${rival.who} and ${rival.navi}. ◆${arenaPay(save.arena).crystals} ✧${arenaPay(save.arena).essence}.`);
        }}
      />,
      true,
    );
  }

  if (sailing) {
    return stage(
      <WorldMap
        town={town}
        wallet={save}
        onExit={() => setSailing(false)}
        onSettle={(id) => {
          update((s) => inTown(s, (w, t) => settle(w, t, id), true));
          play("build");
          bond("wins");
        }}
      />,
    );
  }

  if (duel) {
    return stage(
      <Tactics
        start={duel.field}
        sound={sound}
        art={(u) => program(u.species, u.side)}
        onEnd={(b) => {
          setDuel(null);
          if (b.over !== "won") return say(`${duel.rival.name}'s Navi takes this one.`);
          updateNavi((n) => train(n, lesson(b)).navi);
          bond("wins");
          play("win");
          say(`You beat ${duel.rival.name}'s Navi.`);
        }}
      />,
      true,
    );
  }

  if (march !== null) {
    return stage(
      <War
        camp={march}
        army={town.army ?? { guard: 0, ranger: 0, breaker: 0 }}
        dojo={Town.levelOf(town, "dojo")}
        naviLevel={navi.level}
        sound={sound}
        navi={<NaviFigure skin={navi.skin} art={art} px={32} />}
        onLeave={(won, survivors) => {
          const pay = campPay(march);
          setMarch(null);
          update((s) => inTown(s, (w, t) => [won ? { ...w, crystals: w.crystals + pay.crystals, essence: w.essence + pay.essence } : w, { ...t, army: survivors, camps: won ? Math.max(t.camps ?? 0, march + 1) : t.camps }]));
          if (!won) return say("The army is back. Train more and try again.");
          updateNavi((n) => train(n, questXp(n) * 2).navi);
          bond("wins");
          say(`Camp destroyed: ◆${pay.crystals} ✧${pay.essence}.`);
        }}
      />,
    );
  }

  if (delve) {
    return stage(
      <Dungeon
        id={delve}
        sound={sound}
        navi={<NaviFigure skin={navi.skin} art={art} px={44} />}
        onLeave={(won, treasures) => {
          const d = DUNGEONS[delve];
          const got = reward(delve, navi.cleared ?? [], won, treasures);
          setDelve(null);
          update((s) => ({ ...s, crystals: s.crystals + got.crystals, essence: s.essence + got.essence, wins: s.wins + (won ? 1 : 0) }));
          if (won) {
            updateNavi((n) => ({ ...capture(train(n, questXp(n) * (got.first ? 3 : 1)).navi, d.boss.skin), cleared: [...new Set([...(n.cleared ?? []), d.id])] }));
            bond("wins");
            say(`${d.name} cleared: ◆${got.crystals} ✧${got.essence}.${got.first ? ` Your Navi can now wear ${d.boss.skin}.` : ""}`);
          } else if (got.crystals) say(`You carry out ◆${got.crystals}.`);
        }}
      />,
    );
  }

  if (diving) {
    return stage(
      <DataDive
        onExit={() => { setDiving(false); void readLife(); }}
        onClear={() => { play("win"); updateNavi((n) => train(n, questXp(n)).navi); bond("quests"); update((s) => ({ ...s, crystals: s.crystals + 20 })); }}
      />,
    );
  }

  if (!playing) {
    return (
      <div className="space-y-2">
        <button className="w-full rounded-xl border-b-4 border-amber-800 bg-amber-400 py-6 text-lg font-bold text-slate-950" onClick={() => setPlaying(true)}>
          ▶ Play Era 2
        </button>
        <p className="text-center text-xs text-muted-foreground">{offline ? "Saved on this device only." : "Progress saved."}</p>
      </div>
    );
  }

  const open = (name: NonNullable<typeof sheet>) => { setSheet((now) => (now === name ? null : name)); setSelected(null); setPlacing(null); setMoving(false); };
  const panel = chosen && !moving ? "building" : sheet;
  const tab = "flex flex-1 flex-col items-center rounded-xl border-b-4 py-1 text-[10px] font-bold";

  return (
    <div className="era-play era-two era-twilight fixed inset-0 z-[60] !m-0 overflow-hidden" style={aura}>
      <TownView
        town={town}
        partners={save.partners.filter((p) => save.jobs[p] !== "scout")}
        placing={!!placing || moving}
        selected={selected}
        raiding={raid === "running"}
        onTile={onTile}
        onBuilding={(x) => { if (!moving) { setSelected(x.id); setPlacing(null); setNote(""); setSheet(null); } }}
        onTalk={(who) => { talk(who); if (who === "navi") bond("talks"); }}
        navi={<button style={{ pointerEvents: "auto" }} aria-label="Talk to your Navi" onClick={() => { talk("navi"); bond("talks"); }}><NaviFigure skin={navi.skin} art={urls?.["navi2.webp"]} px={68} /></button>}
        fill
      />
      {/* Evening light and drifting sparks over the island. */}
      <div className="era-dusk pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="era-motes pointer-events-none absolute inset-0" aria-hidden="true" />
      {levelled > 0 && (
        <div key={levelled} className="toon-level pointer-events-none fixed inset-x-0 top-1/3 z-[70] text-center text-3xl font-black text-amber-300" style={{ textShadow: "0 0 8px #000, 0 3px 0 #7c2d12" }} onAnimationEnd={() => setLevelled(0)} role="status">
          LEVEL UP! Lv{levelled}
        </div>
      )}

      {/* Top of the screen: what you have and what you are doing. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 space-y-1 p-2" style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
        <div className="flex items-center gap-1 font-mono text-xs">
          <button className="pointer-events-auto rounded-full border border-border bg-slate-950/90 px-3 py-1 text-cyan-100" aria-label="Leave the island" onClick={() => setPlaying(false)}>✕</button>
          <span className="rounded-full border border-cyan-500/70 bg-slate-950/90 px-2 py-1 font-bold text-cyan-100">LV. {level}</span>
          <span className="rounded-full border border-border bg-slate-950/90 px-2 py-1 text-cyan-100">◆ {save.crystals}</span>
          <span className="rounded-full border border-amber-500/60 bg-slate-950/90 px-2 py-1 text-amber-100">✧ {save.essence}</span>
          <button className="pointer-events-auto ml-auto rounded-full border border-border bg-slate-950/90 px-2 py-1 text-cyan-100" aria-pressed={sound} onClick={() => setSound((s) => !s)}>
            {sound ? "♪ on" : "♪ off"}
          </button>
        </div>
        <button className="pointer-events-auto flex w-full justify-between gap-2 rounded-lg border border-cyan-700/70 bg-slate-950/85 px-2 py-1 text-left font-mono text-[11px] text-cyan-100" onClick={() => open("quests")}>
          <b className="truncate">CH. {save.chapter + 1} · {chapter.goal}</b>
          <span>{have}/{need}</span>
        </button>
        <div className="pointer-events-auto">
      {now >= town.raidAt && !raid && (
        <div className="flex items-center gap-2 rounded-lg border-2 border-fuchsia-500 bg-fuchsia-950/60 p-2 text-xs text-fuchsia-100">
          <span className="flex-1">⚠ The Static is at the shore. Raid {Town.raidPower(town)} against your defence {Town.defense(town, navi.level, save.partners.length)}.</span>
          <button className="rounded border border-fuchsia-300 px-3 py-2 font-bold" onClick={defend}>Defend</button>
        </div>
      )}
      {raid && raid !== "running" && (
        <div className="rounded-lg border-2 border-cyan-400 bg-slate-950 p-3 text-sm" role="status">
          <p className="font-bold">{raid.won ? "The island holds!" : "The Static broke through."}</p>
          <p className="text-xs text-muted-foreground">
            Your defence {raid.defense} against {raid.power}. {raid.won ? `You salvage ◆${raid.loot} ✧${raid.essence}.` : `You lose ◆${-raid.loot}.${raid.broke ? ` The ${raid.broke} needs repair.` : ""} Turrets, walls and your Navi's level raise your defence.`}
          </p>
          <button className="mt-1 text-xs text-primary" onClick={() => setRaid(null)}>Close</button>
        </div>
      )}
        </div>
      </div>

      {/* Bottom of the screen: messages, the panel you opened, and the buttons. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex max-h-[72%] flex-col justify-end gap-1 p-2" style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}>
      {note && <p className="pointer-events-none self-center rounded-full bg-slate-950/90 px-3 py-1 text-center text-xs text-cyan-100" aria-live="polite">{note}</p>}
      {(placing || moving) && (
        <div className="flex justify-between pointer-events-auto rounded-lg border border-amber-400 bg-slate-950/95 p-2 text-xs text-amber-100">
          <span>{moving ? "Tap a free tile to move it there." : `Tap a glowing tile to build: ${Town.DEFS[placing!].name}.`}</span>
          <button className="underline" onClick={() => { setPlacing(null); setMoving(false); }}>Done</button>
        </div>
      )}
        {!panel && !placing && !moving && (
      story && (
        <div className="pointer-events-auto rounded-lg border-2 border-cyan-400/80 bg-slate-950/90 p-3 font-mono shadow-[0_0_14px_rgba(34,211,238,0.35)] space-y-2">
          <p className="text-sm leading-relaxed text-cyan-50" aria-live="polite">{story}</p>
          <button
            className="rounded border border-cyan-700 px-3 py-1 text-sm text-cyan-100"
            onClick={() => {
              if (save.told) { update((s) => finishChapter(s, level)); setLine(0); play("win"); return; }
              if (line < chapter.intro.length - 1) return setLine(line + 1);
              setLine(0);
              update((s) => ({ ...s, told: true }));
            }}
          >
            {save.told ? `Claim ◆${chapter.reward.crystals}${chapter.reward.essence ? ` ✧${chapter.reward.essence}` : ""}` : "Next ▼"}
          </button>
        </div>
      )
        )}
        {panel && (
          <div className="pointer-events-auto mx-auto w-full max-w-md space-y-2 overflow-y-auto rounded-2xl border-2 border-cyan-600 bg-slate-950/95 p-2">
            {panel !== "building" && <button className="ml-auto block text-xs text-muted-foreground" onClick={() => setSheet(null)}>Close ✕</button>}
            {panel === "building" && (<>
      {chosen && (
        <div className="space-y-2 rounded-lg border border-cyan-500/70 bg-slate-950 p-3">
          <div className="flex items-start gap-3">
            <svg viewBox="-55 -80 110 100" className="h-20 w-20 shrink-0"><BuildingArt b={chosen} age={Town.ageOf(hall)} /></svg>
            <div className="min-w-0 flex-1">
              <b className="text-sm">{Town.DEFS[chosen.kind].name}{Town.DEFS[chosen.kind].levels ? ` · level ${chosen.level}` : ""}</b>
              <p className="text-xs text-muted-foreground">{Town.DEFS[chosen.kind].about}</p>
              {chosen.ready && <p className="text-xs text-amber-200">Building: {Math.max(1, Math.ceil((chosen.ready - now) / 60000))}m left, or finish a real quest.</p>}
            </div>
            <button className="text-xs text-muted-foreground" onClick={() => { setSelected(null); setMoving(false); }}>Close</button>
          </div>
          {chosen.broken && (
            <button className="w-full rounded border border-rose-400 py-2 text-sm text-rose-100 disabled:opacity-40" disabled={save.crystals < Town.repairCost(chosen)}
              onClick={() => { update((s) => inTown(s, (w, t) => Town.repair(w, t, chosen.id))); play("build"); }}>
              Repair: ◆ {Town.repairCost(chosen)}
            </button>
          )}
          {Town.DEFS[chosen.kind].levels && !chosen.broken && chosen.level < Town.MAX_HALL && !chosen.ready && (() => {
            const why = Town.whyNotUpgrade(town, save, chosen.id);
            const c = Town.cost(chosen.kind, chosen.level + 1);
            return (
              <>
                <button className="w-full rounded border border-amber-400 py-2 text-sm text-amber-100 disabled:opacity-40" disabled={!!why}
                  onClick={() => { const t = Date.now(); setNow(t); update((s) => inTown(s, (w, tw) => Town.upgradeBuilding(w, tw, chosen.id, t), true)); play("build"); }}>
                  Upgrade to {chosen.level + 1}: ◆ {c.crystals}{c.essence ? ` ✧ ${c.essence}` : ""}
                </button>
                {why && <p className="text-[11px] text-muted-foreground">{why}</p>}
              </>
            );
          })()}
          {chosen.kind === "forge" && (
            <div className="space-y-1">
              {(Object.keys(GEAR) as GearId[]).map((g) => (
                <button key={g} disabled={!canCraft(save, g)} onClick={() => { update((s) => craft(s, g)); play("build"); say(`${GEAR[g].name} forged.`); }}
                  className="flex w-full justify-between rounded border border-border px-2 py-2 text-xs disabled:opacity-40">
                  <span>{GEAR[g].name} {"●".repeat(save.gear[g])}{"○".repeat(3 - save.gear[g])}</span>
                  <span>{save.gear[g] >= 3 ? "Mastered" : `${GEAR[g].gives(save.gear[g] + 1)} · ◆${gearCost(save.gear[g]).crystals} ✧${gearCost(save.gear[g]).essence}`}</span>
                </button>
              ))}
            </div>
          )}
          {chosen.kind === "gate" && (
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: Math.min(5, save.levels.gate) }, (_, i) => i + 1).map((tier) => (
                <button key={tier} className="flex-1 rounded border border-fuchsia-500 py-2 text-sm text-fuchsia-100" onClick={() => { setNote(""); const t = gateTeams(save, navi, level, tier, Math.random()); setGate({ tier, field: startField(t.mine, t.theirs, `${t.theirs[0].species} steps through the gate.`) }); }}>
                  Fight tier {tier}
                </button>
              ))}
            </div>
          )}
          {chosen.kind === "harbor" && (town.voyageAt === 0 ? (
            <button className="w-full rounded border border-sky-400 py-2 text-sm text-sky-100" onClick={() => { const t = Date.now(); update((s) => inTown(s, (w, tw) => [w, { ...tw, voyageAt: t + Town.VOYAGE_TIME }])); say("The ship sets sail. Back in two hours."); }}>Send a ship out</button>
          ) : (
            <button className="w-full rounded border border-sky-400 py-2 text-sm text-sky-100 disabled:opacity-40" disabled={now < town.voyageAt}
              onClick={() => { const loot = Town.voyageLoot(chosen.level, Math.random()); update((s) => inTown(s, (w, tw) => [{ ...w, crystals: w.crystals + loot.crystals, essence: w.essence + loot.essence }, { ...tw, voyageAt: 0 }])); say(`Home from ${loot.isle} with ◆${loot.crystals} ✧${loot.essence}.`); play("win"); }}>
              {now < town.voyageAt ? `Ship returns in ${Math.ceil((town.voyageAt - now) / 60000)}m` : "Unload the ship"}
            </button>
          ))}
          {chosen.kind === "dome" && (
            <div className="flex flex-wrap gap-3">
              {save.partners.length === 0 && <p className="text-xs text-muted-foreground">Nobody yet. Win a fight and a program can move in.</p>}
              {save.partners.map((p) => {
                const Sprite = skinSprite(p);
                return (
                  <div key={p} className="text-center">
                    {Sprite && <Suspense fallback={<span className="block h-16 w-16" />}><Sprite size={64} animated /></Suspense>}
                    <p className="text-[11px] capitalize">{p.toLowerCase()}</p>
                    {save.jobs[p] === "scout" ? (
                      <button className="rounded border border-border px-1 text-[10px] disabled:opacity-50" disabled={now < save.back[p]} onClick={() => { update((s) => welcomeScout(s, p, Date.now())); play("gain"); }}>
                        {now < save.back[p] ? `Back in ${Math.ceil((save.back[p] - now) / 60000)}m` : "Welcome home ◆25"}
                      </button>
                    ) : (
                      <div className="flex justify-center gap-1">
                        {([["mine", "Mine"], ["scout", "Scout"], [null, "Guard"]] as const).map(([job, label]) => (
                          <button key={label} aria-pressed={(save.jobs[p] ?? null) === job} onClick={() => { const t = Date.now(); setNow(t); update((s) => assign(s, p, job, t)); }} className={`rounded border px-1 text-[10px] ${(save.jobs[p] ?? null) === job ? "border-primary text-primary" : "border-border"}`}>
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex gap-2 text-xs">
            <button className="flex-1 rounded border border-border py-1" aria-pressed={moving} onClick={() => setMoving((m) => !m)}>Move</button>
            {!["hall", "mine", "forge", "dome", "gate"].includes(chosen.kind) && (
              <button className="flex-1 rounded border border-border py-1" onClick={() => { update((s) => inTown(s, (w, t) => Town.remove(w, t, chosen.id))); setSelected(null); }}>Remove (half back)</button>
            )}
          </div>
        </div>
      )}
            </>)}
            {panel === "build" && (<>
      <div className="flex flex-wrap gap-x-3 font-mono text-[11px] text-cyan-100/90">
        <span>{Town.AGES[Town.ageOf(hall)]} age · Hall {hall}</span>
        <span>👥 {Town.residents(town)} · ☺ {Town.happiness(town)}%</span>
        <span>🔨 {Town.builders(town) - Town.busy(town)}/{Town.builders(town)} free</span>
        <span>◆ {Town.income(town, helpers(save))}/hr</span>
        {now < town.raidAt && <span>Next raid in {Math.ceil((town.raidAt - now) / 60000)}m</span>}
        {town.cycle > 0 && <span className="text-fuchsia-200">Cycle {town.cycle + 1}</span>}
      </div>
      <div className="space-y-2 rounded-lg border border-cyan-700/60 bg-slate-950/90 p-3">
        <b className="font-mono text-xs text-cyan-100">BUILD</b>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(Object.keys(Town.DEFS) as Town.Kind[]).filter((k) => k !== "hall").sort((a, b) => rank(a) - rank(b)).map((k) => {
            const d = Town.DEFS[k];
            const locked = hall < d.hall;
            const full = !locked && Town.owned(town, k) >= d.count(hall);
            const c = Town.cost(k, 1);
            return (
              <button key={k} aria-pressed={placing === k} disabled={locked || full} onClick={() => { setPlacing(k); setSelected(null); setMoving(false); setSheet(null); say(d.about); }}
                className={`w-24 shrink-0 rounded border p-1 text-[10px] disabled:opacity-40 ${placing === k ? "border-amber-400" : "border-border"}`}>
                <svg viewBox="-40 -60 80 78" className="mx-auto h-12 w-12"><BuildingArt b={{ kind: k, level: 1 }} age={Town.ageOf(hall)} /></svg>
                <b className="block truncate">{d.name}</b>
                <span className="block text-muted-foreground">{locked ? `Hall ${d.hall}` : full ? "All built" : `◆${c.crystals}${c.essence ? ` ✧${c.essence}` : ""}`}</span>
              </button>
            );
          })}
        </div>
      </div>
      <FolkPanel town={town} crystals={save.crystals} day={dayKey(new Date())} onBefriend={(id, how) => {
        const day = dayKey(new Date());
        const favour = befriend(save, town, id, how, day)[2];
        update((s) => inTown(s, (w, t) => { const [wallet, next] = befriend(w, t, id, how, day); return [wallet, next]; }));
        play("gain");
        if (favour) say(`A friend gives back: ◆${favour.crystals} ✧${favour.essence}.`);
      }} />
      {Town.canEndEra(town) && (
        <button className="w-full animate-pulse rounded border-2 border-fuchsia-400 py-3 text-sm text-fuchsia-100"
          onClick={() => { if (!window.confirm("Let the Static reset this island? Your Navi, skins, partners and gear stay. The town starts over, stronger.")) return; update((s) => inTown(s, (w, t) => [{ ...w, crystals: 60, essence: 90 }, Town.staticReset(t, Date.now())])); setSelected(null); say("The island falls into static... and rises again. Your Navi remembers all of it."); }}>
          The Static is gathering. End this cycle
        </button>
      )}
            </>)}
            {panel === "adventure" && (<>
      <Friends navi={navi} onNavi={updateNavi} onBattle={(r) => {
        const skin = SPECIES[r.skin] ? r.skin : "NAVI";
        const theirs = { ...naviMon({ ...NEW_NAVI, level: r.level, skin, skins: [skin] }), name: `${r.name}'s Navi` };
        setNote(""); setSheet(null);
        setDuel({ rival: r, field: startField(arenaTeams(save, navi, level).mine, [theirs], `${r.name}'s Navi steps into the ring.`) });
      }} />
      <ArmyPanel town={town} crystals={save.crystals} onTrain={(u) => { update((s) => inTown(s, (w, t) => drill(w, t, u))); play("build"); }} onMarch={(c) => { setNote(""); setSheet(null); setMarch(c); }} />
      <div className="grid grid-cols-2 gap-2">
        {Object.values(DUNGEONS).map((d) => (
          <button key={d.id} className="era-card era-static rounded-xl border-2 border-indigo-300/70 p-2 text-left text-sm text-cyan-50" onClick={() => { setNote(""); setSheet(null); setDelve(d.id); }}>
            <b className="block">🗝 {d.name}</b>
            <span className="text-xs text-muted-foreground">{navi.cleared?.includes(d.id) ? "Cleared ✓" : "Dungeon"}</span>
          </button>
        ))}
      </div>
      <div className="rounded-xl border-2 border-amber-700 bg-amber-950/40 p-2">
        <b className="font-mono text-xs text-amber-100">ADVENTURE: RUN, JUMP AND FIGHT</b>
        <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
          {ZONES.map((z) => (
            <button key={z.id} disabled={hall < z.hall} onClick={() => { setNote(""); setZone(z.id); }}
              className="w-28 shrink-0 rounded-lg border-2 border-amber-900 p-2 text-left text-[11px] font-bold text-slate-900 disabled:opacity-40"
              style={{ background: `linear-gradient(${z.sky[0]}, ${z.sky[1]} 70%, ${z.ground[0]} 70%)` }}>
              <span className="block rounded bg-white/80 px-1">{z.name}</span>
              <span className="mt-4 block rounded bg-white/70 px-1 font-normal">{hall < z.hall ? `Hall ${z.hall}` : z.boss.name}</span>
            </button>
          ))}
        </div>
      </div>
      {(
        <button
          className="w-full rounded border-2 border-amber-400 py-3 font-mono text-sm text-amber-100"
          onClick={() => { const t = arenaTeams(save, navi, level); const r = arenaRival(save.arena); setArena(startField(t.mine, t.theirs, `${r.who} and ${r.navi} step into the ${arenaRank(save.arena)} ring.`)); }}
        >
          ⚔ Arena: you and your Navi vs {arenaRival(save.arena).who} and {arenaRival(save.arena).navi}
        </button>
      )}
      <button className="w-full rounded-full border-2 border-fuchsia-400 py-3 font-mono text-sm text-fuchsia-100" onClick={() => { setSheet(null); setDiving(true); }}>
        ◆ Data dive: repair your open quests (+20 ◆ each)
      </button>
      {(
        <Link to="/oasis" className="block w-full rounded border-2 border-cyan-400 py-3 text-center font-mono text-sm text-cyan-100">
          ▶ Dive from your island into the Oasis
        </Link>
      )}
            </>)}
            {panel === "quests" && (<>
      <div className="rounded-lg border-2 border-cyan-700/70 bg-slate-950/90 p-3 space-y-1">
        <div className="flex justify-between gap-2 font-mono text-xs text-cyan-100">
          <b>CH. {save.chapter + 1} · {chapter.title}</b>
          <span>{have}/{need}</span>
        </div>
        <p className="text-sm">{chapter.goal}</p>
      </div>
      <QuestLog onFinish={() => { play("gain"); say("That one was real. Essence incoming."); updateNavi((n) => train(n, questXp(n)).navi); bond("quests"); void readLife(); }} />
      <p className="text-[11px] text-muted-foreground">Each real quest you finish brings ✧30 essence and completes all building work. New land opens with each Town Hall level; the Static can end the cycle at Hall 7 after 5 raids won.</p>
      <Trophies list={trophies(save)} />

      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{offline ? "Saved on this device only." : "Progress saved."}</span>
        <button onClick={() => { if (window.confirm("Restart Era 2 from chapter 1?")) update((s) => ({ ...newSave(Date.now()), questsSeen: s.questsSeen })); }}>
          Start over
        </button>
      </div>
            </>)}
            {panel === "navi" && (<>
      <button className="w-full rounded border border-cyan-600 py-2 text-xs text-cyan-100" onClick={() => setWardrobe((w) => !w)}>
        Your Navi Lv{navi.level} · change skin ({navi.skins.length})
      </button>
      {wardrobe && <SkinPicker navi={navi} art={art} onWear={(skin) => updateNavi((n) => wear(n, skin))} />}
      <BondCard navi={navi} />
      <FusionLab navi={navi} essence={save.essence} onFuse={(change) => { updateNavi(change); update((s) => ({ ...s, essence: s.essence - FUSE_COST })); play("win"); }} />
      <CommandDeck navi={navi} quests={save.quests} onChange={updateNavi} />
            </>)}
          </div>
        )}
        <div className="pointer-events-auto mx-auto flex w-full max-w-md gap-1">
          {([["build", "🔨", "Build"], ["quests", "📜", "Quests"], ["adventure", "⚔", "Adventure"], ["navi", "🤖", "Navi"]] as const).map(([id, icon, label]) => (
            <button key={id} aria-pressed={sheet === id} className={`${tab} ${sheet === id ? "border-amber-800 bg-gradient-to-b from-amber-200 to-amber-400 text-slate-950" : "border-indigo-950 bg-gradient-to-b from-indigo-500 to-indigo-800 text-white"}`} onClick={() => open(id)}>
              <span className="text-lg" aria-hidden="true">{icon}</span>{label}
            </button>
          ))}
          <button className={`${tab} border-indigo-950 bg-gradient-to-b from-sky-500 to-sky-800 text-white`} onClick={() => { setSheet(null); setNote(""); setSailing(true); }}>
            <span className="text-lg" aria-hidden="true">🗺</span>World
          </button>
          <button className={`${tab} border-emerald-900 bg-emerald-600 text-white`} onClick={gather}>
            <span className="text-lg" aria-hidden="true">◆</span>Gather {Town.waiting(town, now, helpers(save))}
          </button>
        </div>
      </div>
    </div>
  );
}
