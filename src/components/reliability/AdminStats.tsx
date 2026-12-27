import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import HudCard from "@/components/HudCard";

/** Who comes back, what the AI is doing, and what broke, over the last 7 days. */
export default function AdminStats() {
  const [s, setS] = useState<any>(null);
  const [failed, setFailed] = useState("");
  useEffect(() => {
    (supabase as any).rpc("admin_stats").then(({ data, error }: any) => (error ? setFailed(error.message) : setS(data)));
  }, []);
  if (failed) return <p className="text-xs font-mono text-muted-foreground mb-4">Stats unavailable: {failed}</p>;
  if (!s) return null;
  const row = "flex justify-between gap-3 text-xs font-body py-0.5";
  return (
    <div className="grid gap-3 mb-6 md:grid-cols-2">
      <HudCard title="WHO COMES BACK">
        <p className={row}><span>Active today or yesterday</span><span>{s.active_1d}</span></p>
        <p className={row}><span>Active in 7 days</span><span>{s.active_7d}</span></p>
        <p className={row}><span>Active in 30 days</span><span>{s.active_30d}</span></p>
        <p className={row}><span>Joined over a week ago and still active</span><span>{s.came_back} of {s.older_than_week}</span></p>
        <p className={row}><span>Quests finished in 7 days</span><span>{s.quests_7d}</span></p>
      </HudCard>
      <HudCard title="AI USE, 7 DAYS">
        {s.ai_users.map((u: any) => <p key={u.name} className={row}><span className="truncate">{u.name}</span><span>{u.calls} requests</span></p>)}
        {s.ai_models.map((m: any) => (
          <p key={m.model} className={row}><span className="truncate text-muted-foreground">{m.model}</span><span>{m.tokens_in + m.tokens_out} tokens</span></p>
        ))}
        {!s.ai_users.length && <p className="text-xs font-body text-muted-foreground">Nothing recorded yet.</p>}
      </HudCard>
      <HudCard title="ERRORS, 7 DAYS" className="md:col-span-2">
        {!s.errors.length && <p className="text-xs font-body text-muted-foreground">None recorded.</p>}
        {s.errors.map((e: any) => (
          <p key={e.message} className={row}><span className="min-w-0 truncate">{e.message}</span><span className="shrink-0 text-muted-foreground">{e.times}x</span></p>
        ))}
      </HudCard>
    </div>
  );
}
