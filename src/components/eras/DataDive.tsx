import { useState } from "react";
import { useAppData } from "@/contexts/AppDataContext";

/** Your open quests as damaged blocks of data. Finish one for real and it lights up again. */
export default function DataDive({ onClear, onExit }: { onClear: () => void; onExit: () => void }) {
  const { quests, questsLoading, toggleQuest } = useAppData();
  // The blocks you went in for stay on screen once restored.
  const [sector] = useState(() => quests.filter((q) => !q.completed).slice(0, 8).map((q) => ({ id: q.id, name: q.name })));
  const [busy, setBusy] = useState("");
  const done = new Set(quests.filter((q) => q.completed).map((q) => q.id));
  const restored = sector.filter((s) => done.has(s.id)).length;

  return (
    <div className="era-dive space-y-3 rounded-3xl p-3" role="dialog" aria-label="Data dive">
      <div className="flex items-center justify-between font-mono text-sm text-cyan-50">
        <b>DATA DIVE</b>
        <span>{restored}/{sector.length} restored</span>
        <button className="rounded-full border border-cyan-300/70 px-3 py-1 text-xs" onClick={onExit}>Surface</button>
      </div>
      {!questsLoading && sector.length === 0 && <p className="text-sm text-cyan-100">This sector is clean. Log a quest and dive again.</p>}
      <div className="grid grid-cols-2 gap-3">
        {sector.map((s, i) => {
          const clean = done.has(s.id);
          return (
            <button key={s.id} disabled={clean || !!busy} style={{ animationDelay: `${-i * 0.7}s` }}
              onClick={async () => {
                if (!window.confirm(`Did you finish "${s.name}" for real?`)) return;
                setBusy(s.id); await toggleQuest(s.id); setBusy(""); onClear();
              }}
              className={`fx-bob min-h-[5.5rem] rounded-xl border-2 p-2 text-sm ${clean ? "border-emerald-300 bg-emerald-400/30 text-emerald-50" : "era-corrupt border-fuchsia-400 text-fuchsia-50"}`}>
              <span className="block text-xs">{clean ? "◇ RESTORED" : busy === s.id ? "REPAIRING…" : "◆ CORRUPTED"}</span>
              {s.name}
            </button>
          );
        })}
      </div>
      {sector.length > 0 && restored === sector.length && <p className="text-center text-sm font-bold text-amber-200">Sector restored. The light holds.</p>}
    </div>
  );
}
