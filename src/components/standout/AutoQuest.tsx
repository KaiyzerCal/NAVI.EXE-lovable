import { useState } from "react";
import { Footprints } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

/** A quest your phone can finish for you. */
export default function AutoQuest({ onCreated }: { onCreated: () => void }) {
  const { user } = useAuth();
  const [metric, setMetric] = useState<"steps" | "workout_minutes">("steps");
  const [target, setTarget] = useState("8000");
  const [busy, setBusy] = useState(false);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Math.round(Number(target));
    if (!user || busy || !(n >= 1 && n <= 100000)) return;
    setBusy(true);
    const steps = metric === "steps";
    const { error } = await (supabase as any).from("quests").insert({
      user_id: user.id, type: "Daily", progress: 0, total: 1, completed: false, xp_reward: 50,
      name: steps ? `Walk ${n.toLocaleString()} steps` : `Train for ${n} minutes`,
      description: "Finishes on its own when your phone reports it.",
      auto_metric: metric, auto_target: n,
    });
    setBusy(false);
    if (error) return toast({ title: "Couldn't add it", description: error.message, variant: "destructive" });
    onCreated();
  };

  return (
    <form onSubmit={create} className="mb-5 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/20 p-3">
      <span className="flex items-center gap-1 text-[10px] font-mono text-primary"><Footprints size={11} /> AUTO QUEST</span>
      <select value={metric} aria-label="What to measure"
        onChange={(e) => { const m = e.target.value as typeof metric; setMetric(m); setTarget(m === "steps" ? "8000" : "30"); }}
        className="bg-muted border border-border rounded px-2 py-1.5 text-xs font-body text-foreground">
        <option value="steps">Steps</option>
        <option value="workout_minutes">Workout minutes</option>
      </select>
      <input type="number" min={1} max={100000} value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Target"
        className="w-24 bg-muted border border-border rounded px-2 py-1.5 text-xs font-body text-foreground" />
      <Button type="submit" size="sm" disabled={busy} className="text-[10px] font-mono">ADD</Button>
      <Link to="/settings" className="text-[10px] font-mono text-muted-foreground hover:text-primary">Connect your phone</Link>
    </form>
  );
}
