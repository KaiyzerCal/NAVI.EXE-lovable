import { useCallback, useEffect, useState } from "react";
import { Skull } from "lucide-react";
import HudCard from "@/components/HudCard";
import ProgressBar from "@/components/ProgressBar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface Board {
  kind: "party" | "guild";
  group_id: string;
  group_name: string;
  boss: string;
  hp: number;
  damage: number;
  defeated: boolean;
  ends_at: string;
  mine: number;
  claimed: boolean;
  members: { user_id: string; name: string; damage: number }[];
}

/** This week's boss for each party or guild you're in. Every finished quest is a hit. */
export default function RaidCard() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await (supabase as any).rpc("raid_status");
    setBoards(Array.isArray(data) ? data : []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const claim = async (id: string) => {
    setBusy(true);
    const { error } = await (supabase as any).rpc("claim_raid", { p_group: id });
    setBusy(false);
    if (error) toast({ title: "Not yet", description: error.message, variant: "destructive" });
    else toast({ title: "Raid reward claimed", description: "+100 XP and 30 Codex" });
    load();
  };

  return (
    <>
      {boards.map((b) => (
        <HudCard key={b.group_id} title={`BOSS RAID · ${b.group_name}`} icon={<Skull size={14} />} glow>
          <div className="space-y-2">
            <p className="text-sm font-display font-bold text-destructive">{b.defeated ? `${b.boss} is down!` : b.boss}</p>
            <ProgressBar value={b.damage} max={b.hp} variant="amber" label="DAMAGE" />
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-mono text-muted-foreground">
              {b.members.map((m) => <li key={m.user_id}>{m.name}: {m.damage}</li>)}
            </ul>
            <p className="text-[10px] font-mono text-muted-foreground">
              Each finished quest is a hit (critical hits count double), up to 10 damage each. At least two of you must hit it. Ends {new Date(b.ends_at).toLocaleDateString(undefined, { weekday: "long" })}.
            </p>
            {b.defeated && b.mine > 0 && !b.claimed && (
              <Button size="sm" disabled={busy} onClick={() => claim(b.group_id)} className="text-[10px] font-mono">CLAIM 100 XP</Button>
            )}
            {b.claimed && <p className="text-[10px] font-mono text-neon-green">This week's raid reward is claimed.</p>}
          </div>
        </HudCard>
      ))}
    </>
  );
}
