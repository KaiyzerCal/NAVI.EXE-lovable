import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAppData } from "@/contexts/AppDataContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useOwner } from "@/hooks/useOwner";
import { useNavigate } from "react-router-dom";
import { getStripeEnvironment, isPaymentsConfigured } from "@/lib/stripe";

export type SubscriptionTier = "free" | "core" | "elite";
export type PaidSubscriptionTier = Exclude<SubscriptionTier, "free">;

export interface SubscriptionRecord {
  stripe_subscription_id: string;
  price_id: string;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  pending_tier: PaidSubscriptionTier | null;
}

export interface PlanChangeResult {
  status: "upgraded" | "downgrade_scheduled" | "unchanged";
  tier: PaidSubscriptionTier;
  effectiveAt?: string;
  pendingTier?: PaidSubscriptionTier | null;
}

export function useSubscription() {
  const { profile, isReady, refetchProfile } = useAppData() as any;
  const { user } = useAuth();
  const isOwner = useOwner();
  const navigate = useNavigate();
  const environment = isPaymentsConfigured() ? getStripeEnvironment() : null;

  const subscriptionQuery = useQuery({
    queryKey: ["subscription", user?.id, environment],
    enabled: Boolean(user?.id && environment),
    queryFn: async (): Promise<SubscriptionRecord | null> => {
      const { data, error } = await supabase
        .from("subscriptions")
        .select("stripe_subscription_id, price_id, status, current_period_end, cancel_at_period_end, pending_tier")
        .eq("user_id", user!.id)
        .eq("environment", environment!)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as SubscriptionRecord | null) ?? null;
    },
  });

  const rawTier = (profile as any).subscription_tier ?? "free";
  // Owners are always treated as elite regardless of DB value.
  const tier: SubscriptionTier = isOwner ? "elite" : (rawTier as SubscriptionTier);

  const isElite = tier === "elite";
  const isCore = tier === "core" || isElite;
  const isPro = isCore; // backwards-compat alias
  const isFree = !isCore;
  const isActive = isCore;

  const loading = !isReady || (Boolean(user?.id && environment) && subscriptionQuery.isLoading);
  // Must stay in sync with navi-chat/index.ts's FREE_LIMIT.
  const messageLimit = isFree ? 15 : Infinity;
  const questLimit = isFree ? 3 : Infinity;

  async function startCheckout(checkoutTier: "core" | "elite" = "core") {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Not logged in");

    // UpgradePage renders the embedded checkout for this selection. Keeping
    // every new-subscription entry point on that page avoids redirect-based checkout.
    navigate(`/upgrade?checkout=${checkoutTier}`);
  }

  async function changePlan(targetTier: PaidSubscriptionTier): Promise<PlanChangeResult> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Not logged in");
    if (!environment) throw new Error("Payments are not configured for this build.");

    const { data, error } = await supabase.functions.invoke("change-subscription", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      body: { tier: targetTier, environment },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    await refetch();
    return data as PlanChangeResult;
  }

  async function openPortal() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Not logged in");

    const { data, error } = await supabase.functions.invoke("create-portal-session", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      body: { environment: getStripeEnvironment(), returnUrl: window.location.origin + "/upgrade" },
    });
    if (error) throw error;
    if (data?.url) window.open(data.url, "_blank");
  }

  const refetch = useCallback(async () => {
    const tasks: Promise<unknown>[] = [];
    if (typeof refetchProfile === "function") tasks.push(refetchProfile());
    if (user?.id && environment) tasks.push(subscriptionQuery.refetch());
    await Promise.all(tasks);
  }, [refetchProfile, subscriptionQuery.refetch, user?.id, environment]);

  return {
    tier,
    subscription: subscriptionQuery.data ?? null,
    isElite,
    isCore,
    isPro,
    isFree,
    isActive,
    isOwner,
    loading,
    refetch,
    messageLimit,
    questLimit,
    startCheckout,
    changePlan,
    openPortal,
  };
}
