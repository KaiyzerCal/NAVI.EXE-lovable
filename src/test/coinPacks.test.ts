import { describe, expect, it } from "vitest";
import { coinCredit, packById } from "../../supabase/functions/_shared/coinPacks";

const paid = { id: "cs_1", payment_status: "paid", amount_total: 199, payment_intent: "pi_1", metadata: { kind: "coins", supabase_user_id: "u", pack: "cali_coins_25_pack", coins: "25" } };

describe("coin purchases", () => {
  it("credits a paid coin checkout", () => {
    expect(coinCredit(paid)).toMatchObject({ p_session: "cs_1", p_user: "u", p_coins: 25, p_cents: 199, p_intent: "pi_1" });
  });
  it("credits nothing unpaid, and never treats a subscription as coins", () => {
    expect(coinCredit({ ...paid, payment_status: "unpaid" })).toBeNull();
    expect(coinCredit({ ...paid, metadata: { supabase_user_id: "u", tier: "elite" } })).toBeNull();
  });
  it("sells only listed packs", () => {
    expect(packById("cali_coins_70_pack")?.coins).toBe(70);
    expect(packById("cali_coins_1000000_pack")).toBeUndefined();
  });
});
