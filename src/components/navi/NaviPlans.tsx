import { useCallback, useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import HudCard from "@/components/HudCard";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

interface Plan {
  id: string;
  from_user: string;
  to_user: string;
  title: string;
  starts_at: string;
  status: "proposed" | "accepted" | "done";
  from_done: boolean;
  to_done: boolean;
}

const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const SLOTS = [["morning", "Morning 7-12"], ["lunch", "Lunch 12-2"], ["afternoon", "Afternoon 2-5"], ["evening", "Evening 5-9"]];
const when = (d: string) => new Date(d).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** `refresh` changes whenever a new plan is made elsewhere on the page. */
export default function NaviPlans({ name, refresh }: { name: (id: string) => string; refresh: number }) {
  const { user } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [slots, setSlots] = useState<string[]>(["afternoon", "evening"]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const db = supabase as any;
    const [p, a] = await Promise.all([
      db.from("navi_plans").select("id, from_user, to_user, title, starts_at, status, from_done, to_done")
        .in("status", ["proposed", "accepted", "done"])
        .gte("starts_at", new Date(Date.now() - 48 * 3_600_000).toISOString())
        .order("starts_at"),
      db.from("navi_availability").select("days, slots").maybeSingle(),
    ]);
    setPlans((p.data ?? []).filter((x: Plan) => x.status !== "proposed" || new Date(x.starts_at).getTime() > Date.now()));
    if (a.data) { setDays(a.data.days); setSlots(a.data.slots); }
  }, []);
  useEffect(() => { if (user) load(); }, [user, load, refresh]);

  const call = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true);
    const { error } = await (supabase as any).rpc(fn, args);
    setBusy(false);
    if (error) toast({ title: "That didn't work", description: error.message, variant: "destructive" });
    load();
  };

  const saveTimes = async (nextDays: number[], nextSlots: string[]) => {
    setDays(nextDays);
    setSlots(nextSlots);
    const { error } = await (supabase as any).from("navi_availability")
      .upsert({ user_id: user!.id, days: nextDays, slots: nextSlots, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
  };
  const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const chip = (on: boolean) => `text-[10px] font-mono px-2 py-1.5 rounded border ${on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`;
  const small = "text-[10px] font-mono";

  return (
    <HudCard title="MISSIONS TOGETHER" icon={<CalendarClock size={14} />} glow>
      <div className="space-y-2">
        {plans.length === 0 && (
          <p className="text-[10px] font-mono text-muted-foreground">Tap a NAVI and plan one. Your NAVIs find a time you're both free.</p>
        )}
        {plans.map((p) => {
          const mine = p.from_user === user?.id;
          const iDid = mine ? p.from_done : p.to_done;
          const started = new Date(p.starts_at).getTime() <= Date.now();
          return (
            <div key={p.id} className="bg-muted/30 border border-border rounded px-3 py-2">
              <p className="text-xs font-body">{p.title}</p>
              <p className="text-[10px] font-mono text-muted-foreground">
                with {name(mine ? p.to_user : p.from_user)} · {when(p.starts_at)}
                {p.status === "done" ? " · COMPLETE" : p.status === "proposed" && mine ? " · waiting for a yes" : iDid ? " · waiting on your partner" : ""}
              </p>
              <div className="flex flex-wrap gap-2 pt-1.5 empty:hidden">
                {p.status === "proposed" && !mine && (
                  <>
                    <Button size="sm" disabled={busy} onClick={() => call("answer_plan", { p_plan: p.id, p_accept: true })} className={small}>I'M IN</Button>
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => call("another_plan_time", { p_plan: p.id })} className={small}>ANOTHER TIME</Button>
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => call("answer_plan", { p_plan: p.id, p_accept: false })} className={small}>NO</Button>
                  </>
                )}
                {p.status === "accepted" && started && !iDid && (
                  <Button size="sm" disabled={busy} onClick={() => call("finish_plan", { p_plan: p.id })} className={small}>I DID IT</Button>
                )}
                {((p.status === "proposed" && mine) || (p.status === "accepted" && !p.from_done && !p.to_done)) && (
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => call("cancel_plan", { p_plan: p.id })} className={small}>CANCEL</Button>
                )}
              </div>
            </div>
          );
        })}
        <button onClick={() => setEditing((v) => !v)} aria-expanded={editing} className="text-[10px] font-mono text-primary hover:underline">
          {editing ? "HIDE MY FREE TIMES" : "MY FREE TIMES"}
        </button>
        {editing && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d, i) => <button key={d} aria-pressed={days.includes(i)} onClick={() => saveTimes(flip(days, i), slots)} className={chip(days.includes(i))}>{d}</button>)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SLOTS.map(([id, label]) => <button key={id} aria-pressed={slots.includes(id)} onClick={() => saveTimes(days, flip(slots, id))} className={chip(slots.includes(id))}>{label}</button>)}
            </div>
            <p className="text-[10px] font-mono text-muted-foreground">Only used to pick a time. Friends never see your schedule.</p>
          </div>
        )}
      </div>
    </HudCard>
  );
}
