import { useState } from "react";
import { BellRing } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { usePushNotifications } from "@/hooks/usePushNotifications";

export const PUSH_UNSUPPORTED_HINT =
  "For phone alerts, open NAVI.EXE's website in your browser and add it to your home screen (on iPhone this is required), then turn alerts on there.";

// A stored notification to yourself goes through the same path as a real one.
export async function sendTestAlert() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  const { error } = await (supabase as any).from("notifications").insert({
    user_id: data.user.id,
    type: "GENERIC",
    title: "Test alert",
    body: "Alerts are working on this device.",
    metadata: { url: "/settings" },
  });
  if (error) toast({ title: "Test failed", description: error.message, variant: "destructive" });
}

/** Shown until this device has alerts on. */
export default function PushPrompt({ dismissible = false }: { dismissible?: boolean }) {
  const push = usePushNotifications();
  const [hidden, setHidden] = useState(() => dismissible && localStorage.getItem("navi_push_later") === "1");
  if (push.checking || push.subscribed || hidden) return null;
  return (
    <div className="mb-4 p-3 rounded-lg border border-primary/30 bg-primary/5 flex items-center gap-3">
      <BellRing size={16} className="text-primary shrink-0" />
      <div className="flex-1">
        <p className="text-xs font-body">{push.supported ? "Turn on alerts so messages and your Navi can reach you when the app is closed." : PUSH_UNSUPPORTED_HINT}</p>
        {push.error && <p className="text-[10px] font-mono text-destructive mt-1">{push.error}</p>}
      </div>
      {push.supported && (
        <button onClick={push.subscribe} className="px-3 py-2 rounded text-xs font-mono bg-primary/10 border border-primary/30 text-primary">
          TURN ON
        </button>
      )}
      {dismissible && (
        <button onClick={() => { localStorage.setItem("navi_push_later", "1"); setHidden(true); }} className="text-[10px] font-mono text-muted-foreground">
          LATER
        </button>
      )}
    </div>
  );
}
