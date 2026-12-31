import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bug } from "lucide-react";
import HudCard from "@/components/HudCard";
import { supabase } from "@/integrations/supabase/client";
import { useAppData } from "@/contexts/AppDataContext";
import { runLine, type NetRun } from "@/lib/netRun";

/** Today's fight: finished quests delete the day's rogue program. */
export default function NetRunCard() {
  const { profile, quests } = useAppData() as any;
  const [run, setRun] = useState<NetRun | null>(null);
  const done = (quests ?? []).filter((q: any) => q.completed).length;

  useEffect(() => {
    let live = true;
    (supabase as any).rpc("net_run_today").then(({ data }: any) => { if (live && data) setRun(data as NetRun); });
    return () => { live = false; };
  }, [done]);

  if (!run) return null;
  const left = run.hp - run.damage;

  return (
    <HudCard title={run.cleared ? "NET RUN · CLEARED" : "NET RUN"} icon={<Bug size={14} />} glow={!run.cleared}>
      <p className="text-sm font-display font-bold text-foreground">{run.program}</p>
      <div className="my-2 flex gap-1" role="img" aria-label={`${left} of ${run.hp} health left`}>
        {Array.from({ length: run.hp }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded ${i < left ? "bg-destructive" : "bg-muted"}`} />
        ))}
      </div>
      <p className="text-xs font-mono text-muted-foreground">{runLine(run, profile?.navi_name || "Your Navi", new Date().getHours())}</p>
      <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
        <span>{run.cleared_week} cleared in the last 7 days</span>
        {run.cleared
          ? <Link to="/worlds" className="text-primary underline">Build with your material</Link>
          : <Link to="/quests" className="text-primary underline">Strike with a quest</Link>}
      </div>
    </HudCard>
  );
}
