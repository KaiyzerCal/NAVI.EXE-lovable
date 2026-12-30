import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import { type StripeEnv, createStripeClient } from "../_shared/stripe.ts";
import { planChangeFor, priceIdForTier, tierForPriceId, type PaidTier } from "../_shared/planChanges.ts";

const BodySchema = z.object({
  tier: z.enum(["core", "elite"]),
  environment: z.enum(["sandbox", "live"]),
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function priceKey(price: any): string {
  return price?.lookup_key ?? price?.metadata?.lovable_external_id ?? price?.id ?? "";
}

function periodEnd(sub: any): number | null {
  return sub?.items?.data?.[0]?.current_period_end ?? sub?.current_period_end ?? null;
}

function scheduleIdOf(sub: any): string | null {
  if (typeof sub?.schedule === "string") return sub.schedule;
  return sub?.schedule?.id ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace("Bearer ", "");
    if (!token) return json({ error: "Please sign in to change your plan." }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return json({ error: "Please sign in to change your plan." }, 401);

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { tier: targetTier, environment } = parsed.data;
    const env: StripeEnv = environment;

    const { data: row, error: rowError } = await supabase
      .from("subscriptions")
      .select("stripe_subscription_id")
      .eq("user_id", user.id)
      .eq("environment", env)
      .in("status", ["active", "trialing", "past_due"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (rowError) throw rowError;
    if (!row?.stripe_subscription_id) {
      return json({ error: "No active subscription found. Start a new plan from checkout.", code: "NO_SUBSCRIPTION" }, 404);
    }

    const stripe = createStripeClient(env);
    const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id);
    const item = sub.items.data[0];
    if (!item?.price) return json({ error: "Subscription has no plan item" }, 409);

    const currentTier: PaidTier = tierForPriceId(priceKey(item.price))
      ?? (sub.metadata?.tier === "elite" ? "elite" : "core");
    const change = planChangeFor(currentTier, targetTier);
    if (change === "same") {
      return json({ status: "unchanged", tier: currentTier, pendingTier: sub.metadata?.pending_tier ?? null });
    }
    if (change === "checkout") {
      return json({ error: "Start a new plan from checkout.", code: "NO_SUBSCRIPTION" }, 409);
    }

    const prices = await stripe.prices.list({ lookup_keys: [priceIdForTier(targetTier)] });
    const targetPrice = prices.data[0];
    if (!targetPrice) return json({ error: "Price not found" }, 404);
    const targetProductId = typeof targetPrice.product === "string" ? targetPrice.product : targetPrice.product.id;

    if (change === "upgrade") {
      // An existing schedule would otherwise conflict with an immediate change.
      const existingSchedule = scheduleIdOf(sub);
      if (existingSchedule) await stripe.subscriptionSchedules.release(existingSchedule);

      await stripe.subscriptions.update(sub.id, {
        items: [{ id: item.id, price: targetPrice.id, quantity: 1 }],
        // Charge only the prorated difference now, rather than creating a
        // second subscription or waiting for the next renewal.
        proration_behavior: "always_invoice",
        metadata: { ...sub.metadata, tier: targetTier, pending_tier: "" },
      });

      await supabase.from("subscriptions").update({
        price_id: priceIdForTier(targetTier),
        product_id: targetProductId,
        pending_tier: null,
        updated_at: new Date().toISOString(),
      }).eq("stripe_subscription_id", sub.id).eq("environment", env);
      await supabase.from("profiles").update({ subscription_tier: targetTier }).eq("id", user.id);

      return json({ status: "upgraded", tier: targetTier, effectiveAt: new Date().toISOString() });
    }

    if (sub.cancel_at_period_end) {
      return json({ error: "This subscription is already set to cancel. Start Core again after it ends." }, 409);
    }

    const currentPeriodEnd = periodEnd(sub);
    if (!currentPeriodEnd) return json({ error: "Subscription has no renewal date" }, 409);

    // Subscription schedules change the price at the renewal boundary without
    // creating a second subscription or issuing an immediate downgrade credit.
    const existingSchedule = scheduleIdOf(sub);
    const schedule = existingSchedule
      ? await stripe.subscriptionSchedules.retrieve(existingSchedule)
      : await stripe.subscriptionSchedules.create({ from_subscription: sub.id });
    const now = Math.floor(Date.now() / 1000);
    const currentPhase = schedule.phases.find((phase: any) =>
      phase.start_date <= now && (!phase.end_date || phase.end_date > now)
    ) ?? schedule.phases[0];
    const phaseStart = currentPhase?.start_date ?? now;

    await stripe.subscriptionSchedules.update(schedule.id, {
      end_behavior: "release",
      proration_behavior: "none",
      phases: [
        {
          start_date: phaseStart,
          end_date: currentPeriodEnd,
          items: [{ price: item.price.id, quantity: 1 }],
        },
        {
          start_date: currentPeriodEnd,
          items: [{ price: targetPrice.id, quantity: 1 }],
        },
      ],
      metadata: { ...schedule.metadata, userId: user.id, pending_tier: targetTier },
    });
    await stripe.subscriptions.update(sub.id, {
      metadata: { ...sub.metadata, pending_tier: targetTier },
    });
    await supabase.from("subscriptions").update({
      pending_tier: targetTier,
      updated_at: new Date().toISOString(),
    }).eq("stripe_subscription_id", sub.id).eq("environment", env);

    return json({
      status: "downgrade_scheduled",
      tier: targetTier,
      effectiveAt: new Date(currentPeriodEnd * 1000).toISOString(),
    });
  } catch (error) {
    console.error("Plan change error:", error);
    return json({ error: error instanceof Error ? error.message : "Could not change plan" }, 500);
  }
});
