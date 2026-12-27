import { useCallback, useEffect, useRef, useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import HudCard from "@/components/HudCard";
import ProgressBar from "@/components/ProgressBar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSubscription } from "@/hooks/useSubscription";
import { toast } from "@/hooks/use-toast";
import { elite } from "./elite";
import EliteLock from "./EliteLock";

interface Campaign { id: string; title: string; weeks: number; week: number; outline: string[]; next_at: string }

export default function Campaigns({ onChanged }: { onChanged: () => void }) {
  const { isElite } = useSubscription();
  const [list, setList] = useState<Campaign[]>([]);
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const checked = useRef(false);

  const load = useCallback(async () => {
    const { data } = await (supabase as any).from("campaigns").select("id, title, weeks, week, outline, next_at")
      .eq("status", "active").order("created_at");
    setList(data ?? []);
    return (data ?? []) as Campaign[];
  }, []);

  useEffect(() => {
    load().then(async (rows) => {
      // A week that came due while the app was closed starts now.
      if (checked.current || !isElite || !rows.some((c) => Date.parse(c.next_at) <= Date.now())) return;
      checked.current = true;
      const res = await elite("campaign_next");
      if (!res.error) { load(); onChanged(); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isElite, load]);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    if (goal.trim().length < 3 || busy) return;
    setBusy(true);
    const res = await elite("campaign_start", { goal });
    setBusy(false);
    if (res.error) return toast({ title: "Navi couldn't start it", description: res.error, variant: "destructive" });
    setGoal("");
    load();
    onChanged();
    toast({ title: "Campaign started", description: "Week 1 is in your quests." });
  };

  const stop = async (id: string) => {
    if (!window.confirm("Stop this campaign? Its unfinished quests are removed.")) return;
    await elite("campaign_stop", { id });
    load();
    onChanged();
  };

  return (
    <div className="mb-5">
      <HudCard title="CAMPAIGNS" icon={<Flag size={14} />}>
        <div className="space-y-3">
          {list.map((c) => (
            <div key={c.id} className="bg-muted/30 border border-border rounded px-3 py-2">
              <p className="text-xs font-body">{c.title}</p>
              <p className="text-[10px] font-mono text-muted-foreground mb-1.5">
                Week {c.week} of {c.weeks}: {c.outline?.[c.week - 1]}
              </p>
              <ProgressBar value={c.week} max={c.weeks} />
              <button onClick={() => stop(c.id)} className="mt-1.5 text-[10px] font-mono text-muted-foreground hover:text-destructive">STOP CAMPAIGN</button>
            </div>
          ))}
          {!isElite ? (
            <EliteLock>Turn a big goal into weeks of quests that adjust to what you did.</EliteLock>
          ) : list.length < 2 && (
            <form onSubmit={start} className="flex gap-2">
              <input value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={300} aria-label="Campaign goal"
                placeholder="A big goal, e.g. run a 10K"
                className="min-w-0 flex-1 bg-muted border border-border rounded px-3 py-2 text-sm font-body text-foreground outline-none focus:border-primary/40" />
              <Button type="submit" size="sm" disabled={busy || goal.trim().length < 3} className="text-[10px] font-mono">
                {busy ? <><Loader2 size={12} className="animate-spin" /> PLANNING</> : "START"}
              </Button>
            </form>
          )}
        </div>
      </HudCard>
    </div>
  );
}
