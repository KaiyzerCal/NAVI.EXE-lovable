// Cali Coins sold for money. Prices live here only. No imports, so the app and tests can read it.
export const COIN_PACKS = [
  { id: "cali_coins_25_pack", coins: 25, cents: 199 },
  { id: "cali_coins_70_pack", coins: 70, cents: 499 },
  { id: "cali_coins_160_pack", coins: 160, cents: 999 },
] as const;

export const packById = (id: unknown) => COIN_PACKS.find((p) => p.id === id);

/** What a finished Stripe checkout should credit, or null if it isn't a paid coin purchase. */
export function coinCredit(session: any) {
  const m = session?.metadata ?? {};
  const coins = Number(m.coins);
  if (m.kind !== "coins" || session.payment_status !== "paid" || !m.supabase_user_id || !Number.isInteger(coins) || coins <= 0) return null;
  return {
    p_session: session.id as string,
    p_user: m.supabase_user_id as string,
    p_pack: String(m.pack),
    p_coins: coins,
    p_cents: Number(session.amount_total ?? 0),
    p_intent: typeof session.payment_intent === "string" ? session.payment_intent : null,
  };
}
