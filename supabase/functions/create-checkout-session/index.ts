import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import type Stripe from "https://esm.sh/stripe@22.0.2";
import { type StripeEnv, createStripeClient } from "../_shared/stripe.ts";
import { testPaymentAllowed } from "../_shared/testPay.ts";
import { packById } from "../_shared/coinPacks.ts";

const BodySchema = z.object({
  priceId: z.enum(["core_monthly", "elite_monthly", "cali_coins_25_pack", "cali_coins_70_pack", "cali_coins_160_pack"]),
  returnUrl: z.string().url().max(2048),
  environment: z.enum(["sandbox", "live"]),
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Resolve by userId metadata first, then email, so repeat checkouts reuse one
// customer and later subscription/portal reads can find it by userId.
async function resolveOrCreateCustomer(
  stripe: ReturnType<typeof createStripeClient>,
  options: { email?: string; userId?: string },
): Promise<string> {
  if (options.userId && !/^[a-zA-Z0-9_-]+$/.test(options.userId)) {
    throw new Error("Invalid userId");
  }
  if (options.userId) {
    const found = await stripe.customers.search({
      query: `metadata['userId']:'${options.userId}'`,
      limit: 1,
    });
    if (found.data.length) return found.data[0].id;
  }
  if (options.email) {
    const existing = await stripe.customers.list({ email: options.email, limit: 1 });
    if (existing.data.length) {
      const customer = existing.data[0];
      if (options.userId && customer.metadata?.userId !== options.userId) {
        await stripe.customers.update(customer.id, {
          metadata: { ...customer.metadata, userId: options.userId },
        });
      }
      return customer.id;
    }
  }
  const created = await stripe.customers.create({
    ...(options.email && { email: options.email }),
    ...(options.userId && { metadata: { userId: options.userId } }),
  });
  return created.id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace("Bearer ", "");
    if (!token) return json({ error: "Please sign in to upgrade." }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return json({ error: "Please sign in to upgrade." }, 401);

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: parsed.error.flatten().fieldErrors }, 400);
    }
    const { priceId, returnUrl, environment } = parsed.data;
    const env: StripeEnv = environment;
    if (!(await testPaymentAllowed(supabase, env, user.id))) {
      return json({ error: "Payments aren't open yet. Nothing was charged." }, 403);
    }
    const stripe = createStripeClient(env);

    const prices = await stripe.prices.list({ lookup_keys: [priceId] });
    if (!prices.data.length) return json({ error: "Price not found" }, 404);
    const stripePrice = prices.data[0];
    const isRecurring = stripePrice.type === "recurring";

    const customerId = await resolveOrCreateCustomer(stripe, {
      email: user.email ?? undefined,
      userId: user.id,
    });
    // Coins carry no userId or tier, so nothing can read a coin purchase as a plan.
    const pack = packById(priceId);
    const tier = priceId === "elite_monthly" ? "elite" : "core";
    const metadata = pack
      ? { kind: "coins", supabase_user_id: user.id, pack: pack.id, coins: String(pack.coins), managed_payments: "true" }
      : { userId: user.id, tier, managed_payments: "true" };

    // The seller is in the US and these are digital software subscriptions,
    // so new checkout sessions use full compliance handling. Do not add
    // automatic_tax or other conflicting parameters alongside this setting.
    const sessionParams = {
      customer: customerId,
      line_items: [{ price: stripePrice.id, quantity: 1 }],
      mode: isRecurring ? "subscription" : "payment",
      ui_mode: "embedded_page",
      return_url: returnUrl,
      managed_payments: { enabled: true },
      metadata,
      ...(isRecurring && {
        subscription_data: { metadata: { userId: user.id, tier } },
      }),
    } as Stripe.Checkout.SessionCreateParams;

    const session = await stripe.checkout.sessions.create(sessionParams);
    if (!session.client_secret) throw new Error("Checkout did not return a client secret");

    return json({ clientSecret: session.client_secret });
  } catch (error) {
    console.error("Checkout error:", error);
    return json({ error: error instanceof Error ? error.message : "Could not start checkout" }, 500);
  }
});
