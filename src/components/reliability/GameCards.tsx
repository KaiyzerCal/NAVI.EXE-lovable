import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import OperatorProfileSheet from "@/components/OperatorProfileSheet";
import HudCard from "@/components/HudCard";

const LEAGUES = ["", "BRONZE (Lv 1-4)", "SILVER (Lv 5-9)", "GOLD (Lv 10-19)", "PLATINUM (Lv 20-34)", "DIAMOND (Lv 35+)"];

/** This week's race against people near your level. */
export function LeagueCard() {
  const { user } = useAuth();
  const [board, setBoard] = useState<any>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    (supabase as any).rpc("league_board").then(({ data }: any) => setBoard(data));
  }, []);
  if (!board) return null;
  return (
    <HudCard title={`YOUR LEAGUE: ${LEAGUES[board.league] ?? ""}`} className="mb-4">
      <p className="text-[10px] font-mono text-muted-foreground mb-2">XP earned this week. Top 3 win 100, 60 and 30 Codex when at least three people take part.</p>
      {board.rows.length === 0 && <p className="text-xs font-body text-muted-foreground">No one has scored yet. Finish a quest to take first place.</p>}
      {board.rows.map((r: any) => (
        <button key={r.id} disabled={r.id === user?.id} onClick={() => setOpenId(r.id)}
          className={`w-full flex items-center gap-2 py-1 px-2 rounded text-left ${r.id === user?.id ? "border border-primary/40 bg-primary/5" : "hover:bg-muted/30"}`}>
          <span className="w-5 text-[10px] font-mono text-muted-foreground">{r.place}</span>
          <span className="flex-1 min-w-0 truncate text-xs font-body">{r.name}</span>
          <span className="text-xs font-display text-primary">{r.xp} XP</span>
        </button>
      ))}
      {openId && <OperatorProfileSheet operatorId={openId} isOpen onClose={() => setOpenId(null)} />}
    </HudCard>
  );
}

const PERKS: Record<string, { name: string; effect: (rank: number) => string }> = {
  striker: { name: "Striker", effect: (r) => `+${r * 5}% chance of a critical boss hit` },
  seeker: { name: "Seeker", effect: (r) => `+${r * 4}% chance of a loot drop` },
  builder: { name: "Builder", effect: (r) => `+${r * 2} Codex on each finished quest, up to 20 a day` },
};

/** The bonus your class gives, growing at levels 5, 10 and 20. */
export function ClassAbility() {
  const [perk, setPerk] = useState<{ kind: string | null; rank: number } | null>(null);
  useEffect(() => {
    (supabase as any).rpc("my_perk").then(({ data }: any) => setPerk(data));
  }, []);
  const p = perk?.kind ? PERKS[perk.kind] : null;
  if (!p || !perk) return null;
  const next = [5, 10, 20][perk.rank];
  return (
    <HudCard title={`CLASS ABILITY: ${p.name.toUpperCase()}${perk.rank ? ` ${"I".repeat(perk.rank)}` : ""}`} className="mb-4">
      <p className="text-xs font-body">{perk.rank ? p.effect(perk.rank) : `Unlocks at level 5: ${p.effect(1)}.`}</p>
      {perk.rank > 0 && next && <p className="text-[10px] font-mono text-muted-foreground mt-1">At level {next}: {p.effect(perk.rank + 1)}</p>}
    </HudCard>
  );
}
