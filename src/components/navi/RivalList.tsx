import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

type Rival = { other: string; wins: number; losses: number; draws: number; hours: number };

/** Lifetime record against each person you've sparred, with a rematch. */
export default function RivalList({ name, open, busy, refresh, onRematch }: {
  name: (id: string) => string; open: (id: string) => boolean; busy: boolean; refresh: unknown;
  onRematch: (id: string, hours: number) => void;
}) {
  const [rivals, setRivals] = useState<Rival[]>([]);
  useEffect(() => {
    (supabase as any).rpc("spar_rivals").then(({ data }: { data: Rival[] | null }) => { if (data) setRivals(data); });
  }, [refresh]);

  if (!rivals.length) return null;
  return (
    <div className="space-y-1">
      <p className="text-[10px] font-mono text-muted-foreground">RIVALRIES</p>
      {rivals.map((r) => (
        <div key={r.other} className="flex items-center gap-2 text-xs font-body">
          <span className="flex-1 truncate">vs {name(r.other)}</span>
          <span className="text-[10px] font-mono text-muted-foreground">{r.wins}W {r.losses}L {r.draws}D</span>
          <Button variant="outline" size="sm" disabled={busy || open(r.other)} onClick={() => onRematch(r.other, r.hours)} className="text-[10px] font-mono">
            {open(r.other) ? "MATCH ON" : "REMATCH"}
          </Button>
        </div>
      ))}
    </div>
  );
}
