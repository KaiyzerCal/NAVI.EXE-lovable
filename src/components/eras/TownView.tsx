import { useEffect, useRef, useState } from "react";
import { Building, GRID, hallLevel, onLand, size, Town } from "@/lib/town";
import type { TownScene, TownState } from "./townGame";

interface Props {
  town: Town;
  partners: string[];
  /** Tiles glow when you are placing or moving something. */
  placing: boolean;
  selected: number | null;
  raiding: boolean;
  onTile: (x: number, y: number) => void;
  onBuilding: (b: Building) => void;
  onTalk: (who: string | null) => void;
  navi: React.ReactNode;
  /** Fill the whole play screen instead of sitting in the page. */
  fill?: boolean;
}

export default function TownView({ town, partners, placing, selected, raiding, onTile, onBuilding, onTalk, navi, fill = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const pet = useRef<HTMLDivElement>(null);
  const scene = useRef<TownScene | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const state: TownState = { town, partners, placing, selected, raiding };
  const latest = useRef(state);
  latest.current = state;
  const hooks = useRef({ onTile, onBuilding, onTalk });
  hooks.current = { onTile, onBuilding, onTalk };

  // The engine is only downloaded when someone opens the island.
  useEffect(() => {
    let game: { destroy: (removeCanvas: boolean) => void } | null = null;
    let gone = false;
    import("./townGame").then(({ TownScene, startTownGame }) => {
      if (gone || !box.current) return;
      const next = new TownScene(latest.current, {
        tile: (x, y) => hooks.current.onTile(x, y),
        building: (b) => hooks.current.onBuilding(b),
        talk: (who) => hooks.current.onTalk(who === "you" ? null : who),
        navi: (x, y, scale, facing) => {
          if (pet.current) pet.current.style.transform = `translate(${x}px, ${y}px) scale(${(scale * facing) / 1.35}, ${scale / 1.35})`;
        },
        ready: () => setStatus("ready"),
      });
      scene.current = next;
      game = startTownGame(box.current, next);
    }).catch(() => setStatus("failed"));
    return () => { gone = true; scene.current = null; game?.destroy(true); };
  }, []);

  useEffect(() => { scene.current?.apply(latest.current); }, [town, partners.join(), placing, selected, raiding]); // eslint-disable-line react-hooks/exhaustive-deps

  const open: [number, number][] = [];
  if (placing) {
    const hall = hallLevel(town);
    for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) {
      const used = town.built.some((b) => b.kind !== "road" && x >= b.x && y >= b.y && x < b.x + size(b.kind) && y < b.y + size(b.kind));
      if (onLand(hall, x, y) && !used) open.push([x, y]);
    }
  }

  return (
    <div className={`overflow-hidden bg-gradient-to-b from-sky-500 via-sky-700 to-indigo-950 ${fill ? "absolute inset-0" : "relative rounded-xl border-2 border-cyan-600/60"}`}>
      <div ref={box} className={`touch-none ${fill ? "h-full w-full" : "h-[62vh] min-h-[340px]"}`} aria-label="Your town" data-status={status} />
      <div ref={pet} className="pointer-events-none absolute left-0 top-0 h-0 w-0" style={{ visibility: status === "ready" ? "visible" : "hidden" }}>
        <div className="absolute -left-12 -top-24 h-24 w-24">
          <div className="fx-bob flex h-full w-full items-end justify-center">{navi}</div>
        </div>
      </div>
      {status !== "ready" && <p className="absolute inset-0 flex items-center justify-center font-mono text-sm text-white" role="status">{status === "failed" ? "The island did not load. Refresh to try again." : "Sailing to your island…"}</p>}
      {/* The same places, for keyboards and screen readers. */}
      <ul className="sr-only">
        {town.built.filter((b) => b.kind !== "road").map((b) => (
          <li key={b.id}><button aria-label={`${b.kind} level ${b.level}`} onClick={() => (placing ? onTile(b.x, b.y) : onBuilding(b))}>{b.kind}</button></li>
        ))}
        {open.map(([x, y]) => <li key={`${x},${y}`}><button data-tile={`${x},${y}`} onClick={() => onTile(x, y)}>Tile {x}, {y}</button></li>)}
      </ul>
      <div className={`absolute right-2 flex flex-col gap-1 ${fill ? "top-28" : "top-2"}`}>
        <button className="h-8 w-8 rounded bg-slate-950/80 text-lg text-cyan-100" aria-label="Zoom in" onClick={() => scene.current?.zoomBy(1.2)}>+</button>
        <button className="h-8 w-8 rounded bg-slate-950/80 text-lg text-cyan-100" aria-label="Zoom out" onClick={() => scene.current?.zoomBy(0.83)}>−</button>
      </div>
      {!fill && <p className="pointer-events-none absolute bottom-1 left-2 font-mono text-[10px] text-white/80">Tap to walk · drag to look · pinch to zoom</p>}
    </div>
  );
}
