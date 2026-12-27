import { useCallback, useEffect, useState } from "react";
import { Crown } from "lucide-react";
import HudCard from "@/components/HudCard";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAppData } from "@/contexts/AppDataContext";
import { toast } from "@/hooks/use-toast";

const db = supabase as any;
const RANKS = ["E", "D", "C", "B", "A", "S"];

type Status = {
  passed: number; next: number; level: number; level_needed: number; need_quests: number; need_days: number; reward: number;
  active: null | { boss: string; ends_at: string; quests: number; days: number; boss_done: boolean };
};

/** A week-long challenge built from your own quests, to earn the next rank. */
export default function RankTrial() {
  const { quests } = useAppData();
  const [s, setS] = useState<Status | null>(null);
  const [boss, setBoss] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await db.rpc("trial_status");
    setS(data?.next ? data : null);
  }, []);
  useEffect(() => { load(); }, [load, quests]);

  const run = async (fn: string, args: object, done: string) => {
    setBusy(true);
    const { error } = await db.rpc(fn, args);
    setBusy(false);
    if (error) return toast({ title: "Not yet", description: error.message, variant: "destructive" });
    toast({ title: done });
    load();
  };

  if (!s) return null;
  const rank = s.passed ? `${RANKS[s.passed - 1]}-Rank` : "Unranked";
  const a = s.active;
  const ready = !!a && a.quests >= s.need_quests && a.days >= s.need_days && a.boss_done;
  const open = quests.filter((q) => !q.completed);

  return (
    <HudCard title={`RANK TRIAL // ${rank.toUpperCase()}`} icon={<Crown size={14} />} className="mb-4">
      {s.next > RANKS.length ? (
        <p className="text-xs font-body text-muted-foreground">You hold the highest rank.</p>
      ) : a ? (
        <div className="space-y-1 text-xs font-mono">
          <p>{a.quests >= s.need_quests ? "✓" : "○"} Finish {s.need_quests} quests ({Math.min(a.quests, s.need_quests)}/{s.need_quests})</p>
          <p>{a.days >= s.need_days ? "✓" : "○"} Be active on {s.need_days} days ({Math.min(a.days, s.need_days)}/{s.need_days})</p>
          <p>{a.boss_done ? "✓" : "○"} Defeat your boss: {a.boss}</p>
          <p className="text-muted-foreground">Ends {new Date(a.ends_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</p>
          {ready && <Button size="sm" disabled={busy} onClick={() => run("claim_trial", {}, "Rank up!")} className="text-[10px] font-mono">CLAIM {RANKS[s.next - 1]}-RANK</Button>}
        </div>
      ) : s.level < s.level_needed ? (
        <p className="text-xs font-body text-muted-foreground">The {RANKS[s.next - 1]}-Rank trial opens at level {s.level_needed}. You're level {s.level}.</p>
      ) : (
        <div className="space-y-2">
          <p className="text-xs font-body text-muted-foreground">
            In 7 days: finish {s.need_quests} quests, be active on {s.need_days} days, and defeat one quest you choose as the boss. Reward: {RANKS[s.next - 1]}-Rank title and {s.reward} Codex.
          </p>
          {open.length === 0 ? (
            <p className="text-xs font-body text-neon-amber">Add a quest first. It becomes your boss.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <select value={boss} onChange={(e) => setBoss(e.target.value)} aria-label="Trial boss"
                className="min-w-0 flex-1 rounded border border-border bg-muted px-2 py-2 text-xs">
                <option value="">Choose your boss quest</option>
                {open.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
              </select>
              <Button size="sm" disabled={busy || !boss} onClick={() => run("start_trial", { p_quest: boss }, "Trial started")} className="text-[10px] font-mono">BEGIN TRIAL</Button>
            </div>
          )}
        </div>
      )}
    </HudCard>
  );
}
