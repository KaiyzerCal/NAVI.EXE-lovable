import { useEffect, useState } from "react";
import { Repeat } from "lucide-react";
import HudCard from "@/components/HudCard";
import { supabase } from "@/integrations/supabase/client";

/** Admin only (the server checks): are people coming back? */
export default function Retention() {
  const [s, setS] = useState<Record<string, number> | null>(null);
  useEffect(() => { (supabase as any).rpc("admin_retention").then(({ data }: any) => setS(data ?? null)); }, []);
  if (!s) return null;
  const rows: [string, string][] = [
    ["People", `${s.people} (${s.new_30d} new in 30 days)`],
    ["Active in the last 7 days", `${s.active_7d}`],
    ["Came back the next day", `${s.day2_back} of ${s.day2_of}`],
    ["Still active in week 2", `${s.week2_back} of ${s.week2_of}`],
    ["Quests finished, 7 days", `${s.quests_7d}`],
    ["Net runs cleared, 7 days", `${s.runs_cleared_7d}`],
  ];
  return (
    <HudCard title="ARE PEOPLE COMING BACK?" icon={<Repeat size={14} />}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 py-1 text-xs font-mono">
          <span className="text-muted-foreground">{k}</span><span className="text-foreground">{v}</span>
        </div>
      ))}
    </HudCard>
  );
}
