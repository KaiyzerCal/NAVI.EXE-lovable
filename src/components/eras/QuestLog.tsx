import { useState } from "react";
import { Link } from "react-router-dom";
import { useAppData } from "@/contexts/AppDataContext";
import { usePaywall } from "@/hooks/usePaywall";
import type { QuestType } from "@/hooks/useQuests";

const KINDS: [QuestType, number][] = [["Daily", 25], ["Side", 50], ["Main", 100]];

/** Your real quests, logged and finished without leaving the era. */
export default function QuestLog({ onFinish }: { onFinish?: () => void }) {
  const { quests, questsLoading, createQuest, toggleQuest } = useAppData();
  const paywall = usePaywall();
  const [name, setName] = useState("");
  const [kind, setKind] = useState(0);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const open = quests.filter((q) => !q.completed);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    if (!paywall.canCreateQuest(open.filter((q) => q.source !== "navi_daily").length)) return setNote("Your quest log is full on this plan.");
    const [type, xp] = KINDS[kind];
    setBusy("add");
    const made = await createQuest({ name, type, total: 1, xp_reward: xp });
    setBusy("");
    setNote("");
    if (made) setName("");
  };

  return (
    <div className="rounded-lg border-2 border-cyan-700/70 bg-slate-950/90 p-3 font-mono space-y-2">
      <div className="flex justify-between text-xs text-cyan-100">
        <b>QUEST LOG</b>
        <Link to="/quests" className="text-primary">All quests</Link>
      </div>
      <ul className="max-h-56 space-y-1 overflow-y-auto">
        {!questsLoading && open.length === 0 && <li className="text-xs text-muted-foreground">Nothing open. Log what you are about to do.</li>}
        {open.map((q) => (
          <li key={q.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">☐ {q.name}</span>
            <button
              className="shrink-0 rounded border border-amber-400 px-2 py-1 text-xs text-amber-100 disabled:opacity-40"
              disabled={!!busy}
              onClick={async () => { setBusy(q.id); await toggleQuest(q.id); setBusy(""); onFinish?.(); }}
            >
              Done +{q.xp_reward}
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="New quest"
          placeholder="New quest"
          maxLength={120}
          className="flex-1 min-w-0 rounded border border-cyan-900 bg-black px-2 py-2 text-sm text-cyan-100 outline-none focus:border-cyan-400"
        />
        <button type="button" aria-label="Quest size" className="rounded border border-border px-2 text-xs" onClick={() => setKind((k) => (k + 1) % KINDS.length)}>
          {KINDS[kind][0]}
        </button>
        <button type="submit" disabled={!!busy} className="rounded border border-cyan-700 px-3 text-sm text-cyan-100">Log</button>
      </form>
      {note && <p className="text-xs text-amber-200">{note}</p>}
    </div>
  );
}
