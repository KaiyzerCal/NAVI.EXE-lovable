import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import { Zap, Check, Lock, Loader2, Crown, X } from "lucide-react";
import { useSubscription } from "@/hooks/useSubscription";
import SubscriptionBadge from "@/components/SubscriptionBadge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Capacitor } from "@capacitor/core";
import { StripeEmbeddedCheckout } from "@/components/StripeEmbeddedCheckout";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import { getStripeEnvironment } from "@/lib/stripe";

const FREE_FEATURES  = ["3 active quests", "15 AI messages/day", "2 starter skins", "Push notifications and reminders", "Party, guild and shared missions"];
const CORE_FEATURES  = ["Unlimited quests", "Unlimited AI messages", "All standard skins", "All personality modes"];
const ELITE_FEATURES = ["Everything in Core", "Stronger AI model for your first 100 chats a day", "Calendar-aware days", "Campaigns toward big goals", "Away missions: research while you are busy", "Exclusive Elite skins"];

export default function UpgradePage() {
  const [params, setParams] = useSearchParams();
  const { tier, subscription, isOwner, startCheckout, changePlan } = useSubscription();
  const [loading, setLoading] = useState(false);
  const [eliteLoading, setEliteLoading] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const success = params.get("success") === "1";
  const cancelled = params.get("cancelled") === "1";
  const checkoutTier = params.get("checkout");
  const checkoutPriceId: "core_monthly" | "elite_monthly" | null =
    checkoutTier === "elite" ? "elite_monthly" : checkoutTier === "core" ? "core_monthly" : null;

  function closeCheckout() {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete("checkout");
      return next;
    });
  }

  async function handleCoreAction() {
    setLoading(true);
    try {
      if (tier === "elite" && subscription && !isOwner) {
        const result = await changePlan("core");
        toast({
          title: "Core scheduled",
          description: result.effectiveAt
            ? `Core starts ${new Date(result.effectiveAt).toLocaleDateString()}. Elite stays active until then.`
            : "Core starts at the end of the paid month.",
        });
      } else if (tier === "free") {
        await startCheckout("core");
      }
    } catch (e: any) {
      toast({ title: "Plan Change Error", description: e.message || "Could not change plan.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function handleManageSubscription() {
    setPortalLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-portal-session", {
        body: { returnUrl: `${window.location.origin}/upgrade`, environment: getStripeEnvironment() },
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
      if (tier === "core" && subscription) {
        const result = await changePlan("elite");
        if (result.status === "upgraded") {
          toast({
            title: "Elite activated",
            description: "Your existing subscription is now Elite. The prorated upgrade was charged now.",
          });
        }
      } else if (tier !== "elite") {
        await startCheckout("elite");
      }
    } catch (e: any) {
      toast({ title: "Plan Change Error", description: e.message || "Could not change plan.", variant: "destructive" });
    } finally {
      setEliteLoading(false);
    }
  }

  if (Capacitor.isNativePlatform()) {
    return (
      <div>
        <PageHeader title="YOUR PLAN" subtitle="// OPERATOR ACCESS" />
        <div className="flex items-center gap-3 p-4 rounded border border-border bg-muted/20">
          <span className="text-xs font-mono text-muted-foreground">CURRENT TIER:</span>
          <SubscriptionBadge tier={tier} />
        </div>
        <p className="mt-3 text-sm font-body text-muted-foreground">Plans aren't sold in this app.</p>
      </div>
    );
  }

  return (
    <div>
      <PaymentTestModeBanner />
      <PageHeader title="UPGRADE" subtitle="// UNLOCK FULL OPERATOR ACCESS" />

      {success && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className="mb-6 p-4 rounded border border-neon-green/40 bg-neon-green/5 text-center">
          <p className="font-display text-neon-green font-bold tracking-wider">// OPERATOR ONLINE</p>
          <p className="text-xs font-mono text-muted-foreground mt-1">Payment complete. Your Operator access is being activated.</p>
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
        {subscription?.pending_tier === "core" && subscription.current_period_end && (
          <span className="text-[10px] font-mono text-secondary">
            Core starts {new Date(subscription.current_period_end).toLocaleDateString()}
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

      {checkoutPriceId && (
        <div className="mb-8 rounded-lg border border-primary/40 bg-card/40 p-4">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-mono text-primary tracking-widest">// SECURE CHECKOUT</p>
              <p className="text-sm font-display font-bold text-foreground">
                {checkoutTier === "elite" ? "Elite Operator" : "Core Operator"}
              </p>
            </div>
            <button
              type="button"
              onClick={closeCheckout}
              aria-label="Close checkout"
              className="rounded border border-border p-2 text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              <X size={16} />
            </button>
          </div>
          <StripeEmbeddedCheckout key={checkoutPriceId} priceId={checkoutPriceId} />
        </div>
      )}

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
          {tier === "core" || (tier === "elite" && (!subscription || isOwner)) ? (
            <div className="py-2 text-center text-xs font-mono text-neon-green">// ACTIVE</div>
          ) : tier === "elite" && subscription ? (
            subscription.pending_tier === "core" ? (
              <div className="py-2 text-center text-xs font-mono text-neon-green">
                // CORE STARTS {subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString() : "AT RENEWAL"}
              </div>
            ) : (
              <button
                onClick={handleCoreAction}
                disabled={loading}
                className="w-full py-2.5 rounded font-display font-bold tracking-wider text-sm bg-primary/20 border border-primary/50 text-primary hover:bg-primary/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                SWITCH TO CORE AT RENEWAL
              </button>
            )
          ) : (
            <button
              onClick={handleCoreAction}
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
          ) : (
            <div className="space-y-2">
              <button
                onClick={handleEliteCheckout}
                disabled={eliteLoading}
                className="w-full py-2 rounded font-display font-bold tracking-wider text-sm bg-secondary/20 border border-secondary/50 text-secondary hover:bg-secondary/30 transition-all flex items-center justify-center gap-2"
              >
                {eliteLoading ? <Loader2 size={14} className="animate-spin" /> : <Crown size={14} />}
                {tier === "core" ? "UPGRADE TO ELITE NOW" : "UPGRADE TO ELITE"}
              </button>
            </div>
          )}
        </motion.div>
      </div>

    </div>
  );
}
