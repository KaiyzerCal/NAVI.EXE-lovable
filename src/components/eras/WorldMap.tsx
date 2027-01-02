import { useState } from "react";
import { HOME, LANDS, MAX_OUTPOST, outpost, price, settled, trade, whyNot } from "@/lib/world";
import { hallLevel, landSize, Town, Wallet } from "@/lib/town";

const place = (id: string) => LANDS.find((l) => l.id === id) ?? { x: 50, y: 88 };

function Isle({ color, level, home }: { color: string; level: number; home?: boolean }) {
  return (
    <g>
      <ellipse cy={3} rx={home ? 11 : 8} ry={home ? 6 : 4.5} fill="#1e3a8a" opacity={0.5} />
      <ellipse rx={home ? 11 : 8} ry={home ? 6 : 4.5} fill={color} stroke="#2b1a12" strokeWidth={0.5} />
      {/* Each outpost level adds a house; your own island has the hall. */}
      {home && <g><rect x={-2.5} y={-7} width={5} height={6} fill="#e0e7ff" stroke="#2b1a12" strokeWidth={0.4} /><path d="M-3.5 -7 L0 -11 L3.5 -7 Z" fill="#3b82f6" /></g>}
      {Array.from({ length: level }, (_, i) => (
        <g key={i} transform={`translate(${[-4, 3, 0][i]} ${[0, -1, 1.5][i]})`}><rect x={-1.5} y={-3} width={3} height={3} fill="#fff7ed" stroke="#2b1a12" strokeWidth={0.3} /><path d="M-2.2 -3 L0 -5.5 L2.2 -3 Z" fill="#ef4444" /></g>
      ))}
    </g>
  );
}

/** The sea around your island. Tap a land to settle it or make its outpost bigger. */
export default function WorldMap({ town, wallet, onSettle, onExit }: { town: Town; wallet: Wallet; onSettle: (id: string) => void; onExit: () => void }) {
  const [pick, setPick] = useState(LANDS[0].id);
  const chosen = LANDS.find((l) => l.id === pick)!;
  const level = outpost(town, pick);
  const why = whyNot(town, wallet, pick);
  const cost = price(town, pick);
  const hall = hallLevel(town);
  return (
    <div className="space-y-2" role="dialog" aria-label="World map">
      <div className="flex items-center justify-between text-sm text-cyan-50">
        <b>YOUR WORLD · {settled(town)}/{LANDS.length} lands</b>
        <button className="rounded-full border border-cyan-300/70 px-3 py-1 text-xs" onClick={onExit}>Back to the island</button>
      </div>
      <p className="text-xs text-cyan-100">◆ {wallet.crystals} · ✧ {wallet.essence} · outposts send ◆{trade(town)}/hr · home island {landSize(hall)}×{landSize(hall)}</p>
      <svg viewBox="0 0 100 100" className="block w-full rounded-2xl border-2 border-indigo-300/70" style={{ background: "radial-gradient(circle at 50% 80%, #2563eb, #172554 75%)" }}>
        {LANDS.map((l) => { const a = place(l.from); return <line key={l.id} x1={a.x} y1={a.y} x2={l.x} y2={l.y} stroke="#bfdbfe" strokeWidth={0.6} strokeDasharray="2 2" opacity={outpost(town, l.id) ? 0.9 : 0.3} />; })}
        <g transform={`translate(${place(HOME).x} ${place(HOME).y})`}><Isle color="#6fc25c" level={0} home /><text y={10.5} textAnchor="middle" fontSize={3.4} fill="#fff">Home · Hall {hall}</text></g>
        {LANDS.map((l) => {
          const n = outpost(town, l.id);
          // Lands you cannot reach yet are lost in the mist.
          const hidden = !n && l.from !== HOME && !outpost(town, l.from);
          return (
            <g key={l.id} transform={`translate(${l.x} ${l.y})`} onClick={() => setPick(l.id)} role="button" aria-label={hidden ? "Unknown land" : l.name} className="cursor-pointer">
              <circle r={10} fill="transparent" />
              {pick === l.id && <ellipse rx={11} ry={7} fill="none" stroke="#fcd34d" strokeWidth={0.9} />}
              <g opacity={hidden ? 0.35 : n ? 1 : 0.7}><Isle color={hidden ? "#94a3b8" : l.color} level={n} /></g>
              <text y={9} textAnchor="middle" fontSize={3.2} fill="#fff">{hidden ? "???" : l.name}</text>
            </g>
          );
        })}
      </svg>
      <div className="era-glass space-y-1 rounded-2xl p-3 text-sm">
        <p className="flex justify-between"><b className="text-amber-100">{chosen.name}</b><span>{"★".repeat(level)}{"☆".repeat(MAX_OUTPOST - level)}</span></p>
        <p className="text-xs text-muted-foreground">{chosen.about} Each level sends ◆{chosen.yields} an hour.</p>
        <button disabled={!!why} onClick={() => onSettle(pick)} className="w-full rounded-xl border-b-4 border-emerald-900 bg-emerald-600 py-2 font-bold text-white disabled:opacity-40">
          {level >= MAX_OUTPOST ? "Fully grown" : `${level ? "Grow the outpost" : "Settle this land"} (◆${cost.crystals} ✧${cost.essence})`}
        </button>
        {why && level < MAX_OUTPOST && <p className="text-xs text-amber-200">{why}</p>}
      </div>
    </div>
  );
}
