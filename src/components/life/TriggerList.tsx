import { useCallback, useEffect, useState } from "react";
import { BellRing, Trash2 } from "lucide-react";
import HudCard from "@/components/HudCard";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

type Trigger = { id: string; kind: Kind; category: string | null; threshold: number | null; hour: number | null };
type Kind = "budget" | "habits_left" | "streak_risk" | "low_sleep";
const db = supabase as any;
const input = "min-w-0 rounded border border-border bg-muted px-2 py-2 text-sm font-body text-foreground outline-none";
const clock = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: "numeric" });

const describe = (t: Trigger) =>
  t.kind === "budget" ? `${t.category ?? "Total"} spending reaches ${Number(t.threshold)}% of budget`
  : t.kind === "low_sleep" ? `I log under ${Number(t.threshold)} hours of sleep`
  : `${t.kind === "habits_left" ? "habits are still open" : "my streak is at risk"} at ${clock(t.hour ?? 20)}`;

/** "Warn me if..." */
export default function TriggerList() {
  const [list, setList] = useState<Trigger[]>([]);
  const [kind, setKind] = useState<Kind>("streak_risk");
  const [value, setValue] = useState("");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const timed = kind === "habits_left" || kind === "streak_risk";

  const load = useCallback(async () => {
    const { data } = await db.from("navi_triggers").select("id, kind, category, threshold, hour").order("created_at");
    setList(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const n = value === "" ? null : Number(value);
    const { error } = await db.rpc("add_trigger", {
      p_kind: kind, p_threshold: timed ? null : n, p_category: kind === "budget" ? category : null, p_hour: timed ? n : null,
    });
    setBusy(false);
    if (error) return toast({ title: "Couldn't set that", description: error.message, variant: "destructive" });
    setValue(""); setCategory("");
    load();
  };

  const remove = async (id: string) => {
    const { error } = await db.from("navi_triggers").delete().eq("id", id);
    if (error) return toast({ title: "Couldn't remove it", description: error.message, variant: "destructive" });
    load();
  };

  return (
    <HudCard title="WARN ME IF" icon={<BellRing size={14} />} glow>
      <div className="space-y-2">
        {list.map((t) => (
          <div key={t.id} className="flex items-center gap-2 text-sm font-body">
            <span className="flex-1 min-w-0">{describe(t)}</span>
            <button type="button" onClick={() => remove(t.id)} aria-label="Remove warning" className="p-1 text-muted-foreground hover:text-destructive"><Trash2 size={12} /></button>
          </div>
        ))}
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <select value={kind} onChange={(e) => { setKind(e.target.value as Kind); setValue(""); }} aria-label="What to watch" className={`${input} flex-1 basis-40`}>
            <option value="streak_risk">My streak is at risk</option>
            <option value="habits_left">Habits are still open</option>
            <option value="budget">I'm close to a budget</option>
            <option value="low_sleep">I slept too little</option>
          </select>
          {kind === "budget" && <input value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Budget category" placeholder="Category (blank = all)" className={`${input} w-40`} />}
          <input type="number" value={value} onChange={(e) => setValue(e.target.value)} className={`${input} w-28`}
            aria-label={timed ? "Hour, 0 to 23" : kind === "budget" ? "Percent of budget" : "Hours of sleep"}
            placeholder={timed ? "Hour (20)" : kind === "budget" ? "% (100)" : "Hours (6)"} />
          <button disabled={busy} className="shrink-0 px-3 py-2 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono disabled:opacity-40">SET</button>
        </form>
        <p className="text-[10px] font-mono text-muted-foreground">Hours use a 24 hour clock in your time zone. Turn on alerts to get these outside the app.</p>
      </div>
    </HudCard>
  );
}
