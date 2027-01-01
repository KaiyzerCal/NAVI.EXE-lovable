import { Suspense, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { skinSprite } from "@/components/SkinArt";
import {
  BuildingId, BUILDINGS, canUpgrade, chapterDone, chapterFor, collectMine, Fight, fightPay, finishChapter, harvest,
  MAX_LEVEL, mineStock, newest, newSave, nodeReady, startFight, syncQuests, upgrade, upgradeCost, winFight, Save,
} from "@/lib/eraTwo";
import PaintedScene from "./PaintedScene";
import FightView from "./FightView";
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
  const [quests, setQuests] = useState<string[]>([]);
  const [open, setOpen] = useState<BuildingId | null>(null);
  const [fight, setFight] = useState<Fight | null>(null);
  const [line, setLine] = useState(0);
  const [note, setNote] = useState("");
  const [whole, setWhole] = useState(false);
  const [sound, setSound] = useState(false);
  const [now, setNow] = useState(Date.now);
  const ready = !!save;

  const readLife = useCallback(async () => {
    if (!user) return;
    const [{ data: p }, { data: q }, { count }] = await Promise.all([
      supabase.from("profiles").select("operator_level").eq("id", user.id).maybeSingle(),
      supabase.from("quests").select("name").eq("user_id", user.id).eq("completed", false).limit(3),
      supabase.from("quests").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("completed", true),
    ]);
    setLevel(p?.operator_level ?? 1);
    setQuests((q ?? []).map((r) => r.name));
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
    if (sound) playMusic(fight ? "battle" : "island");
    return stopMusic;
  }, [sound, !!fight]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!save) return <p className="text-sm text-muted-foreground">Waking the island…</p>;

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

  const hotspots = [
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

  const endFight = (f: Fight) => {
    update((s) => winFight(s, f));
    setFight(null);
    say(f.over === "won" ? "The island is quiet again." : "No harm done. Upgrade, then try again.");
  };

  const story = save.told ? (done ? chapter.done : null) : chapter.intro[Math.min(line, chapter.intro.length - 1)];
  const cost = open ? upgradeCost(save.levels[open]) : null;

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

      {fight ? (
        <FightView winLabel={`Collect ${fightPay(fight.tier)} crystals`} start={fight} partners={save.partners} naviArt={urls?.["navi2.webp"]} sound={sound} onEnd={endFight} />
      ) : urls ? (
        <>
          <PaintedScene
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

      {!fight && story && (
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

      {!fight && open && cost && (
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
          {open === "gate" && (
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: save.levels.gate }, (_, i) => i + 1).map((tier) => (
                <button key={tier} className="flex-1 rounded border border-fuchsia-500 py-2 text-sm text-fuchsia-100" onClick={() => { setNote(""); setFight(startFight(save, level, tier, Math.random())); }}>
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

      <div className="rounded-lg border border-border p-3">
        <p className="font-mono text-xs font-bold text-cyan-100">YOUR REAL QUESTS · ✧30 each</p>
        <ul className="mt-1 space-y-1 text-sm">
          {quests.length === 0 && <li className="text-muted-foreground">No open quests.</li>}
          {quests.map((name, i) => <li key={`${name}-${i}`}>☐ {name}</li>)}
        </ul>
        <Link to="/quests" className="text-xs text-primary">Open quests</Link>
      </div>

      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{offline ? "Saved on this device only." : "Progress saved."}</span>
        <button onClick={() => { if (window.confirm("Restart Era 2 from chapter 1?")) update((s) => ({ ...newSave(Date.now()), questsSeen: s.questsSeen })); }}>
          Start over
        </button>
      </div>
    </div>
  );
}
