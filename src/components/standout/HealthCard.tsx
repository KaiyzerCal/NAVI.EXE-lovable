import { useCallback, useEffect, useState } from "react";
import { Footprints } from "lucide-react";
import HudCard from "@/components/HudCard";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const URL_ = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/health-ingest`;

export default function HealthCard() {
  const [status, setStatus] = useState<{ last_seen_at: string | null } | null>(null);
  const [key, setKey] = useState("");

  const load = useCallback(async () => {
    const { data } = await (supabase as any).rpc("health_status");
    setStatus(data?.[0] ?? null);
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    if (status && !window.confirm("Make a new key? The old one stops working.")) return;
    const { data, error } = await (supabase as any).rpc("create_health_key");
    if (error) return toast({ title: "Couldn't make a key", description: error.message, variant: "destructive" });
    setKey(data);
    load();
  };

  const remove = async () => {
    await (supabase as any).rpc("remove_health_key");
    setKey("");
    load();
  };

  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast({ title: "Copied" }));
  const field = (label: string, value: string) => (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-[10px] font-mono text-muted-foreground">{label}</span>
      <code className="min-w-0 flex-1 break-all rounded bg-muted px-2 py-1 text-[10px]">{value}</code>
      <button onClick={() => copy(value)} className="text-[10px] font-mono text-primary">COPY</button>
    </div>
  );

  return (
    <HudCard title="STEPS & WORKOUTS" icon={<Footprints size={14} />}>
      <div className="space-y-2">
        <p className="text-[11px] font-mono text-muted-foreground">
          Let your phone report steps and workout minutes so matching quests finish on their own.
          {status && ` Last report: ${status.last_seen_at ? new Date(status.last_seen_at).toLocaleString() : "none yet"}.`}
        </p>
        {key && (
          <div className="space-y-1.5">
            {field("URL", URL_)}
            {field("KEY", key)}
            <p className="text-[10px] font-mono text-muted-foreground">
              Copy the key now; it won't be shown again. On iPhone, make a Shortcut: "Find Health Samples" (steps, today), sum them, then "Get Contents of URL" with the URL above, method POST, header x-navi-key set to your key, and a JSON body with steps and workout_minutes. Run it from a daily automation. Android needs an automation app such as MacroDroid.
            </p>
          </div>
        )}
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={create} className="text-[10px] font-mono">{status ? "NEW KEY" : "SET UP"}</Button>
          {status && <Button size="sm" variant="ghost" onClick={remove} className="text-[10px] font-mono">TURN OFF</Button>}
        </div>
      </div>
    </HudCard>
  );
}
