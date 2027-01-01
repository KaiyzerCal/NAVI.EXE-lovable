import { useEffect, useRef, useState } from "react";
import { AREAS, CHAMPION, Explore, fly, HEIGHT, isNight, key, RELAYS, rivalAt, rivalTeam, step, Theme, tileAt, WARDEN, whoAt, WIDTH } from "@/lib/eraOneMap";
import { Battle, DEX, makeMon, Mon, SPECIES, startBattle } from "@/lib/monsters";
import MonBattle from "./MonBattle";
import PixelMon from "./PixelMon";
import NaviFigure from "./NaviFigure";
import SkinPicker from "./SkinPicker";
import { capture, lesson, maxHp, Navi, naviMon, train, wear } from "@/lib/oneNavi";
import { playMusic, sfx, stopMusic } from "./chiptune";

const T = 16;
const COLS = 11;
const ROWS = 9;

// Four shades per kind of place, the way the old handhelds tinted each one.
const SHADES: Record<Theme, string[]> = {
  town: ["#e8f8e0", "#a8d8a0", "#487860", "#102028"],
  route: ["#f4f8d8", "#c8d878", "#608840", "#182808"],
  forest: ["#d8f0d0", "#78b878", "#286048", "#041810"],
  cave: ["#d8d0e8", "#9088b0", "#484068", "#100820"],
  water: ["#e0f4ff", "#90c8f0", "#3870b8", "#081838"],
  tower: ["#f0e0f8", "#c090d8", "#683890", "#200830"],
  summit: ["#f8f0f0", "#d0b8c0", "#786878", "#201820"],
  deep: ["#b8f8f0", "#28a8a8", "#185070", "#000818"],
};

const PEOPLE = {
  hero: ["....3333....", "...333333...", "..33333333..", "..31111113..", "..31311313..", "...111111...", "..32222223..", ".3222222223.", ".1322222231.", "...222222...", "...33..33...", "...33..33..."],
  navi: [".....33.....", ".....3......", "...222222...", "..21111112..", "..21311312..", "..21111112..", "...222222...", ".3.211112.3.", ".32222222...", "...222222...", "...22..22...", "..333..333.."],
  kid: ["............", "....3333....", "...322223...", "..31111113..", "..31311313..", "...111111...", "..32222223..", "..12222221..", "...222222...", "...222222...", "...33..33...", "...33..33..."],
};
const TINT: Record<keyof typeof PEOPLE, string[]> = {
  hero: ["", "#f0c8a0", "#1f8a8a", "#14141c"],
  navi: ["", "#d8fbff", "#22b8c8", "#0b3a48"],
  kid: ["", "#e8c098", "#c05868", "#30203a"],
};

function sprite(c: CanvasRenderingContext2D, who: keyof typeof PEOPLE, px: number, py: number, bob: number) {
  PEOPLE[who].forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ".") continue;
      c.fillStyle = TINT[who][Number(row[x])];
      c.fillRect(px + 2 + x, py + 2 + y + (y > 9 ? 0 : bob), 1, 1);
    }
  });
}

function tile(c: CanvasRenderingContext2D, t: string, px: number, py: number, s: string[], x: number, y: number, e: Explore, frame: number) {
  const here = key(e.area, x, y);
  const r = (dx: number, dy: number, w: number, h: number, shade: number) => { c.fillStyle = s[shade]; c.fillRect(px + dx, py + dy, w, h); };
  r(0, 0, T, T, 0);
  if ((x + y) % 3 === 0) r(4, 11, 1, 1, 1);
  if (t === "#") {
    r(2, 1, 12, 10, 2); r(0, 4, 16, 5, 2); r(4, 2, 4, 2, 1); r(3, 6, 2, 2, 1); r(10, 5, 3, 2, 3); r(6, 11, 4, 5, 3);
  } else if (t === '"') {
    const sway = (frame + x) % 2;
    for (const [gx, gy] of [[1, 3], [9, 3], [5, 9], [12, 10]]) { r(gx + sway, gy, 1, 4, 2); r(gx + 2, gy + 1, 1, 3, 2); r(gx + 1, gy + 3, 1, 2, 3); }
  } else if (t === "~") {
    r(0, 0, T, T, 2);
    for (const gy of [3, 10]) r(((frame * 2 + x * 5 + gy) % 10) + 1, gy, 5, 1, 0);
  } else if (t === "=") {
    r(0, 0, T, T, 1); for (let gy = 1; gy < T; gy += 4) r(0, gy, T, 1, 3);
  } else if (t === "H") {
    const roof = tileAt(e.area, x, y - 1) !== "H";
    if (roof) { r(0, 3, T, 13, 2); r(0, 3, T, 2, 3); for (let gx = 1; gx < T; gx += 5) r(gx, 8, 3, 1, 1); }
    else { r(0, 0, T, T, 1); r(0, 14, T, 2, 3); r(4, 4, 7, 6, 3); r(5, 5, 5, 4, 0); }
  } else if (t === "D") {
    r(0, 0, T, T, 1); r(3, 2, 10, 14, 3); r(5, 4, 6, 12, 2); r(9, 10, 1, 2, 0);
  } else if (/[1-9]/.test(t)) {
    if (AREAS[e.area].talk![Number(t) - 1].startsWith("SIGN")) { r(2, 3, 12, 8, 3); r(3, 4, 10, 6, 1); r(5, 6, 6, 1, 3); r(7, 11, 2, 4, 3); }
    else sprite(c, "kid", px, py, 0);
  } else if (t === "T") {
    sprite(c, "kid", px, py, 0);
    if (!e.beaten.includes(whoAt(e.area, x, y)) && frame % 2) { r(7, 0, 2, 3, 3); r(7, 4, 2, 1, 3); }
  } else if (t === "Z") {
    if (!e.taken.includes(here)) { r(3 + (frame % 2), 3, 10, 10, 2); r(5, 5 - (frame % 2), 6, 6, 3); r(6, 7, 1, 1, 0); r(9, 7, 1, 1, 0); }
  } else if (t === "M") {
    r(1, 2, 14, 13, 3); r(2, 3, 12, 4, 1); r(4, 4, 8, 2, 0); r(3, 8, 10, 6, 0); r(6, 9, 4, 5, 2);
  } else if (t === "R") {
    const lit = e.relays.includes(e.area);
    r(4, 12, 8, 3, 3); r(6, 5, 4, 8, 2); r(5, 2, 6, 5, 3); r(6, 3, 4, 3, lit ? 0 : 2);
    if (lit && frame % 2) { r(2, 1, 2, 2, 2); r(12, 1, 2, 2, 2); }
  } else if (t === "C") {
    r(3, 3, 10, 10, 3); r(5, 1, 6, 14, 3); r(1, 5, 14, 6, 3);
    r(5, 5, 6, 6, e.core ? 0 : 1); r(7, 7, 2, 2, frame % 2 ? 0 : 2);
  } else if (t === "I" && !e.taken.includes(here)) {
    r(5, 6, 6, 7, 3); r(6, 7, 4, 5, frame % 2 ? 1 : 0); r(7, 4, 2, 2, 3);
  }
}

/** You, taken apart into pixels and put back together on the other side of the glass. */
function digitize(c: CanvasRenderingContext2D, p: number) {
  const w = COLS * T, h = ROWS * T;
  c.fillStyle = `rgba(2, 10, 24, ${p < 0.85 ? 1 : (1 - p) / 0.15})`;
  c.fillRect(0, 0, w, h);
  c.fillStyle = "rgba(34, 211, 238, 0.25)";
  for (let i = 0; i < 14; i++) c.fillRect(0, (i * 11 + p * 160) % h, w, 1);
  const pull = Math.max(0, 1 - p * 1.5);
  if (p >= 0.85) return;
  PEOPLE.hero.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ".") continue;
      const a = (x * 37 + y * 91) % 63, d = pull * (40 + ((x * 13 + y * 7) % 60));
      c.fillStyle = pull > 0.05 ? "#67e8f9" : TINT.hero[Number(row[x])];
      c.fillRect(Math.round(w / 2 - 24 + x * 4 + Math.cos(a) * d), Math.round(h / 2 - 28 + y * 4 + Math.sin(a) * d), 4, 4);
    }
  });
  c.fillStyle = "#67e8f9";
  c.font = "8px monospace";
  c.textAlign = "center";
  c.fillText("DIGITIZING...", w / 2, h - 10);
}

interface Props {
  explore: Explore;
  sparks: number;
  tea: number;
  sound: boolean;
  navi: Navi;
  naviArt?: string;
  onNavi: (change: (n: Navi) => Navi) => void;
  onChange: (e: Explore) => void;
  onWin: (sparks: number) => void;
  onTea: () => void;
  onFindTea: () => void;
  onSpendSparks: (n: number) => void;
  onBrew: () => void;
  onExit: () => void;
}

type Fighting = { battle: Battle; kind: "wild" | "relay" | "rival" | "legend" | "core"; id?: string };
const DIGITIZE = 2400;

export default function Overworld({ explore, sparks, tea, sound, navi, naviArt, onNavi, onChange, onWin, onTea, onFindTea, onSpendSparks, onBrew, onExit }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  // Bring the whole handheld on screen, arrows included.
  useEffect(() => { top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, []);
  const state = useRef(explore);
  state.current = explore;
  const trail = useRef({ x: explore.x, y: explore.y + (tileAt(explore.area, explore.x, explore.y + 1) === "." ? 1 : 0) });
  const born = useRef(performance.now());
  const from = useRef({ x: explore.x, y: explore.y, nx: trail.current.x, ny: trail.current.y, at: 0 });
  const held = useRef<number | undefined>(undefined);
  const busy = useRef(false);
  const [say, setSay] = useState(`You are pulled through the glass and rebuilt in light. ${AREAS[explore.area].arrive}`);
  const [fighting, setFighting] = useState<Fighting | null>(null);
  const [wipe, setWipe] = useState(false);
  const [panel, setPanel] = useState<"skins" | "log" | "shop" | "map" | null>(null);
  const night = isNight(new Date().getHours());
  busy.current = !!fighting;

  const save = (next: Explore) => { state.current = next; onChange(next); };

  const stopHold = () => { window.clearInterval(held.current); held.current = undefined; };

  const begin = (kind: Fighting["kind"], theirs: Mon[], opening: string, id?: string) => {
    stopHold();
    setPanel(null);
    // The screen flashes and closes before the fight, handheld style.
    busy.current = true;
    setWipe(true);
    window.setTimeout(() => setWipe(false), 900);
    setFighting({ kind, id, battle: startBattle([naviMon(navi, state.current.hp)], theirs, { wild: kind === "wild" || kind === "legend", opening }) });
    if (sound) { sfx("hit"); playMusic("battle"); }
  };

  const go = (dx: number, dy: number) => {
    if (busy.current || performance.now() - born.current < DIGITIZE) return;
    const e = state.current;
    const result = step(e, dx, dy, Math.random(), Math.random(), night);
    const ev = result.event;
    if (result.e !== e) {
      if (ev.kind === "area") { trail.current = { x: result.e.x, y: result.e.y }; from.current = { x: result.e.x, y: result.e.y, nx: result.e.x, ny: result.e.y, at: 0 }; }
      else {
        if (result.e.x !== e.x || result.e.y !== e.y) trail.current = { x: e.x, y: e.y };
        from.current = { x: e.x, y: e.y, nx: from.current.x, ny: from.current.y, at: performance.now() };
      }
      save(result.e);
    }
    if (ev.kind === "talk") { setSay(ev.text); stopHold(); }
    else if (ev.kind === "area") { const a = AREAS[result.e.area]; setSay(ev.first ? a.arrive : a.name.toUpperCase()); setPanel(null); if (ev.first) stopHold(); }
    else if (ev.kind === "chips") { if (ev.tea && tea < 3) { onFindTea(); setSay("A cache! A flask of warm tea."); } else setSay(ev.tea ? "A cache, but you cannot carry more tea." : "A cache! +2 sync chips."); if (sound) sfx("gain"); }
    else if (ev.kind === "mend") { setSay("The mender hums. Your Navi is whole, and you will wake here if things go wrong."); stopHold(); }
    else if (ev.kind === "shop") { setPanel("shop"); setSay("SHOPKEEP: Sparks in, goods out."); stopHold(); }
    else if (ev.kind === "wild") begin("wild", [makeMon(ev.species, ev.level)], `A wild ${ev.species} jumps out of the static!`);
    else if (ev.kind === "legend") begin("legend", [makeMon(ev.species, ev.level)], `The air goes still. ${ev.species} opens its eyes.`, ev.id);
    else if (ev.kind === "relay") { const k = rivalAt(ev.id); begin("relay", rivalTeam(k), `${k.title}: ${k.line}`, ev.id); }
    else if (ev.kind === "rival") { const k = rivalAt(ev.id); begin("rival", rivalTeam(k), `${k.title}: ${k.line}`, ev.id); }
    else if (ev.kind === "core") begin("core", rivalTeam(WARDEN), `${WARDEN.title}: ${WARDEN.line}`);
  };
  const goRef = useRef(go);
  goRef.current = go;

  const hold = (dx: number, dy: number) => {
    stopHold();
    goRef.current(dx, dy);
    if (!busy.current) held.current = window.setInterval(() => goRef.current(dx, dy), 190);
  };

  useEffect(() => {
    const keys: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const down = (e: KeyboardEvent) => {
      const m = keys[e.key];
      if (!m || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      goRef.current(...m);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("pointerup", stopHold);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("pointerup", stopHold); stopHold(); };
  }, []);

  useEffect(() => {
    if (sound && !fighting) playMusic("island");
    return () => { if (!fighting) stopMusic(); };
  }, [sound, fighting]);

  useEffect(() => {
    let raf = 0;
    const draw = (t: number) => {
      const c = canvas.current?.getContext("2d");
      if (c) {
        const e = state.current;
        const k = Math.min(1, (t - from.current.at) / 170);
        const jumped = Math.abs(e.x - from.current.x) + Math.abs(e.y - from.current.y) > 1;
        const mx = jumped ? e.x : from.current.x + (e.x - from.current.x) * k;
        const my = jumped ? e.y : from.current.y + (e.y - from.current.y) * k;
        const camX = Math.round(Math.max(0, Math.min(WIDTH - COLS, mx - (COLS - 1) / 2)) * T);
        const camY = Math.round(Math.max(0, Math.min(HEIGHT - ROWS, my - (ROWS - 1) / 2)) * T);
        const shades = SHADES[AREAS[e.area].theme];
        const frame = Math.floor(t / 450);
        for (let y = Math.floor(camY / T); y <= Math.floor(camY / T) + ROWS; y++) {
          for (let x = Math.floor(camX / T); x <= Math.floor(camX / T) + COLS; x++) {
            tile(c, tileAt(e.area, x, y), x * T - camX, y * T - camY, shades, x, y, e, frame);
          }
        }
        const step2 = k < 1 ? (k < 0.5 ? -1 : 0) : 0;
        const n = trail.current;
        const nx = jumped ? n.x : from.current.nx + (n.x - from.current.nx) * k;
        const ny = jumped ? n.y : from.current.ny + (n.y - from.current.ny) * k;
        if (n.x !== e.x || n.y !== e.y) sprite(c, "navi", Math.round(nx * T) - camX, Math.round(ny * T) - camY - 2, frame % 2 ? -1 : 0);
        sprite(c, "hero", Math.round(mx * T) - camX, Math.round(my * T) - camY - 2, step2);
        if (isNight(new Date().getHours())) {
          c.fillStyle = "rgba(24, 16, 72, 0.38)";
          c.fillRect(0, 0, COLS * T, ROWS * T);
        }
        const dive = (t - born.current) / DIGITIZE;
        if (dive < 1) digitize(c, Math.max(0, dive));
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const finish = (b: Battle) => {
    const f = fighting!;
    setFighting(null);
    let next: Explore = { ...state.current, hp: b.mine[0].hp };
    if (b.over === "lost") {
      const rest = next.rest;
      trail.current = { x: 7, y: 7 };
      save({ ...next, area: rest, x: 7, y: 7, hp: null });
      setSay(`Your screen goes white. You wake in ${AREAS[rest].name} with your Navi mended. Nothing is lost.`);
      return;
    }
    if (b.over === "fled") { save(next); setSay("You slipped away."); return; }
    const got = train(navi, lesson(b));
    const grew = got.notes.length ? ` ${got.notes.join(" ")}` : "";
    const taken = b.over === "caught" ? b.theirs[0].species : null;
    onNavi((n) => { const t = train(n, lesson(b)).navi; return taken ? capture(t, taken) : t; });
    if (taken) {
      if (f.kind === "legend" && f.id) next = { ...next, taken: [...next.taken, f.id] };
      setSay(navi.skins.includes(taken) ? `You already have the ${taken} skin.${grew}` : `SYNCED. Your Navi can now wear ${taken}.${grew}`);
    } else if (f.kind === "legend") {
      setSay(`It fades, and will gather again. Weaken it and SYNC it to keep it.${grew}`);
    } else if (f.kind === "relay" && f.id) {
      next = { ...next, relays: [...next.relays, f.id], chips: next.chips + 2 };
      setSay(`${AREAS[f.id].leader!.badge} badge! Relay ${next.relays.length}/${RELAYS} lit.${next.relays.length >= RELAYS ? " The Last Road is open." : ""}${grew}`);
    } else if (f.kind === "rival" && f.id) {
      next = { ...next, beaten: [...next.beaten, f.id], chips: next.chips + 1 };
      const story = f.id === "tower2:0" ? " Director Vex: The Core will open anyway. The static walls around Ember Town fall." : f.id === CHAMPION ? " Cache: ...You earned it. Go on. The Warden is waiting." : " +1 chip.";
      setSay(`You beat ${rivalAt(f.id).title}.${story}${grew}`);
    } else if (f.kind === "core") {
      next = { ...next, core: true };
      setSay(`The Core is yours, and the Syndicate's static dies with it. The Deep Net opens east of Bootstrap. Far beyond, an island floats in clean light.${grew}`);
    } else setSay(`You won.${grew}`);
    save(next);
    onWin(f.kind === "core" ? 12 : f.kind === "relay" || f.kind === "legend" ? 5 : f.kind === "rival" ? 3 : 1);
  };

  const pad: [string, string, number, number, string][] = [["Up", "▲", 0, -1, "col-start-2"], ["Left", "◀", -1, 0, "col-start-1 row-start-2"], ["Right", "▶", 1, 0, "col-start-3 row-start-2"], ["Down", "▼", 0, 1, "col-start-2 row-start-3"]];
  return (
    <div ref={top} className="scroll-mt-14 space-y-2">
      {wipe && <div className="gb-wipe fixed inset-0 z-[70]" aria-hidden="true" />}
      <div className="flex justify-between font-mono text-xs text-cyan-100">
        <span>{AREAS[explore.area].name.toUpperCase()} {night ? "☾" : "☀"}</span>
        <span>Lv{navi.level} {explore.hp ?? maxHp(navi)}hp · ◉ {explore.chips} · ✦ {sparks} · badges {explore.relays.length}/{RELAYS}</span>
      </div>
      {fighting ? (
        <MonBattle
          retro
          start={fighting.battle}
          art={(m, side) => (side === "mine" ? <NaviFigure skin={m.species} art={naviArt} pixel back /> : <PixelMon species={m.species} />)}
          chips={explore.chips}
          tea={tea}
          sound={sound}
          onSpend={(what) => (what === "tea" ? onTea() : save({ ...state.current, chips: state.current.chips - 1 }))}
          onEnd={finish}
        />
      ) : (
        <>
          <div className="rounded-lg border-4 border-slate-600 bg-black p-1">
            <canvas ref={canvas} width={COLS * T} height={ROWS * T} className="block w-full" style={{ imageRendering: "pixelated" }} aria-label="The digital world" role="img" />
          </div>
          <p className="min-h-[3.5rem] rounded border-4 border-double border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900" aria-live="polite">{say}</p>
          <div className="flex items-center justify-between gap-3">
            <div className="grid select-none grid-cols-3 gap-1" style={{ touchAction: "none" }}>
              {pad.map(([name, glyph, dx, dy, at]) => (
                <button
                  key={name}
                  aria-label={name}
                  onPointerDown={(ev) => { ev.preventDefault(); hold(dx, dy); }}
                  onKeyDown={(ev) => { if (ev.key === "Enter") goRef.current(dx, dy); }}
                  onPointerLeave={stopHold}
                  onContextMenu={(ev) => ev.preventDefault()}
                  className={`h-14 w-14 rounded-md bg-slate-700 text-lg text-slate-100 active:bg-slate-500 ${at}`}
                >
                  {glyph}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              {(["map", "skins", "log"] as const).map((p) => (
                <button key={p} className="rounded-full border border-cyan-600 px-4 py-2 text-xs text-cyan-100" aria-pressed={panel === p} onClick={() => setPanel((now) => (now === p ? null : p))}>
                  {p === "map" ? "Map" : p === "skins" ? `Skins ${navi.skins.length}` : `Log ${DEX.filter((d) => navi.skins.includes(d) || explore.met.includes(d)).length}/${DEX.length}`}
                </button>
              ))}
              <button className="rounded-full border border-amber-500 px-4 py-2 text-xs text-amber-100" onClick={onExit}>Back to the room</button>
            </div>
          </div>
          {panel === "map" && (
            <div className="space-y-1 rounded-lg border border-border p-2 text-xs">
              <p className="text-muted-foreground">Places found: {explore.visited.length}/{Object.keys(AREAS).length}. Fly to any town you have visited.</p>
              <div className="grid grid-cols-2 gap-1">
                {explore.visited.map((id) => {
                  const a = AREAS[id];
                  return (
                    <button key={id} disabled={!a.mender || id === explore.area} onClick={() => { trail.current = { x: 7, y: 7 }; from.current = { x: 7, y: 7, nx: 7, ny: 7, at: 0 }; save(fly(state.current, id)); setPanel(null); setSay(`You fly to ${a.name}.`); }}
                      className={`rounded border px-2 py-1 text-left disabled:opacity-60 ${id === explore.area ? "border-amber-400" : "border-border"}`}>
                      {a.name}{a.leader ? (explore.relays.includes(id) ? " ★" : " ☆") : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {panel === "skins" && <SkinPicker navi={navi} art={naviArt} onWear={(skin) => { onNavi((n) => wear(n, skin)); save({ ...state.current, hp: null }); setSay(`Your Navi changes into ${skin === "NAVI" ? "its original skin" : skin}.`); }} />}
          {panel === "log" && (
            <ul className="grid grid-cols-4 gap-2 rounded-lg border border-border p-2">
              {DEX.map((name) => {
                const got = navi.skins.includes(name);
                const met = got || explore.met.includes(name);
                return (
                  <li key={name} className="text-center font-mono text-[10px]" title={met ? SPECIES[name].kind : undefined}>
                    {met ? <PixelMon species={name} px={48} dark={!got} /> : <span className="mx-auto block h-12 w-12 text-2xl leading-[3rem] text-muted-foreground">?</span>}
                    <span className="block truncate">{met ? name : "???"}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {panel === "shop" && (
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-border p-2 text-xs">
              <button className="rounded border border-amber-500 py-2 disabled:opacity-40" disabled={sparks < 3} onClick={() => { onSpendSparks(3); save({ ...explore, chips: explore.chips + 2 }); }}>2 sync chips (✦3)</button>
              <button className="rounded border border-emerald-600 py-2 disabled:opacity-40" disabled={sparks < 2 || tea >= 3} onClick={onBrew}>Warm tea (✦2)</button>
              <button className="col-span-2 rounded border border-sky-500 py-2 disabled:opacity-40" disabled={sparks < 2 || explore.jam > 0} onClick={() => { onSpendSparks(2); save({ ...explore, jam: 60 }); setSay("Signal jammer on. Wild programs keep away for 60 steps."); }}>Signal jammer (✦2){explore.jam ? ` · ${explore.jam} steps left` : ""}</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
