import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

/** One tap for a reminder at a given time. */
export default function RemindButton({ text, at, label }: { text: string; at: Date; label: string }) {
  const [state, setState] = useState<"idle" | "busy" | "set">("idle");
  const set = async () => {
    setState("busy");
    const { error } = await (supabase as any).rpc("add_reminder", { p_text: text, p_when: at.toISOString() });
    setState(error ? "idle" : "set");
    if (error) return toast({ title: "Couldn't set it", description: error.message, variant: "destructive" });
    toast({ title: "Reminder set", description: at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) });
  };
  return (
    <Button variant="outline" size="sm" disabled={state !== "idle"} onClick={set} className="text-[10px] font-mono">
      {state === "set" ? "REMINDER SET" : label}
    </Button>
  );
}
