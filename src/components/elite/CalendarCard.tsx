import { useCallback, useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import HudCard from "@/components/HudCard";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSubscription } from "@/hooks/useSubscription";
import { toast } from "@/hooks/use-toast";
import { elite } from "./elite";
import EliteLock from "./EliteLock";

export default function CalendarCard() {
  const { isElite } = useSubscription();
  const [status, setStatus] = useState<{ synced_at: string | null; error: string | null } | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await (supabase as any).rpc("calendar_status");
    setStatus(data?.[0] ?? null);
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (action: string, body: Record<string, unknown> = {}) => {
    setBusy(true);
    const res = await elite(action, body);
    setBusy(false);
    if (res.error) toast({ title: "Calendar not connected", description: res.error, variant: "destructive" });
    else {
      setUrl("");
      toast({ title: action === "calendar_disconnect" ? "Calendar removed" : "Calendar connected" });
    }
    load();
  };

  return (
    <HudCard title="CALENDAR" icon={<CalendarDays size={14} />}>
      {status ? (
        <div className="space-y-2">
          <p className="text-xs font-body">
            Connected. NAVI plans missions around your day.
            {status.synced_at && <span className="text-muted-foreground"> Last read {new Date(status.synced_at).toLocaleString()}.</span>}
          </p>
          {status.error && <p role="alert" className="text-[11px] font-mono text-destructive">{status.error}</p>}
          <Button variant="outline" size="sm" disabled={busy} onClick={() => run("calendar_disconnect")} className="text-[10px] font-mono">DISCONNECT</Button>
        </div>
      ) : !isElite ? (
        <EliteLock>NAVI plans your day around your calendar.</EliteLock>
      ) : (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (url.trim()) run("calendar_connect", { url }); }}>
          <p className="text-[11px] font-mono text-muted-foreground">
            Paste your calendar's private link. Google: Settings, pick your calendar, "Secret address in iCal format". Apple: share the calendar as public and copy the link. Outlook: publish the calendar and copy the ICS link.
          </p>
          <div className="flex gap-2">
            <input type="password" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Private calendar link"
              placeholder="https://calendar.google.com/calendar/ical/..."
              className="min-w-0 flex-1 bg-muted border border-border rounded px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary/40" />
            <Button type="submit" size="sm" disabled={busy || !url.trim()} className="text-[10px] font-mono">{busy ? "READING" : "CONNECT"}</Button>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground">
            NAVI only reads it. Event names and times go to the AI that writes your plans. Friends never see them.
          </p>
        </form>
      )}
    </HudCard>
  );
}
