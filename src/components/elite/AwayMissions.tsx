import { useCallback, useEffect, useState } from "react";
import { Compass, Loader2 } from "lucide-react";
import HudCard from "@/components/HudCard";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSubscription } from "@/hooks/useSubscription";
import { toast } from "@/hooks/use-toast";
import { elite } from "./elite";
import EliteLock from "./EliteLock";

interface Mission {
  id: string;
  ask: string;
  status: "running" | "done" | "failed";
  report: string | null;
  sources: { title: string; url: string }[];
  created_at: string;
}

// A mission that has not reported after ten minutes is not coming back.
const stale = (m: Mission) => m.status === "running" && Date.now() - Date.parse(m.created_at) > 10 * 60_000;

export default function AwayMissions() {
  const { isElite } = useSubscription();
  const [list, setList] = useState<Mission[]>([]);
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await (supabase as any).from("away_missions").select("id, ask, status, report, sources, created_at")
      .order("created_at", { ascending: false }).limit(5);
    setList(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const waiting = list.some((m) => m.status === "running" && !stale(m));
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [waiting, load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ask.trim().length < 5 || busy) return;
    setBusy(true);
    const res = await elite("away_start", { ask });
    setBusy(false);
    if (res.error) return toast({ title: "Navi didn't leave", description: res.error, variant: "destructive" });
    setAsk("");
    load();
  };

  const remove = async (id: string) => {
    await (supabase as any).from("away_missions").delete().eq("id", id);
    load();
  };

  return (
    <div className="mb-5">
      <HudCard title="AWAY MISSIONS" icon={<Compass size={14} />}>
        <div className="space-y-3">
          {!isElite ? (
            <EliteLock>Send your NAVI to research something while you're busy.</EliteLock>
          ) : (
            <form onSubmit={send} className="flex gap-2">
              <input value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={400} aria-label="What should NAVI find out?"
                placeholder="Find 3 beginner 5K races near me"
                className="min-w-0 flex-1 bg-muted border border-border rounded px-3 py-2 text-sm font-body text-foreground outline-none focus:border-primary/40" />
              <Button type="submit" size="sm" disabled={busy || ask.trim().length < 5} className="text-[10px] font-mono">SEND</Button>
            </form>
          )}
          {list.map((m) => (
            <div key={m.id} className="bg-muted/30 border border-border rounded px-3 py-2">
              <button onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id} className="w-full text-left">
                <p className="text-xs font-body">{m.ask}</p>
                <p className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                  {m.status === "running" && !stale(m) ? <><Loader2 size={10} className="animate-spin" /> Out looking. You can close the app.</>
                    : m.status === "done" ? "Back with a report. Tap to read."
                    : "Came back empty-handed."}
                </p>
              </button>
              {open === m.id && (m.status !== "running" || stale(m)) && (
                <div className="pt-2 space-y-2">
                  {m.report && <p className="whitespace-pre-wrap text-xs font-body">{m.report}</p>}
                  {m.sources?.length > 0 && (
                    <ol className="space-y-0.5">
                      {m.sources.map((s, i) => (
                        <li key={s.url} className="text-[10px] font-mono">
                          [{i + 1}] <a href={s.url} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline break-words">{s.title}</a>
                        </li>
                      ))}
                    </ol>
                  )}
                  <button onClick={() => remove(m.id)} className="text-[10px] font-mono text-muted-foreground hover:text-destructive">DELETE</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </HudCard>
    </div>
  );
}
