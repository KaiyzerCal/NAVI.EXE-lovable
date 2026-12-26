import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import { Zap, Check, Lock, Loader2, Crown, } from "lucide-react";
import { useSubscription } from "@/hooks/useSubscription";
import SubscriptionBadge from "@/components/SubscriptionBadge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const FREE_FEATURES  = ["3 active quests", "15 AI messages/day", "2 starter skins", "Basic NAVI personality", "Party, guild and shared missions"];
const CORE_FEATURES  = ["Unlimited quests", "Unlimited AI messages", "All 64 skins", "All personality modes", "Push notifications", "Full stats dashboard"];
const ELITE_FEATURES = [
  "Everything in Core",
  "GPT-4o model upgrade for NAVI",
  "Voice NAVI (ElevenLabs speech)",
  "Agent automation & scheduling",
  "Advanced semantic memory (25 results)",
  "Memory consolidation & learning",
  "Priority AI response speed",
  "Codex Points & Cali Coins 2× earn rate",
  "Exclusive Elite skins",
];

export default function UpgradePage() {
  const [params] = useSearchParams();
  const { tier, subscription, startCheckout } = useSubscription();
    const [loading, setLoading] = useState(false);
  const [eliteLoading, setEliteLoading] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const [waitlistSubmitted, setWaitlistSubmitted] = useState(false);
  const success = params.get("success") === "1";
  const cancelled = params.get("cancelled") === "1";

  async function handleUpgrade() {
    setLoading(true);
    try { await startCheckout(); } finally { setLoading(false); }
  }

  async function handleManageSubscription() {
    setPortalLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-portal-session", {
        body: { returnUrl: `${window.location.origin}/upgrade` },
      });
      if (error || !data?.url) throw new Error(error?.message || "Failed");
      window.open(data.url as string, "_blank");
    } catch (e: any) {
      toast({ title: "Could not open billing portal", description: e.message, variant: "destructive" });
    } finally {
      setPortalLoading(false);
    }
  }

  async function handleEliteCheckout() {
    setEliteLoading(true);
    try {
      // Previously built its own ad-hoc request with a literal
      // "price_elite_placeholder" string and no real Elite price ever
      // configured — create-checkout-session ignored the body entirely and
      // always charged Core price for Core access. Reuse the same
      // startCheckout() path handleUpgrade() already uses for Core, which
      // correctly passes tier through to the edge function.
      await startCheckout("elite");
    } catch (e: any) {
      toast({ title: "Checkout Error", description: e.message || "Could not start checkout.", variant: "destructive" });
    } finally {
      setEliteLoading(false);
    }
  }

  return (
    <div>
      <PageHeader title="UPGRADE" subtitle="// UNLOCK FULL OPERATOR ACCESS" />

      {success && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className="mb-6 p-4 rounded border border-neon-green/40 bg-neon-green/5 text-center">
          <p className="font-display text-neon-green font-bold tracking-wider">// OPERATOR ONLINE</p>
          <p className="text-xs font-mono text-muted-foreground mt-1">Core Operator access activated. Welcome.</p>
        </motion.div>
      )}

      {cancelled && (
        <div className="mb-6 p-3 rounded border border-border bg-muted/20 text-center">
          <p className="text-xs font-mono text-muted-foreground">Upgrade cancelled. You remain on the FREE tier.</p>
        </div>
      )}

      {/* Current tier */}
      <div className="flex items-center gap-3 mb-6 p-4 rounded border border-border bg-muted/20 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">YOUR CURRENT TIER:</span>
        <SubscriptionBadge tier={tier} />
        {subscription && (
          <span className="text-[10px] font-mono text-muted-foreground">
            {subscription.current_period_end && (
              <>Renews {new Date(subscription.current_period_end).toLocaleDateString()}</>
            )}
            {subscription.cancel_at_period_end && " — cancels at period end"}
          </span>
        )}
        {tier !== "free" && subscription && (
          <button
            onClick={handleManageSubscription}
            disabled={portalLoading}
            className="ml-auto px-3 py-1.5 rounded border border-border text-muted-foreground text-[10px] font-mono hover:border-primary/30 hover:text-foreground transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            {portalLoading ? <Loader2 size={11} className="animate-spin" /> : null}
            MANAGE SUBSCRIPTION
          </button>
        )}
      </div>

      {/* Tier comparison */}
      <div className="grid md:grid-cols-3 gap-4 mb-8">
        {/* FREE */}
        <HudCard title="FREE" icon={<Lock size={14} />}>
          <div className="space-y-2 mb-4">
            {FREE_FEATURES.map((f) => (
              <p key={f} className="text-xs font-body text-muted-foreground flex gap-2">
                <span className="text-muted-foreground/40">·</span>{f}
              </p>
            ))}
          </div>
          <p className="text-lg font-display font-bold text-muted-foreground">$0</p>
          <p className="text-[10px] font-mono text-muted-foreground">forever</p>
        </HudCard>

        {/* CORE — highlighted */}
        <motion.div
          className="rounded-lg border-2 border-primary/60 bg-primary/5 p-4 relative"
          style={{ boxShadow: "0 0 32px rgba(56,189,248,0.1)" }}
        >
          <div className="absolute -top-3 left-1/2 -translate-x-1/2">
            <span className="bg-primary text-black text-[10px] font-mono font-bold px-3 py-0.5 rounded-full">RECOMMENDED</span>
          </div>
          <div className="flex items-center gap-2 mb-3">
            <Zap size={14} className="text-primary" />
            <span className="text-xs font-display font-bold text-primary tracking-wider">CORE OPERATOR</span>
          </div>
          <div className="space-y-2 mb-4">
            {CORE_FEATURES.map((f) => (
              <p key={f} className="text-xs font-body text-foreground flex gap-2">
                <Check size={10} className="text-neon-green mt-0.5 shrink-0" />{f}
              </p>
            ))}
          </div>
          <p className="text-2xl font-display font-bold text-primary mb-0.5">$7.99</p>
          <p className="text-[10px] font-mono text-muted-foreground mb-4">per month</p>
          {tier === "core" || tier === "elite" ? (
            <div className="py-2 text-center text-xs font-mono text-neon-green">// ACTIVE</div>
          ) : (
            <button
              onClick={handleUpgrade}
              disabled={loading}
              className="w-full py-2.5 rounded font-display font-bold tracking-wider text-sm bg-primary/20 border border-primary/50 text-primary hover:bg-primary/30 transition-all flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
              UPGRADE NOW
            </button>
          )}
        </motion.div>

        {/* ELITE OPERATOR */}
        <motion.div
          className="rounded-lg border-2 border-secondary/50 bg-secondary/5 p-4 relative"
          style={{ boxShadow: "0 0 24px rgba(168,85,247,0.08)" }}
        >
          <div className="flex items-center gap-2 mb-3">
            <Crown size={14} className="text-secondary" />
            <span className="text-xs font-display font-bold text-secondary tracking-wider">ELITE OPERATOR</span>
          </div>
          <div className="space-y-2 mb-4">
            {ELITE_FEATURES.map((f) => (
              <p key={f} className="text-xs font-body text-foreground flex gap-2">
                <Check size={10} className="text-secondary mt-0.5 shrink-0" />{f}
              </p>
            ))}
          </div>
          <p className="text-2xl font-display font-bold text-secondary mb-0.5">$19.99</p>
          <p className="text-[10px] font-mono text-muted-foreground mb-4">per month</p>
          {tier === "elite" ? (
            <div className="py-2 text-center text-xs font-mono text-secondary">// ACTIVE — ELITE</div>
          ) : waitlistSubmitted ? (
            <div className="py-1.5 text-center rounded border border-amber-500/40 bg-amber-500/10">
              <span className="text-[10px] font-mono text-amber-400 font-bold tracking-widest">YOU'RE ON THE LIST</span>
            </div>
          ) : (
            <div className="space-y-2">
              <button
                onClick={handleEliteCheckout}
                disabled={eliteLoading}
                className="w-full py-2 rounded font-display font-bold tracking-wider text-sm bg-secondary/20 border border-secondary/50 text-secondary hover:bg-secondary/30 transition-all flex items-center justify-center gap-2"
              >
                {eliteLoading ? <Loader2 size={14} className="animate-spin" /> : <Crown size={14} />}
                UPGRADE TO ELITE
              </button>
              <button
                onClick={() => setWaitlistSubmitted(true)}
                className="w-full py-1.5 text-center rounded border border-secondary/20 bg-transparent text-[10px] font-mono text-muted-foreground hover:text-secondary hover:border-secondary/40 transition-colors"
              >
                JOIN WAITLIST INSTEAD
              </button>
            </div>
          )}
        </motion.div>
      </div>

    </div>
  );
}
