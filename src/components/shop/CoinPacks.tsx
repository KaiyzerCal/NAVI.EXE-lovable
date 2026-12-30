import { useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Button } from "@/components/ui/button";
import { StripeEmbeddedCheckout } from "@/components/StripeEmbeddedCheckout";
import { useOwner } from "@/hooks/useOwner";
import { getStripeEnvironment, isPaymentsConfigured } from "@/lib/stripe";
import { COIN_PACKS } from "../../../supabase/functions/_shared/coinPacks";

/** Buy Cali Coins. Web only, because the phone app stores require their own purchase system. */
export default function CoinPacks() {
  const [pack, setPack] = useState<(typeof COIN_PACKS)[number]["id"] | null>(null);
  const isOwner = useOwner();
  if (Capacitor.isNativePlatform() || !isPaymentsConfigured()) return null;
  const testing = getStripeEnvironment() === "sandbox";
  if (testing && !isOwner) return null; // until real payments are on, only the owner can try it

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-mono text-muted-foreground tracking-widest">BUY CALI COINS{testing && " · TEST MODE"}</p>
      <div className="flex flex-wrap gap-2">
        {COIN_PACKS.map((p) => (
          <Button key={p.id} size="sm" variant={pack === p.id ? "default" : "outline"} onClick={() => setPack(pack === p.id ? null : p.id)}>
            {p.coins} CC · ${(p.cents / 100).toFixed(2)}
          </Button>
        ))}
      </div>
      {pack && <StripeEmbeddedCheckout key={pack} priceId={pack} returnUrl={`${window.location.origin}/shop?coins=success&session_id={CHECKOUT_SESSION_ID}`} />}
      <p className="text-[10px] font-mono text-muted-foreground">Coins are used only inside Navi and have no cash value. They don't raise your daily AI allowance.</p>
    </div>
  );
}
