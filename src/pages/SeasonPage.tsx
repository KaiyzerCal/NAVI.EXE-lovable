import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import { Trophy, Check, Calendar, Zap, Coins } from "lucide-react";
import { useAppData } from "@/contexts/AppDataContext";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { SEASON, SEASON_NAME, SEASON_END, SEASON_END_LABEL, SEASON_XP_CAP, SEASON_REWARDS, XP_PER_TIER, TOTAL_TIERS, seasonTier, type RewardKind } from "@/lib/season";

function daysLeft(): number {
  return Math.max(0, Math.ceil((SEASON_END.getTime() - Date.now()) / 86400000));
}

const REWARD_ICONS: Record<RewardKind, React.ReactNode> = {
  xp:    <Zap size={10} className="text-primary" />,
  codex: <Zap size={10} className="text-primary" />,
  cali:  <Coins size={10} className="text-accent" />,
};

export default function SeasonPage() {
  const { profile, refetchProfile } = useAppData();
  const { user } = useAuth();
  const [progressRow, setProgressRow] = useState<{ baseline_xp: number; claimed: number[] } | null>(null);
  const [claiming, setClaiming] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await (supabase as any)
      .from("season_progress").select("baseline_xp, claimed").eq("user_id", user.id).eq("season", SEASON).maybeSingle();
    setProgressRow(data ?? { baseline_xp: 0, claimed: [] });
  }, [user]);
  useEffect(() => { load(); }, [load]);

  const claimed = new Set(progressRow?.claimed ?? []);
  const seasonXp = progressRow ? Math.min(Math.max(0, (profile.xp_total ?? 0) - progressRow.baseline_xp), SEASON_XP_CAP) : 0;
  const currentTier = seasonTier(seasonXp);
  const tierXp = seasonXp % XP_PER_TIER;
  const progress = Math.round((tierXp / XP_PER_TIER) * 100);
  const open = daysLeft() > 0;

  const claimReward = async (tier: number, name: string) => {
    setClaiming(tier);
    const { error } = await (supabase as any).rpc("claim_season_reward", { p_tier: tier });
    if (error) toast({ title: "Could not claim", description: error.message, variant: "destructive" });
    else toast({ title: `Tier ${tier} claimed!`, description: `Reward added: ${name}` });
    await Promise.all([load(), refetchProfile()]);
    setClaiming(null);
  };

  const TIER_COLORS: Record<number, string> = {};
  [5, 10, 15, 20, 25, 30].forEach((t, i) => { TIER_COLORS[t] = ["text-neon-green", "text-primary", "text-secondary", "text-neon-amber", "text-neon-purple", "text-accent"][i]; });

  return (
    <div>
      <PageHeader title="SEASON 2" subtitle={`// ${SEASON_NAME}`} />

      {/* Header Card */}
      <div className="relative mb-6 rounded-lg border border-primary/30 bg-gradient-to-r from-primary/5 via-card to-secondary/5 p-5 overflow-hidden">
        <div className="absolute inset-0 opacity-5 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary via-transparent to-secondary" />
        <div className="relative flex items-start justify-between flex-wrap gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-primary text-glow-cyan">{SEASON_NAME}</h2>
            <p className="text-xs font-mono text-muted-foreground mt-1">Season {SEASON} · Ends {SEASON_END_LABEL}</p>
            <div className="flex items-center gap-2 mt-2">
              <Calendar size={12} className="text-muted-foreground" />
              <span className="text-xs font-mono text-neon-amber font-bold">{daysLeft()} days remaining</span>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-mono text-muted-foreground">SEASON XP</p>
            <p className="font-display text-3xl font-bold text-primary">{seasonXp.toLocaleString()}</p>
            <p className="text-[10px] font-mono text-muted-foreground">/ {SEASON_XP_CAP.toLocaleString()} max</p>
          </div>
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-[10px] font-mono text-muted-foreground mb-1">
            <span>TIER {currentTier} — {tierXp} / {XP_PER_TIER} XP</span>
            <span>TIER {Math.min(TOTAL_TIERS, currentTier + 1)}</span>
          </div>
          <div className="h-2 bg-muted/40 rounded-full overflow-hidden">
            <motion.div className="h-full bg-gradient-to-r from-primary to-secondary rounded-full"
              initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 0.5 }} />
          </div>
        </div>
      </div>

      {/* Track */}
      <HudCard title="REWARD TRACK" icon={<Trophy size={14} />} glow>
        <p className="text-[10px] font-mono text-muted-foreground mb-4">Scroll horizontally to see all 30 tiers</p>
        <div className="overflow-x-auto pb-2">
          <div className="flex gap-3 min-w-max">
            {Array.from({ length: TOTAL_TIERS }, (_, i) => i + 1).map(tier => {
              const freeReward = SEASON_REWARDS[tier - 1];
              const isUnlocked = tier <= currentTier;
              const isClaimed = claimed.has(tier);
              const isMilestone = [5, 10, 15, 20, 25, 30].includes(tier);

              return (
                <div key={tier} className="flex flex-col items-center gap-1.5 w-16">
                  {/* Tier node */}
                  <div className={`relative w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all ${
                    isUnlocked
                      ? isMilestone
                        ? "border-primary bg-primary/20 text-primary"
                        : "border-primary/50 bg-primary/10 text-primary"
                      : "border-border bg-muted/20 text-muted-foreground"
                  }`}>
                    {isUnlocked ? <Check size={14} className="text-primary" /> : <span className="text-[10px] font-mono">{tier}</span>}
                    {isMilestone && <div className="absolute -inset-0.5 rounded-full border border-primary/30 animate-pulse" />}
                  </div>

                  {/* Connector */}
                  <div className={`w-0.5 h-2 ${isUnlocked ? "bg-primary/40" : "bg-border"}`} />

                  {/* Free reward */}
                  {freeReward && (
                    <div className={`w-14 rounded p-1.5 text-center border ${isUnlocked ? "border-primary/20 bg-primary/5" : "border-border bg-muted/10"}`}>
                      <div className="flex justify-center mb-0.5">{REWARD_ICONS[freeReward.kind]}</div>
                      <p className="text-[8px] font-mono text-muted-foreground leading-tight">{freeReward.name}</p>
                      {open && progressRow && isUnlocked && !isClaimed && (
                        <button onClick={() => claimReward(tier, freeReward.name)} disabled={claiming !== null}
                          className="mt-1 w-full text-[8px] font-mono px-1 py-0.5 rounded bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30 transition-colors">
                          CLAIM
                        </button>
                      )}
                      {isClaimed && <p className="text-[8px] font-mono text-neon-green mt-1">CLAIMED</p>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </HudCard>

      {/* Info */}
      <div className="mt-4 p-4 rounded-lg border border-border bg-card">
        <p className="text-[10px] font-mono text-muted-foreground">
          Every 100 XP you earn this season unlocks a tier. Claimed rewards are added to your account. Reward XP does not move you up the track.
        </p>
      </div>
    </div>
  );
}
