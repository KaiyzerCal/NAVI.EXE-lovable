import { useCallback, useMemo } from "react";
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from "@stripe/react-stripe-js";
import { getStripe, getStripeEnvironment, isPaymentsConfigured } from "@/lib/stripe";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  priceId: "core_monthly" | "elite_monthly" | "cali_coins_25_pack" | "cali_coins_70_pack" | "cali_coins_160_pack";
  returnUrl?: string;
}

export function StripeEmbeddedCheckout({ priceId, returnUrl }: Props) {
  const fetchClientSecret = useCallback(async (): Promise<string> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Please sign in to upgrade.");

    const { data, error } = await supabase.functions.invoke("create-checkout-session", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      body: {
        priceId,
        returnUrl: returnUrl ?? `${window.location.origin}/upgrade?success=1&session_id={CHECKOUT_SESSION_ID}`,
        environment: getStripeEnvironment(),
      },
    });
    if (error || !data?.clientSecret) {
      // The server's own words ("Payments aren't open yet") are in the response body.
      const body = await (error as any)?.context?.json?.().catch(() => null);
      throw new Error(body?.error || data?.error || error?.message || "Could not start checkout");
    }
    return data.clientSecret as string;
  }, [priceId, returnUrl]);

  const options = useMemo(() => ({ fetchClientSecret }), [fetchClientSecret]);

  if (!isPaymentsConfigured()) {
    return (
      <div className="rounded border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
        Checkout is not configured for this build yet.
      </div>
    );
  }

  return (
    <div id="checkout" className="rounded-md bg-background p-2">
      <EmbeddedCheckoutProvider stripe={getStripe()} options={options}>
        <EmbeddedCheckout />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
