import type { DecorId } from "@/lib/eraTwo";

const spread = (n: number, seed: number) => Array.from({ length: n }, (_, i) => ({ x: (i * 37 + seed * 13) % 100, y: (i * 53 + seed * 29) % 100, d: (i % 7) * 0.9 }));

/** Dust, glows and whatever your restorations have brought back to the room. */
export function RoomScenery({ restored, noise }: { restored: number; noise: number }) {
  return (
    <>
      <div className="fx fx-glow" style={{ left: "22%", top: "10%", width: "16%", height: "22%", background: "#22d3ee" }} />
      <div className="fx fx-glow" style={{ left: "12%", top: "60%", width: "10%", height: "16%", background: "#f59e0b" }} />
      {spread(12, 1).map((p, i) => <span key={i} className="fx fx-mote" style={{ left: `${20 + p.x * 0.6}%`, top: `${40 + p.y * 0.5}%`, animationDelay: `${p.d}s` }} />)}
      {restored >= 1 && Array.from({ length: 14 }, (_, i) => (
        <span key={i} className="fx fx-firefly" style={{ left: `${40 + i * 3.2}%`, top: `${4 + Math.sin(i) * 1.5}%`, animationDuration: "3s", animationDelay: `${i * 0.2}s` }} />
      ))}
      {restored >= 2 && <Plant x={70} y={52} />}
      {restored >= 3 && <div className="fx fx-glow" style={{ left: "38%", top: "44%", width: "25%", height: "32%", background: "#2dd4bf" }} />}
      {restored >= 4 && <div className="fx fx-glow" style={{ left: "40%", top: "0%", width: "14%", height: "20%", background: "#93c5fd" }} />}
      {restored >= 5 && <div className="fx fx-glow" style={{ left: "49%", top: "0%", width: "8%", height: "16%", background: "#f472b6" }} />}
      {restored >= 6 && spread(9, 4).map((p, i) => <span key={i} className="fx fx-firefly" style={{ left: `${15 + p.x * 0.7}%`, top: `${25 + p.y * 0.6}%`, animationDelay: `${p.d}s` }} />)}
      {restored >= 7 && <Cat x={81} y={43} />}
      {restored >= 8 && <div className="fx" style={{ inset: 0, background: "linear-gradient(200deg, rgba(251,191,36,0.22), transparent 60%)" }} />}
      {noise > 20 && <div className="fx static-reset" style={{ inset: 0, opacity: Math.min(0.35, (noise - 20) / 220) }} />}
    </>
  );
}

function Plant({ x, y }: { x: number; y: number }) {
  return (
    <svg className="fx" style={{ left: `${x}%`, top: `${y}%`, width: "5%" }} viewBox="0 0 40 50" aria-hidden="true">
      <path d="M12 34h16l-3 14H15z" fill="#9a5b34" />
      <path d="M20 36C4 30 6 12 10 10c8 4 11 14 10 26zM20 36c14-6 18-20 14-24-9 3-15 13-14 24zM20 36c-5-14-2-28 0-34 4 8 6 22 0 34z" fill="#3fa66a" />
    </svg>
  );
}

function Cat({ x, y }: { x: number; y: number }) {
  return (
    <svg className="fx" style={{ left: `${x}%`, top: `${y}%`, width: "6%" }} viewBox="0 0 60 36" aria-label="A sleeping cat">
      <ellipse cx="34" cy="24" rx="22" ry="11" fill="#d99a5b" />
      <circle cx="15" cy="22" r="10" fill="#e4ab6d" />
      <path d="M7 16l2-8 6 6zM17 13l7-5v9z" fill="#e4ab6d" />
      <path d="M10 22q3 2 6 0" stroke="#5b3a1e" strokeWidth="1.5" fill="none" />
      <path d="M54 22c6 4 0 12-12 11" stroke="#d99a5b" strokeWidth="5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export const PLAZA = [
  { x: 39, y: 47 }, { x: 55, y: 45 }, { x: 33, y: 60 }, { x: 66, y: 60 },
  { x: 38, y: 73 }, { x: 60, y: 72 }, { x: 52, y: 81 }, { x: 44, y: 40 },
];

export function DecorArt({ id }: { id: DecorId }) {
  return (
    <svg viewBox="0 0 40 50" className="w-full drop-shadow-[0_3px_2px_rgba(0,0,0,0.45)]" aria-hidden="true">
      <ellipse cx="20" cy="47" rx="14" ry="3" fill="rgba(0,0,0,0.25)" />
      {id === "lamp" && (<><rect x="18" y="16" width="4" height="30" fill="#475569" /><circle cx="20" cy="12" r="9" fill="#fde68a" stroke="#b45309" strokeWidth="2" /></>)}
      {id === "tree" && (<><rect x="17" y="30" width="6" height="16" fill="#7c5a3a" /><path d="M20 2l14 18-6 14H12L6 20z" fill="#67e8f9" stroke="#0e7490" strokeWidth="2" /><path d="M20 6v24" stroke="#ecfeff" strokeWidth="2" /></>)}
      {id === "banner" && (<><rect x="8" y="4" width="3" height="42" fill="#475569" /><path d="M11 6h24l-6 8 6 8H11z" fill="#f472b6" stroke="#9d174d" strokeWidth="1.5" /></>)}
      {id === "fountain" && (<><ellipse cx="20" cy="40" rx="17" ry="7" fill="#94a3b8" /><ellipse cx="20" cy="38" rx="13" ry="5" fill="#38bdf8" /><rect x="18" y="20" width="4" height="18" fill="#cbd5e1" /><path d="M20 20q-12 0-10 16M20 20q12 0 10 16" stroke="#7dd3fc" strokeWidth="2.5" fill="none" /></>)}
      {id === "statue" && (<><rect x="9" y="36" width="22" height="10" fill="#64748b" /><circle cx="20" cy="14" r="8" fill="#e2e8f0" /><path d="M11 36l3-15h12l3 15z" fill="#cbd5e1" /><circle cx="20" cy="14" r="3" fill="#22d3ee" /></>)}
    </svg>
  );
}

/** Clouds, sparkles, building glow that grows with level, and everything you placed. */
export function IslandScenery({ levels, spots, decor }: {
  levels: Record<string, number>;
  spots: Record<string, { x: number; y: number }>;
  decor: Record<string, DecorId>;
}) {
  return (
    <>
      {[6, 30].map((top, i) => <span key={top} className="fx fx-cloud" style={{ top: `${top}%`, left: 0, animationDelay: `${-i * 17}s` }} />)}
      {spread(14, 2).map((p, i) => <span key={i} className="fx fx-mote" style={{ left: `${p.x}%`, top: `${30 + p.y * 0.65}%`, animationDelay: `${p.d}s` }} />)}
      {Object.entries(spots).map(([id, at]) => {
        const level = levels[id] ?? 1;
        if (level < 2) return null;
        return (
          <div key={id}>
            <div className="fx fx-glow" style={{ left: `${at.x - 3 - level}%`, top: `${at.y - 5 - level * 1.5}%`, width: `${6 + level * 2}%`, height: `${10 + level * 3}%`, background: "#fde68a" }} />
            <span className="fx text-[10px] text-amber-200 drop-shadow-[0_1px_1px_#000]" style={{ left: `${at.x}%`, top: `${at.y + 4}%`, transform: "translateX(-50%)", zIndex: 1900 }}>
              {"★".repeat(level - 1)}
            </span>
          </div>
        );
      })}
      {Object.entries(decor).map(([slot, id]) => {
        const at = PLAZA[Number(slot)];
        return (
          <div key={`${slot}-${id}`} className="fx fx-pop" style={{ left: `${at.x}%`, top: `${at.y}%`, width: "7%", transform: "translate(-50%, -100%)", zIndex: Math.round(at.y * 10) }}>
            <DecorArt id={id} />
          </div>
        );
      })}
    </>
  );
}
