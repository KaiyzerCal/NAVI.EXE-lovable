import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { type StripeEnv, createStripeClient, verifyWebhook } from "../_shared/stripe.ts";
import { tierForPriceId } from "../_shared/planChanges.ts";
import { testPaymentAllowed } from "../_shared/testPay.ts";
import { coinCredit } from "../_shared/coinPacks.ts";

let _supabase: ReturnType<typeof createClient> | null = null;
function getSupabase() {
  if (!_supabase) {
    _supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
  }
  return _supabase;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function setTier(userId: string, tier: "free" | "core" | "elite") {
  const { error } = await getSupabase()
    .from("profiles")
    .update({ subscription_tier: tier })
    .eq("id", userId);
  if (error) throw error;
}

function customerIdOf(obj: any): string {
  return typeof obj?.customer === "string" ? obj.customer : obj?.customer?.id ?? "";
}

function tierFromSubscription(sub: any): "core" | "elite" {
  const price = sub?.items?.data?.[0]?.price;
  const priceId = price?.lookup_key ?? price?.metadata?.lovable_external_id ?? price?.id;
  // The actual price is authoritative: metadata.tier can still describe the
  // old plan while a scheduled downgrade is waiting for renewal.
  return tierForPriceId(priceId) ?? (sub?.metadata?.tier === "elite" ? "elite" : "core");
}

// A test payment changes nobody's plan except the admin's.
async function userIdForSubscription(sub: any, env: StripeEnv): Promise<string | null> {
  const userId = await subscriptionOwner(sub, env);
  return userId && (await testPaymentAllowed(getSupabase(), env, userId)) ? userId : null;
}

async function subscriptionOwner(sub: any, env: StripeEnv): Promise<string | null> {
  if (sub?.metadata?.userId) return sub.metadata.userId;
  const customerId = customerIdOf(sub);
  if (!customerId) return null;

  const stripe = createStripeClient(env);
  const customer = await stripe.customers.retrieve(customerId);
  if (customer.deleted) return null;
  return customer.metadata?.userId ?? customer.metadata?.supabase_user_id ?? null;
}

async function upsertSubscriptionRow(sub: any, userId: string, env: StripeEnv) {
  const item = sub?.items?.data?.[0];
  const price = item?.price;
  const periodStart = item?.current_period_start ?? sub?.current_period_start;
  const periodEnd = item?.current_period_end ?? sub?.current_period_end;
  const productId = typeof price?.product === "string" ? price.product : price?.product?.id ?? "";
  const customerId = customerIdOf(sub);
  const currentTier = tierFromSubscription(sub);
  const pendingTier = sub?.metadata?.pending_tier === "core" || sub?.metadata?.pending_tier === "elite"
    ? sub.metadata.pending_tier
    : null;

  const row = {
    user_id: userId,
    stripe_customer_id: customerId,
    stripe_subscription_id: sub.id,
    product_id: productId,
    price_id: price?.lookup_key ?? price?.metadata?.lovable_external_id ?? price?.id ?? "",
    status: sub.status,
    current_period_start: periodStart ? new Date(periodStart * 1000).toISOString() : null,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: sub.cancel_at_period_end || false,
    pending_tier: pendingTier && pendingTier !== currentTier ? pendingTier : null,
    environment: env,
    updated_at: new Date().toISOString(),
  };

  const { error } = await getSupabase()
    .from("subscriptions")
    .upsert(row, { onConflict: "stripe_subscription_id" });
  if (error) throw error;
}

async function handleSubscriptionCreatedOrUpdated(sub: any, env: StripeEnv) {
  const userId = await userIdForSubscription(sub, env);
  if (!userId) {
    console.error("No userId found for subscription", sub?.id);
    return;
  }

  await upsertSubscriptionRow(sub, userId, env);
  if (sub.status === "active" || sub.status === "trialing") {
    await setTier(userId, tierFromSubscription(sub));
  } else if (sub.status === "canceled") {
    await setTier(userId, "free");
  }
}

async function handleSubscriptionDeleted(sub: any, env: StripeEnv) {
  const userId = await userIdForSubscription(sub, env);
  if (!userId) {
    console.error("No userId found for deleted subscription", sub?.id);
    return;
  }
  await upsertSubscriptionRow({ ...sub, status: "canceled" }, userId, env);
  await setTier(userId, "free");
}

async function creditCoins(session: any, env: StripeEnv) {
  const credit = coinCredit(session);
  if (!credit || !(await testPaymentAllowed(getSupabase(), env, credit.p_user))) return;
  const { error } = await getSupabase().rpc("credit_coins", { ...credit, p_env: env });
  if (error) throw error; // Stripe retries
}

// A full refund or a dispute takes unspent coins back. A part refund keeps them.
async function reverseCoins(charge: any, refundedInFull: boolean) {
  if (!refundedInFull || typeof charge?.payment_intent !== "string") return;
  const { error } = await getSupabase().rpc("reverse_coins", { p_intent: charge.payment_intent });
  if (error) throw error;
}

async function handleCheckoutSession(session: any, env: StripeEnv) {
  // One-time payments are never plans.
  if (session?.mode === "payment") return await creditCoins(session, env);
  if (session?.payment_status === "unpaid") return;
  const userId = session?.metadata?.userId;
  if (!userId || !(await testPaymentAllowed(getSupabase(), env, userId))) return;

  await setTier(userId, session?.metadata?.tier === "elite" ? "elite" : "core");
  if (typeof session.subscription === "string") {
    const stripe = createStripeClient(env);
    const sub = await stripe.subscriptions.retrieve(session.subscription);
    await upsertSubscriptionRow(sub, userId, env);
  }
}

async function handleWebhook(req: Request, env: StripeEnv) {
  const event = await verifyWebhook(req, env);

  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
      await handleSubscriptionCreatedOrUpdated(event.data.object, env);
      break;
    case "customer.subscription.deleted":
      await handleSubscriptionDeleted(event.data.object, env);
      break;
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await handleCheckoutSession(event.data.object, env);
      break;
    case "charge.refunded":
      await reverseCoins(event.data.object, (event.data.object as any).refunded === true);
      break;
    case "charge.dispute.created":
      await reverseCoins(event.data.object, true);
      break;
    case "invoice.paid":
    case "invoice.payment_failed":
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      // Subscription lifecycle events above own plan access. These events are
      // acknowledged so payment retries and delayed-payment outcomes do not
      // repeatedly fail this endpoint.
      break;
    default:
      console.log("Unhandled event:", event.type);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const rawEnv = new URL(req.url).searchParams.get("env");
  if (rawEnv !== "sandbox" && rawEnv !== "live") {
    console.error("Webhook received with invalid or missing env query parameter:", rawEnv);
    return json({ received: true, ignored: "invalid env" });
  }

  try {
    await handleWebhook(req, rawEnv);
    return json({ received: true });
  } catch (error) {
    console.error("Webhook error:", error);
    return json({ error: "Webhook error" }, 400);
  }
});
