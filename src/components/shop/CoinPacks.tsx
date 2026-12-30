import { useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { COIN_PACKS } from "../../../supabase/functions/_shared/coinPacks";

/** Buy Cali Coins. The phone app stores require their own purchase system, so this is web only. */
export default function CoinPacks() {
  const [busy, setBusy] = useState<string | null>(null);
  if (Capacitor.isNativePlatform()) return null;

  const buy = async (pack: string) => {
    setBusy(pack);
    const { data, error } = await supabase.functions.invoke("buy-coins", { body: { pack } });
    if (data?.url) return window.location.assign(data.url);
    const body = await (error as any)?.context?.json?.().catch(() => null);
    toast({ title: "Couldn't start the payment", description: body?.error ?? "Nothing was charged.", variant: "destructive" });
    setBusy(null);
  };

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-mono text-muted-foreground tracking-widest">BUY CALI COINS</p>
      <div className="flex flex-wrap gap-2">
        {COIN_PACKS.map((p) => (
          <Button key={p.id} size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => buy(p.id)}>
            {p.coins} CC · ${(p.cents / 100).toFixed(2)}
          </Button>
        ))}
      </div>
      <p className="text-[10px] font-mono text-muted-foreground">Coins are used only inside Navi and have no cash value. They don't raise your daily AI allowance.</p>
    </div>
  );
}
