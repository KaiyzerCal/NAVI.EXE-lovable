import { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import { playMusic, sfx, stopMusic } from "@/components/eras/chiptune";
import { current } from "@/lib/tactics";
import IslandScene, { FORGE_COST, Hud } from "./IslandScene";

/** A sample of the new Era 2: one island to walk, one building to raise, one battle. Nothing is saved. */
export default function EraTwoSlice() {
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<IslandScene | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [sound, setSound] = useState(false);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    const island = new IslandScene(setHud, (kind) => soundRef.current && sfx(kind));
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: box.current!,
      transparent: true,
      scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
      scene: island,
    });
    scene.current = island;
    // Lets a local test drive the game.
    if (import.meta.env.DEV) Object.assign(window, { __island: island });
    return () => {
      scene.current = null;
      game.destroy(true);
    };
  }, []);

  const battle = hud?.battle ?? null;
  useEffect(() => {
    if (sound) playMusic(battle ? "battle" : "island");
    return stopMusic;
  }, [sound, !!battle]); // eslint-disable-line react-hooks/exhaustive-deps

  const me = battle ? current(battle) : null;
  const mine = !!me && me.side === "mine" && !battle!.over;
  const cost = hud ? FORGE_COST[hud.forge] : 0;

  return (
    <div className="space-y-2 select-none">
      <div className="flex items-center gap-2 font-mono text-xs">
        <span className="rounded-full border-2 border-cyan-400 bg-slate-950 px-3 py-1 text-cyan-100">◆ {hud?.crystals ?? 0}</span>
        <span className="rounded-full border-2 border-amber-400 bg-slate-950 px-3 py-1 text-amber-100">Forge {hud?.forge ?? 1}</span>
        <button className="ml-auto rounded-full border border-border px-3 py-1 text-muted-foreground" aria-pressed={sound} onClick={() => setSound((s) => !s)}>
          Sound {sound ? "on" : "off"}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl border-4 border-amber-200/80 bg-gradient-to-b from-sky-300 via-sky-400 to-indigo-500 shadow-xl">
        <div ref={box} className="h-[62vh] min-h-[380px] w-full touch-none" aria-label="Your island" />
        {battle && (
          <div className="pointer-events-none absolute left-2 right-2 top-2 flex flex-wrap justify-center gap-1">
            {battle.units.map((u) => (
              <span key={u.id} className={`rounded-md border-2 px-1.5 text-[10px] font-bold ${u.hp <= 0 ? "opacity-30" : ""} ${u.id === me?.id ? "border-amber-300 bg-amber-500 text-slate-950" : u.side === "mine" ? "border-emerald-300 bg-slate-900/85 text-emerald-100" : "border-rose-400 bg-slate-900/85 text-rose-100"}`}>
                {u.name} {u.hp}
              </span>
            ))}
          </div>
        )}
      </div>

      <p className="min-h-[1.25rem] text-center text-sm font-medium text-foreground" aria-live="polite">{hud?.note}</p>

      {mine && (
        <div className="space-y-2 rounded-xl border-2 border-cyan-500/70 bg-slate-950/90 p-2">
          <div className="flex justify-center gap-4 font-mono text-xs">
            <span className="text-sky-300">AP {me.ap}</span>
            <span className="text-emerald-300">MP {me.mp}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {me.abilities.map((a) => (
              <button
                key={a.id}
                disabled={me.ap < a.ap || hud!.busy}
                aria-pressed={hud!.ability === a.id}
                onClick={() => scene.current?.selectAbility(a.id)}
                className={`rounded-lg border-2 py-2 text-xs font-bold disabled:opacity-40 ${hud!.ability === a.id ? "border-amber-300 bg-amber-500 text-slate-950" : "border-cyan-600 text-cyan-100"}`}
              >
                {a.name}
                <span className="block text-[10px] font-normal opacity-80">{a.ap} AP · range {a.max}</span>
              </button>
            ))}
            <button className="rounded-lg border-2 border-border py-2 text-xs text-muted-foreground" disabled={hud!.busy} onClick={() => scene.current?.passTurn()}>
              End turn
            </button>
          </div>
        </div>
      )}

      {hud?.atForge && !battle && (
        <div className="space-y-2 rounded-xl border-2 border-amber-400/80 bg-slate-950/90 p-3">
          <p className="text-sm font-bold text-amber-100">Forge · level {hud.forge}</p>
          {cost ? (
            <button className="w-full rounded-lg border-2 border-amber-400 py-2 text-sm font-bold text-amber-100 disabled:opacity-40" disabled={hud.crystals < cost || hud.busy} onClick={() => scene.current?.upgradeForge()}>
              Upgrade ◆{cost}
            </button>
          ) : (
            <p className="text-xs text-amber-200">Top level for this sample.</p>
          )}
        </div>
      )}
      <p className="text-center text-[11px] text-muted-foreground">Sample only. Nothing here is saved to your account.</p>
    </div>
  );
}
