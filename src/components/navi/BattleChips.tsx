import { useCallback, useEffect, useState } from "react";
import { Cpu } from "lucide-react";
import HudCard from "@/components/HudCard";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

type Chip = { id: string; kind: string; bonus: number; spar_id: string | null };
const db = supabase as any;
const CHIPS: Record<string, { name: string; from: string }> = {
  cannon: { name: "CANNON", from: "clearing all daily missions" },
  focus: { name: "FOCUS", from: "a verified photo proof" },
  guard: { name: "GUARD", from: "a streak milestone" },
  blade: { name: "BLADE", from: "beating a weekly boss" },
};

/** Chips earned from real accomplishments. One can be loaded into each spar. */
export default function BattleChips({ spars }: { spars: { id: string; label: string }[] }) {
  const [chips, setChips] = useState<Chip[]>([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await db.from("navi_chips").select("id, kind, bonus, spar_id").eq("used", false).order("created_at");
    setChips(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load, spars.length]);

  const use = async (chip: string, spar: string) => {
    setBusy(true);
    const { error } = await db.rpc("load_chip", { p_spar: spar, p_chip: chip });
    setBusy(false);
    if (error) toast({ title: "Couldn't load it", description: error.message, variant: "destructive" });
    load();
  };

  return (
    <HudCard title="BATTLE CHIPS" icon={<Cpu size={14} />} glow>
      <div className="space-y-2">
        {!chips.length && (
          <p className="text-[10px] font-mono text-muted-foreground">No chips yet. Earn them by {Object.values(CHIPS).map((c) => c.from).join(", ")}.</p>
        )}
        {chips.map((c) => {
          const loaded = spars.find((s) => s.id === c.spar_id);
          const open = spars.filter((s) => !chips.some((o) => o.spar_id === s.id));
          return (
            <div key={c.id} className="flex items-center gap-2 bg-muted/30 border border-border rounded px-3 py-2">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-display text-primary">{CHIPS[c.kind]?.name} +{c.bonus}</p>
                <p className="text-[10px] font-mono text-muted-foreground">{loaded ? `Loaded ${loaded.label}` : `From ${CHIPS[c.kind]?.from}`}</p>
              </div>
              {!c.spar_id && open.map((s) => (
                <button key={s.id} type="button" disabled={busy} onClick={() => use(c.id, s.id)}
                  className="px-2 py-1 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono max-w-[140px] truncate">
                  LOAD {s.label}
                </button>
              ))}
            </div>
          );
        })}
        <p className="text-[10px] font-mono text-muted-foreground">A chip adds its bonus only if you earn XP during the match.</p>
      </div>
    </HudCard>
  );
}
