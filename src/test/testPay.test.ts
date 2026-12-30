import { describe, expect, it } from "vitest";
import { testPaymentAllowed } from "../../supabase/functions/_shared/testPay";
const db = (admin: boolean) => ({ rpc: async () => ({ data: admin, error: null }) });
describe("test payments", () => {
  it("are for the admin only", async () => {
    expect(await testPaymentAllowed(db(false), "sandbox", "u")).toBe(false);
    expect(await testPaymentAllowed(db(true), "sandbox", "u")).toBe(true);
    expect(await testPaymentAllowed(db(false), "live", "u")).toBe(true);
    expect(await testPaymentAllowed({ rpc: async () => ({ data: null, error: { message: "x" } }) }, "sandbox", "u")).toBe(false);
  });
});
