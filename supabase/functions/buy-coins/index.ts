// Starts a one-time Stripe checkout for a coin pack. Coins are added by stripe-webhook once paid.
import Stripe from "https://esm.sh/stripe@14";
import { getAuthedUser } from "../_shared/auth.ts";
import { packById } from "../_shared/coinPacks.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const user = await getAuthedUser(req);
    if (!user) return reply({ error: "Please sign in" }, 401);
    const pack = packById((await req.json().catch(() => ({})))?.pack);
    if (!pack) return reply({ error: "Unknown coin pack" }, 400);

    const key = Deno.env.get("STRIPE_SECRET_KEY");
    const appUrl = Deno.env.get("APP_URL");
    // Without the webhook secret a payment would be taken and no coins would arrive.
    if (!key || !appUrl || !Deno.env.get("STRIPE_WEBHOOK_SECRET")) return reply({ error: "Coin purchases aren't open yet" }, 503);

    const metadata = { kind: "coins", supabase_user_id: user.id, pack: pack.id, coins: String(pack.coins) };
    const session = await new Stripe(key, { apiVersion: "2024-06-20" }).checkout.sessions.create({
      mode: "payment",
      customer_email: user.email,
      line_items: [{
        price_data: { currency: "usd", product_data: { name: `${pack.coins} Cali Coins`, description: "For use inside Navi" }, unit_amount: pack.cents },
        quantity: 1,
      }],
      metadata,
      payment_intent_data: { metadata },
      success_url: `${appUrl}/shop?coins=success`,
      cancel_url: `${appUrl}/shop?coins=cancelled`,
    });
    return reply({ url: session.url });
  } catch (e) {
    console.error("[buy-coins]", e instanceof Error ? e.message : e);
    return reply({ error: "Couldn't start the payment. Nothing was charged." }, 500);
  }
});
