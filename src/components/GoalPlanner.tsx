import { useState } from "react";
import { Loader2, Target } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

/** "Tell Navi a goal" and get quests, habits and a weekly check-in. */
export default function GoalPlanner({ onCreated }: { onCreated: () => void }) {
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);

  const plan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (goal.trim().length < 3 || busy) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("navi-goal", { body: { goal } });
    setBusy(false);
    if (error) {
      const detail = await (error as any).context?.json?.().catch(() => null);
      toast({ title: "Navi couldn't plan that", description: detail?.error ?? "Try again in a minute.", variant: "destructive" });
      return;
    }
    setGoal("");
    onCreated();
    window.dispatchEvent(new Event("navi-life"));
    const extras = [data.habits?.length ? `Habits: ${data.habits.join(", ")}` : "", data.checkin ? "Weekly check-in set" : ""].filter(Boolean).join(". ");
    toast({
      title: `${data.created.length} missions added`,
      description: data.stopped ? `${data.created.length} of ${data.total} fit. ${data.stopped}` : extras || data.created[0],
    });
  };

  return (
    <form onSubmit={plan} className="mb-5 rounded-lg border border-primary/30 bg-primary/5 p-3">
      <label htmlFor="navi-goal" className="flex items-center gap-1 text-[10px] font-mono text-primary mb-2">
        <Target size={10} /> TELL NAVI A GOAL
      </label>
      <div className="flex gap-2">
        <input id="navi-goal" value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={300}
          placeholder="Run a 5K by spring"
          className="min-w-0 flex-1 bg-muted border border-border rounded px-3 py-2 text-sm font-body text-foreground outline-none focus:border-primary/40" />
        <button type="submit" disabled={busy || goal.trim().length < 3}
          className="flex items-center gap-1 px-3 py-2 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono disabled:opacity-40">
          {busy && <Loader2 size={12} className="animate-spin" />} {busy ? "PLANNING" : "PLAN IT"}
        </button>
      </div>
    </form>
  );
}
