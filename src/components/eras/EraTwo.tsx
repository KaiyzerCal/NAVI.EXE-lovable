import { Suspense, useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  BuildingId, BUILDINGS, canUpgrade, chapterDone, chapterFor, collectMine, arenaRank, arenaPay, arenaRival, arenaTeams, gateTeams, winArena, fightPay, finishChapter, harvest, assign, canCraft, clearSlot, craft, DECOR, DecorId, fighters, GEAR, GearId, gearCost, mineRate, place, SLOTS, trophies, welcomeScout,
  MAX_LEVEL, mineStock, newest, newSave, nodeReady, syncQuests, upgrade, upgradeCost, winFight, Save,
} from "@/lib/eraTwo";
import PaintedScene from "./PaintedScene";
import QuestLog from "./QuestLog";
import MonBattle from "./MonBattle";
import NaviFigure from "./NaviFigure";
import SkinPicker from "./SkinPicker";
import { useNavi } from "./useNavi";
import { capture, lesson, questXp, train, wear } from "@/lib/oneNavi";
import { Battle, startBattle } from "@/lib/monsters";
import { skinSprite } from "@/components/SkinArt";
import { Link } from "react-router-dom";
import Trophies from "./Trophies";
import { DecorArt, IslandScenery, PLAZA } from "./Scenery";
import { useGameArt } from "./art";
import { useEraSave } from "./useEraSave";
import { playMusic, sfx, stopMusic } from "./chiptune";

const SPOTS: Record<BuildingId, { x: number; y: number }> = {
  forge: { x: 29, y: 35 }, dome: { x: 65, y: 33 }, mine: { x: 23, y: 74 }, gate: { x: 72, y: 73 },
};
const NODES = [
  { id: "north", x: 47, y: 37 },
  { id: "east", x: 79, y: 52 },
  { id: "south", x: 45, y: 79 },
];

const pick = (a: Save | null, b: Save | null) => newest(a, b, Date.now());

export default function EraTwo() {
  const { user } = useAuth();
  const { urls } = useGameArt(["base.webp", "hero2.webp", "navi2.webp"]);
  const { save, update, offline } = useEraSave<Save>(2, "navi-era-two", pick);
  const [level, setLevel] = useState(1);
  const [arena, setArena] = useState<Battle | null>(null);
  const [gate, setGate] = useState<{ battle: Battle; tier: number } | null>(null);
  const [wardrobe, setWardrobe] = useState(false);
  const { navi, updateNavi } = useNavi();
  const [building, setBuilding] = useState<DecorId | "remove" | null>(null);
  const [open, setOpen] = useState<BuildingId | null>(null);
  const [line, setLine] = useState(0);
  const [note, setNote] = useState("");
  const [whole, setWhole] = useState(false);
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
    if (typeof count === "number") update((s) => syncQuests(s, count));
  }, [user, update]);

  useEffect(() => {
    if (!ready) return;
    void readLife();
    const onFocus = () => void readLife();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [ready, readLife]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (sound) playMusic(gate || arena ? "battle" : "island");
    return stopMusic;
  }, [sound, !!gate, !!arena]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!save || !navi) return <p className="text-sm text-muted-foreground">Waking the island…</p>;

  const chapter = chapterFor(save.chapter, level);
  const done = chapterDone(save, level);
  const [have, need] = chapter.count(save);
  const play = (kind: Parameters<typeof sfx>[0]) => { if (sound) sfx(kind); };
  const say = (text: string) => setNote(text);

  const pickNode = (id: string) => {
    const t = Date.now();
    if (!nodeReady(save, id, t)) return say("That patch is still growing back.");
    update((s) => harvest(s, id, t));
    setNow(t);
    play("gain");
    say("+10 crystals.");
  };

  const putAt = (slot: number) => {
    if (!building) return;
    const next = building === "remove" ? clearSlot(save, slot) : place(save, slot, building);
    if (next === save) return say(building === "remove" ? "Nothing there." : "Not enough yet, or that spot is taken.");
    update((s) => (building === "remove" ? clearSlot(s, slot) : place(s, slot, building)));
    play("build");
    say(building === "remove" ? "Taken down. Half of it is back." : `${DECOR[building].name} built: ${DECOR[building].gives}.`);
  };

  const CHATTER = [
    "I like it here. Especially with you in it.",
    save.decor && Object.keys(save.decor).length ? "You built that. I keep looking at it." : "The plaza is bare. Tap Build and put something down.",
    "Finish something real and watch the essence land.",
    save.partners.length ? `${save.partners[0].toLowerCase()} says hello. In static.` : "The dome is quiet. Maybe the gate has a friend for us.",
  ];
  const talk = () => { say(CHATTER[Math.floor(Math.random() * CHATTER.length)]); play("gain"); };

  const hotspots = building ? PLAZA.slice(0, SLOTS).map((at, slot) => ({
      label: building === "remove" ? (save.decor[slot] ? "✕" : "·") : save.decor[slot] ? "■" : `+${slot + 1}`,
      ...at,
      ready: building !== "remove" && !save.decor[slot],
      instant: true,
      onPick: () => putAt(slot),
    })) : [
    ...(Object.keys(SPOTS) as BuildingId[]).map((b) => ({
      label: `${BUILDINGS[b].name} ${save.levels[b]}`,
      ...SPOTS[b],
      ready: canUpgrade(save, b),
      onPick: () => { setOpen(b); setNote(""); },
    })),
    ...NODES.filter((n) => nodeReady(save, n.id, now)).map((n) => ({
      label: "✦", x: n.x, y: n.y, ready: true, onPick: () => pickNode(n.id),
    })),
  ];


  const story = save.told ? (done ? chapter.done : null) : chapter.intro[Math.min(line, chapter.intro.length - 1)];
  const cost = open ? upgradeCost(save.levels[open]) : null;

  const art = urls?.["navi2.webp"];
  const program = (species: string, side: "mine" | "theirs") => <NaviFigure skin={species} art={art} px={84} back={side === "mine"} />;

  if (gate) {
    return (
      <MonBattle
        start={gate.battle}
        sound={sound}
        art={(m, side) => program(m.species, side)}
        onEnd={(b) => {
          setGate(null);
          if (b.over !== "won") return say("Back to the island. Switch skins or finish a real quest, then try again.");
          const rogue = b.theirs[0].species;
          const fresh = !navi.skins.includes(rogue);
          updateNavi((n) => capture(train(n, lesson(b)).navi, rogue));
          update((s) => winFight(s, { over: "won", rogue, tier: gate.tier } as Parameters<typeof winFight>[1]));
          play("win");
          say(`◆${fightPay(gate.tier, save)} crystals.${fresh ? ` Your Navi can now wear ${rogue}.` : ""}`);
        }}
      />
    );
  }

  if (arena) {
    const rival = arenaRival(save.arena);
    const who = (side: "mine" | "theirs", species: string) => (
      <span className="flex items-end gap-1">
        {urls?.["hero2.webp"] && side === "mine" && <img src={urls["hero2.webp"]} alt="You" className="h-24 w-auto" />}
        {program(species, side)}
        {urls?.["hero2.webp"] && side === "theirs" && <img src={urls["hero2.webp"]} alt={rival.who} className="h-24 w-auto -scale-x-100" style={{ filter: "hue-rotate(150deg)" }} />}
      </span>
    );
    return (
      <MonBattle
        start={arena}
        sound={sound}
        art={(m, side) => who(side, m.species)}
        onEnd={(b) => {
          setArena(null);
          if (b.over !== "won") return say(`${rival.who} and ${rival.navi} take it. Train up and come back.`);
          updateNavi((n) => train(n, lesson(b)).navi);
          update(winArena);
          play("win");
          say(`You beat ${rival.who} and ${rival.navi}. ◆${arenaPay(save.arena).crystals} ✧${arenaPay(save.arena).essence}.`);
        }}
      />
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
        <span className="rounded-full border border-cyan-500/70 bg-slate-950 px-3 py-1 font-bold text-cyan-100">LV. {level}</span>
        <span className="rounded-full border border-border bg-slate-950 px-3 py-1 text-cyan-100">◆ {save.crystals} crystals</span>
        <span className="rounded-full border border-amber-500/60 bg-slate-950 px-3 py-1 text-amber-100">✧ {save.essence} essence</span>
        <button className="ml-auto text-muted-foreground" aria-pressed={sound} onClick={() => setSound((s) => !s)}>
          Music {sound ? "on" : "off"}
        </button>
      </div>

      <div className="rounded-lg border-2 border-cyan-700/70 bg-slate-950/90 p-3 space-y-1">
        <div className="flex justify-between gap-2 font-mono text-xs text-cyan-100">
          <b>CH. {save.chapter + 1} · {chapter.title}</b>
          <span>{have}/{need}</span>
        </div>
        <p className="text-sm">{chapter.goal}</p>
      </div>

      {urls ? (
        <>
          <PaintedScene
            onNavi={talk}
            layer={<IslandScenery levels={save.levels} spots={SPOTS} decor={save.decor} />}
            className={whole ? "aspect-video" : "aspect-[4/5] sm:aspect-video"}
            background={urls["base.webp"]}
            alt="Your base on a floating island"
            hero={{ src: urls["hero2.webp"], x: 46.5, y: 62.5, height: 22 }}
            navi={{ src: urls["navi2.webp"], x: 52, y: 62, height: 16.2 }}
            area={{ minX: 22, maxX: 78, minY: 42, maxY: 80 }}
            hotspots={hotspots}
          />
          <button className="text-xs text-primary sm:hidden" onClick={() => setWhole((w) => !w)}>
            {whole ? "Zoom in" : "See the whole base"}
          </button>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {hotspots.map((h, i) => (
            <button key={`${h.label}-${i}`} className="rounded border border-border py-2 text-sm" onClick={h.onPick}>{h.label}</button>
          ))}
        </div>
      )}

      {story && (
        <div className="rounded-lg border-2 border-cyan-400/80 bg-slate-950/90 p-3 font-mono shadow-[0_0_14px_rgba(34,211,238,0.35)] space-y-2">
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
      )}

      {note && <p className="text-xs text-cyan-200" aria-live="polite">{note}</p>}

      {(
        <button
          className="w-full rounded border-2 border-amber-400 py-3 font-mono text-sm text-amber-100"
          onClick={() => { const t = arenaTeams(save, navi, level); const r = arenaRival(save.arena); setArena(startBattle(t.mine, t.theirs, { abilities: true, opening: `${r.who} and ${r.navi} step into the ${arenaRank(save.arena)} ring.` })); }}
        >
          ⚔ Arena: you and your Navi vs {arenaRival(save.arena).who} and {arenaRival(save.arena).navi}
        </button>
      )}

      {(
        <Link to="/oasis" className="block w-full rounded border-2 border-cyan-400 py-3 text-center font-mono text-sm text-cyan-100">
          ▶ Dive from your island into the Oasis
        </Link>
      )}

      {(
        <div className="rounded-lg border border-cyan-700/60 bg-slate-950/90 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <b className="font-mono text-xs text-cyan-100">BUILD YOUR PLAZA</b>
            {building && <button className="text-xs text-primary" onClick={() => setBuilding(null)}>Done building</button>}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(Object.keys(DECOR) as DecorId[]).map((id) => (
              <button
                key={id}
                aria-pressed={building === id}
                onClick={() => { setBuilding(id); setWhole(true); say(`Tap a glowing spot to place the ${DECOR[id].name.toLowerCase()}.`); }}
                className={`w-24 shrink-0 rounded border p-1 text-[10px] ${building === id ? "border-amber-400" : "border-border"}`}
              >
                <span className="mx-auto block w-8"><DecorArt id={id} /></span>
                <b className="block">{DECOR[id].name}</b>
                <span className="block text-muted-foreground">◆{DECOR[id].crystals}{DECOR[id].essence ? ` ✧${DECOR[id].essence}` : ""}</span>
                <span className="block text-emerald-300">{DECOR[id].gives}</span>
              </button>
            ))}
            <button aria-pressed={building === "remove"} onClick={() => { setBuilding("remove"); setWhole(true); }} className={`w-16 shrink-0 rounded border text-xs ${building === "remove" ? "border-amber-400" : "border-border"}`}>Remove</button>
          </div>
        </div>
      )}

      {open && cost && (
        <div className="rounded-lg border border-border bg-slate-950 p-3 space-y-2">
          <div className="flex justify-between">
            <b className="text-sm">{BUILDINGS[open].name} · level {save.levels[open]}</b>
            <button className="text-xs text-muted-foreground" onClick={() => setOpen(null)}>Close</button>
          </div>
          <p className="text-xs text-muted-foreground">{BUILDINGS[open].does(save.levels[open])}</p>
          {open === "mine" && (
            <button
              className="w-full rounded border border-cyan-700 py-2 text-sm disabled:opacity-40"
              disabled={!mineStock(save, now)}
              onClick={() => { update((s) => collectMine(s, Date.now())); play("gain"); }}
            >
              Collect ◆ {mineStock(save, now)}
            </button>
          )}
          {open === "mine" && <p className="text-[11px] text-muted-foreground">Digging {mineRate(save)} an hour with lamps and helpers.</p>}
          {open === "forge" && (
            <div className="space-y-1">
              {(Object.keys(GEAR) as GearId[]).map((g) => (
                <button
                  key={g}
                  disabled={!canCraft(save, g)}
                  onClick={() => { update((s) => craft(s, g)); play("build"); say(`${GEAR[g].name} forged.`); }}
                  className="flex w-full justify-between rounded border border-border px-2 py-2 text-xs disabled:opacity-40"
                >
                  <span>{GEAR[g].name} {"●".repeat(save.gear[g])}{"○".repeat(3 - save.gear[g])}</span>
                  <span>{save.gear[g] >= 3 ? "Mastered" : `${GEAR[g].gives(save.gear[g] + 1)} · ◆${gearCost(save.gear[g]).crystals} ✧${gearCost(save.gear[g]).essence}`}</span>
                </button>
              ))}
              <p className="text-[11px] text-muted-foreground">Gear can go as high as the forge level.</p>
            </div>
          )}
          {open === "gate" && (
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: save.levels.gate }, (_, i) => i + 1).map((tier) => (
                <button key={tier} className="flex-1 rounded border border-fuchsia-500 py-2 text-sm text-fuchsia-100" onClick={() => { setNote(""); const t = gateTeams(save, navi, level, tier, Math.random()); setGate({ tier, battle: startBattle(t.mine, t.theirs, { abilities: true, opening: `${t.theirs[0].species} steps through the gate.` }) }); }}>
                  Fight tier {tier}
                </button>
              ))}
            </div>
          )}
          {open === "dome" && (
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
          {save.levels[open] < MAX_LEVEL ? (
            <>
              <button
                className="w-full rounded border border-amber-400 py-2 text-sm text-amber-100 disabled:opacity-40"
                disabled={!canUpgrade(save, open)}
                onClick={() => { update((s) => upgrade(s, open, Date.now())); play("build"); }}
              >
                Upgrade: ◆ {cost.crystals} and ✧ {cost.essence}
              </button>
              <p className="text-[11px] text-muted-foreground">Next: {BUILDINGS[open].does(save.levels[open] + 1)}</p>
            </>
          ) : (
            <p className="text-xs text-amber-200">Fully built.</p>
          )}
        </div>
      )}

      <QuestLog onFinish={() => { play("gain"); say("That one was real. Essence incoming."); updateNavi((n) => train(n, questXp(n)).navi); void readLife(); }} />
      <button className="w-full rounded border border-cyan-600 py-2 text-xs text-cyan-100" aria-pressed={wardrobe} onClick={() => setWardrobe((w) => !w)}>
        Your Navi Lv{navi.level} · change skin ({navi.skins.length})
      </button>
      {wardrobe && <SkinPicker navi={navi} art={art} onWear={(skin) => updateNavi((n) => wear(n, skin))} />}
      <p className="text-[11px] text-muted-foreground">Each real quest you finish brings ✧30 essence.</p>
      <Trophies list={trophies(save)} />

      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{offline ? "Saved on this device only." : "Progress saved."}</span>
        <button onClick={() => { if (window.confirm("Restart Era 2 from chapter 1?")) update((s) => ({ ...newSave(Date.now()), questsSeen: s.questsSeen })); }}>
          Start over
        </button>
      </div>
    </div>
  );
}
