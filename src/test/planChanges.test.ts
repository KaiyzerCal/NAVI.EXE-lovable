import { describe, expect, it } from "vitest";
import { planChangeFor, priceIdForTier, tierForPriceId } from "../../supabase/functions/_shared/planChanges";

describe("plan changes", () => {
  it("starts a new plan from checkout when the user is free", () => {
    expect(planChangeFor("free", "core")).toBe("checkout");
    expect(planChangeFor("free", "elite")).toBe("checkout");
  });

  it("upgrades Core to Elite immediately", () => {
    expect(planChangeFor("core", "elite")).toBe("upgrade");
  });

  it("schedules Elite to Core as a downgrade", () => {
    expect(planChangeFor("elite", "core")).toBe("downgrade");
  });

  it("does not create a change for the current plan", () => {
    expect(planChangeFor("core", "core")).toBe("same");
    expect(planChangeFor("elite", "elite")).toBe("same");
  });

  it("uses the stable monthly price IDs in both directions", () => {
    expect(priceIdForTier("core")).toBe("core_monthly");
    expect(priceIdForTier("elite")).toBe("elite_monthly");
    expect(tierForPriceId("core_monthly")).toBe("core");
    expect(tierForPriceId("elite_monthly")).toBe("elite");
    expect(tierForPriceId("price_unknown")).toBeNull();
  });
});
