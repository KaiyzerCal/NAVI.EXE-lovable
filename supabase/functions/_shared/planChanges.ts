export type PaidTier = "core" | "elite";
export type PlanTier = "free" | PaidTier;
export type PlanChange = "checkout" | "upgrade" | "downgrade" | "same";
export type PlanPriceId = "core_monthly" | "elite_monthly";

export function priceIdForTier(tier: PaidTier): PlanPriceId {
  return tier === "elite" ? "elite_monthly" : "core_monthly";
}

export function tierForPriceId(priceId: string | null | undefined): PaidTier | null {
  if (priceId === "elite_monthly") return "elite";
  if (priceId === "core_monthly") return "core";
  return null;
}

export function planChangeFor(currentTier: PlanTier, targetTier: PaidTier): PlanChange {
  if (currentTier === "free") return "checkout";
  if (currentTier === targetTier) return "same";
  return currentTier === "core" && targetTier === "elite" ? "upgrade" : "downgrade";
}
