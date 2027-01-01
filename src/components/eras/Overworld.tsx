import { useEffect, useRef, useState } from "react";
import { newSave, startFight, Fight } from "@/lib/eraTwo";
import { Explore, HOME, MAP, program, PROGRAMS, step, sync, tileAt, TALK, WIDTH, zoneAt, key } from "@/lib/eraOneMap";
import FightView from "./FightView";
import { playMusic, sfx, stopMusic } from "./chiptune";

const T = 16;
const COLS = 11;
const ROWS = 9;

// Four shades per region, the way the old handhelds tinted each place.
const SHADES = {
  1: ["#e8f8e0", "#a8d8a0", "#487860", "#102028"],
  2: ["#f0e8f8", "#c0a8e0", "#6850a0", "#181030"],
  3: ["#f8e8e0", "#e8a898", "#984860", "#280818"],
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
    const roof = tileAt(x, y - 1) !== "H";
    if (roof) { r(0, 3, T, 13, 2); r(0, 3, T, 2, 3); for (let gx = 1; gx < T; gx += 5) r(gx, 8, 3, 1, 1); }
    else { r(0, 0, T, T, 1); r(0, 14, T, 2, 3); r(4, 4, 7, 6, 3); r(5, 5, 5, 4, 0); }
  } else if (t === "D") {
    r(0, 0, T, T, 1); r(3, 2, 10, 14, 3); r(5, 4, 6, 12, 2); r(9, 10, 1, 2, 0);
  } else if (TALK[t]) {
    if (TALK[t].startsWith("SIGN")) { r(2, 3, 12, 8, 3); r(3, 4, 10, 6, 1); r(5, 6, 6, 1, 3); r(7, 11, 2, 4, 3); }
    else sprite(c, "kid", px, py, 0);
  } else if (t === "R") {
    const lit = e.relays.includes(key(x, y));
    r(4, 12, 8, 3, 3); r(6, 5, 4, 8, 2); r(5, 2, 6, 5, 3); r(6, 3, 4, 3, lit ? 0 : 2);
    if (lit && frame % 2) { r(2, 1, 2, 2, 2); r(12, 1, 2, 2, 2); }
  } else if (t === "G") {
    if (e.relays.length < 3) { r(0, 2, T, 12, 3); for (let gx = 2; gx < T; gx += 4) r(gx, 3, 2, 10, 1); }
  } else if (t === "C") {
    r(3, 3, 10, 10, 3); r(5, 1, 6, 14, 3); r(1, 5, 14, 6, 3);
    r(5, 5, 6, 6, e.core ? 0 : 1); r(7, 7, 2, 2, frame % 2 ? 0 : 2);
  } else if (t === "I" && !e.taken.includes(key(x, y))) {
    r(5, 6, 6, 7, 3); r(6, 7, 4, 5, frame % 2 ? 1 : 0); r(7, 4, 2, 2, 3);
  }
}

interface Props {
  explore: Explore;
  sparks: number;
  tea: number;
  sound: boolean;
  naviArt?: string;
  art?: Record<string, string> | null;
  onChange: (e: Explore) => void;
  onWin: (sparks: number) => void;
  onTea: () => void;
  onExit: () => void;
}

type Battle = { fight: Fight; kind: "wild" | "relay" | "core"; name: string; id?: string; synced?: boolean };

export default function Overworld({ explore, sparks, tea, sound, naviArt, art, onChange, onWin, onTea, onExit }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  // Bring the whole handheld on screen, arrows included.
  useEffect(() => { top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, []);
  const state = useRef(explore);
  state.current = explore;
  const trail = useRef({ x: explore.x, y: explore.y + (tileAt(explore.x, explore.y + 1) === "." ? 1 : 0) });
  const from = useRef({ x: explore.x, y: explore.y, nx: trail.current.x, ny: trail.current.y, at: 0 });
  const held = useRef<number | undefined>(undefined);
  const busy = useRef(false);
  const [say, setSay] = useState("You are inside. Walk with the arrows. Static grass hides programs.");
  const [battle, setBattle] = useState<Battle | null>(null);
  const [log, setLog] = useState(false);
  busy.current = !!battle;

  const stopHold = () => { window.clearInterval(held.current); held.current = undefined; };

  const encounter = (kind: Battle["kind"], name: string, id?: string) => {
    stopHold();
    const p = program(name);
    const strength = newSave(0);
    const tier = kind === "core" ? 5 : kind === "relay" ? p.zone + 1 : p.zone;
    strength.levels = { mine: 1, forge: kind === "core" ? 4 : 1 + state.current.relays.length, dome: 1 + state.current.relays.length, gate: 5 };
    const level = 3 + state.current.caught.length;
    const f = startFight(strength, level, tier, 0);
    const line = kind === "wild" ? `A wild ${name} jumps out of the static!` : kind === "relay" ? `${name} is coiled around the relay!` : "THE WARDEN of this universe wakes.";
    setBattle({ fight: { ...f, rogue: name, line }, kind, name, id });
    if (sound) { sfx("hit"); playMusic("battle"); }
  };

  const go = (dx: number, dy: number) => {
    if (busy.current) return;
    const e = state.current;
    const result = step(e, dx, dy, Math.random(), Math.random());
    const ev = result.event;
    if (result.e !== e) {
      if (ev.kind === "home") trail.current = { x: HOME.x, y: HOME.y };
      else if (result.e.x !== e.x || result.e.y !== e.y) trail.current = { x: e.x, y: e.y };
      from.current = { x: e.x, y: e.y, nx: from.current.x, ny: from.current.y, at: performance.now() };
      state.current = result.e;
      onChange(result.e);
    }
    if (ev.kind === "talk") { setSay(ev.text); stopHold(); }
    else if (ev.kind === "chips") { setSay("A cache! +2 sync chips."); if (sound) sfx("gain"); }
    else if (ev.kind === "home") { setSay("Your address in here. Step out of the computer any time."); stopHold(); }
    else if (ev.kind === "wild") encounter("wild", ev.name);
    else if (ev.kind === "relay") encounter("relay", ev.name, ev.id);
    else if (ev.kind === "core") encounter("core", "EMBERWISP");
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
    if (sound && !battle) playMusic("island");
    return () => { if (!battle) stopMusic(); };
  }, [sound, battle]);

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
        const camY = Math.round(Math.max(0, Math.min(MAP.length - ROWS, my - (ROWS - 1) / 2)) * T);
        const shades = SHADES[zoneAt(e.y)];
        const frame = Math.floor(t / 450);
        for (let y = Math.floor(camY / T); y <= Math.floor(camY / T) + ROWS; y++) {
          for (let x = Math.floor(camX / T); x <= Math.floor(camX / T) + COLS; x++) {
            tile(c, tileAt(x, y), x * T - camX, y * T - camY, shades, x, y, e, frame);
          }
        }
        const step2 = k < 1 ? (k < 0.5 ? -1 : 0) : 0;
        const n = trail.current;
        const nx = jumped ? n.x : from.current.nx + (n.x - from.current.nx) * k;
        const ny = jumped ? n.y : from.current.ny + (n.y - from.current.ny) * k;
        if (n.x !== e.x || n.y !== e.y) sprite(c, "navi", Math.round(nx * T) - camX, Math.round(ny * T) - camY - 2, frame % 2 ? -1 : 0);
        sprite(c, "hero", Math.round(mx * T) - camX, Math.round(my * T) - camY - 2, step2);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const finish = (f: Fight) => {
    const b = battle!;
    setBattle(null);
    const e = state.current;
    if (f.over !== "won") {
      // Losing sends you home, as it should.
      trail.current = { x: HOME.x, y: HOME.y };
      state.current = { ...e, ...HOME };
      onChange(state.current);
      setSay("Your screen goes white. You wake up at your address. Nothing is lost.");
      return;
    }
    let next = e;
    if (b.synced) {
      next = { ...next, caught: next.caught.includes(b.name) ? next.caught : [...next.caught, b.name] };
      setSay(`${b.name} joined you! It can help in fights now.`);
    }
    if (b.kind === "relay" && b.id) {
      next = { ...next, relays: [...next.relays, b.id] };
      setSay(`Relay lit. ${next.relays.length}/3.${next.relays.length >= 3 ? " Far north, the Core Gate opens." : ""}`);
    }
    if (b.kind === "core") {
      next = { ...next, core: true };
      setSay("The Core is yours. Far beyond it you see an island in clean light. That is where the next world begins.");
    }
    if (b.kind === "wild" && !b.synced) setSay(`${b.name} calms down. +1 spark.`);
    if (next !== e) { state.current = next; onChange(next); }
    onWin(b.kind === "core" ? 10 : b.kind === "relay" ? 4 : 1);
  };

  const trySync = (f: Fight): Fight => {
    onChange({ ...state.current, chips: state.current.chips - 1 });
    state.current = { ...state.current, chips: state.current.chips - 1 };
    const next = sync(f, Math.random());
    if (next.over === "won") setBattle((b) => (b ? { ...b, synced: true } : b));
    return next;
  };

  const pad: [string, string, number, number, string][] = [["Up", "▲", 0, -1, "col-start-2"], ["Left", "◀", -1, 0, "col-start-1 row-start-2"], ["Right", "▶", 1, 0, "col-start-3 row-start-2"], ["Down", "▼", 0, 1, "col-start-2 row-start-3"]];
  const foe = battle && program(battle.name);

  return (
    <div ref={top} className="scroll-mt-14 space-y-2">
      <div className="flex justify-between font-mono text-xs text-cyan-100">
        <span>INSIDE THE COMPUTER</span>
        <span>◉ {explore.chips} chips · ✦ {sparks} · relays {explore.relays.length}/3</span>
      </div>
      {battle && foe ? (
        <FightView
          key={battle.name + battle.kind}
          retro
          start={battle.fight}
          partners={explore.caught}
          naviArt={naviArt}
          foeArt={art?.[`foe${foe.art}.webp`]}
          foeHue={foe.hue}
          sound={sound}
          tea={tea}
          onTea={onTea}
          chips={battle.kind === "wild" && !explore.caught.includes(battle.name) ? explore.chips : 0}
          onSync={trySync}
          winLabel={battle.kind === "relay" ? "Light the relay" : battle.kind === "core" ? "Take the Core" : "Continue"}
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
              <button className="rounded-full border border-cyan-600 px-4 py-3 text-xs text-cyan-100" aria-pressed={log} onClick={() => setLog((l) => !l)}>
                Program log {explore.caught.length}/{PROGRAMS.length}
              </button>
              <button className="rounded-full border border-amber-500 px-4 py-3 text-xs text-amber-100" onClick={onExit}>Back to the room</button>
            </div>
          </div>
          {log && (
            <ul className="grid grid-cols-4 gap-2 rounded-lg border border-border p-2">
              {PROGRAMS.map((p) => {
                const got = explore.caught.includes(p.name);
                const met = got || explore.met.includes(p.name);
                const src = art?.[`foe${p.art}.webp`];
                return (
                  <li key={p.name} className="text-center font-mono text-[10px]">
                    {met && src ? <img src={src} alt="" className="mx-auto h-12 w-12 object-contain" style={{ filter: `hue-rotate(${p.hue}deg)${got ? "" : " brightness(0.35)"}` }} /> : <span className="mx-auto block h-12 w-12 text-2xl leading-[3rem] text-muted-foreground">?</span>}
                    {met ? p.name : "???"}{got && " ★"}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
