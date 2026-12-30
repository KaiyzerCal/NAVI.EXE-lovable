import { useAppData } from "@/contexts/AppDataContext";
import { supabase } from "@/integrations/supabase/client";
import { useOwner } from "@/hooks/useOwner";
import { useNavigate } from "react-router-dom";
import { getStripeEnvironment } from "@/lib/stripe";

export type SubscriptionTier = "free" | "core" | "elite";

export function useSubscription() {
  const { profile, isReady, refetchProfile } = useAppData() as any;
  const isOwner = useOwner();
  const navigate = useNavigate();

  const rawTier = (profile as any).subscription_tier ?? "free";
  // Owners are always treated as elite regardless of DB value.
  const tier: SubscriptionTier = isOwner ? "elite" : (rawTier as SubscriptionTier);

  const isElite = tier === "elite";
  const isCore  = tier === "core" || isElite;
  const isPro   = isCore; // backwards-compat alias
  const isFree  = !isCore;
  const isActive = isCore;

  const loading = !isReady;
  // Must stay in sync with navi-chat/index.ts's FREE_LIMIT.
  const messageLimit = isFree ? 15 : Infinity;
  const questLimit   = isFree ? 3  : Infinity;

  async function startCheckout(checkoutTier: "core" | "elite" = "core") {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Not logged in");

    // UpgradePage renders the embedded checkout for this selection. Keeping
    // every upgrade entry point on that page avoids redirect-based checkout.
    navigate(`/upgrade?checkout=${checkoutTier}`);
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

  async function refetch() {
    if (typeof refetchProfile === "function") await refetchProfile();
  }

  return {
    tier,
    subscription: null as { current_period_end?: string | null; cancel_at_period_end?: boolean | null } | null,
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
    openPortal,
  };
}
