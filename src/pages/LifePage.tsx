import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import ProgressBar from "@/components/ProgressBar";
import TriggerList from "@/components/life/TriggerList";
import HabitList from "@/components/life/HabitList";
import { toast } from "@/hooks/use-toast";

const db = supabase as any;
const field = "bg-muted border border-border rounded px-2 py-2 text-sm font-body text-foreground outline-none min-w-0";
const button = "px-3 py-2 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono disabled:opacity-40";
const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const HEALTH = [
  { kind: "sleep", label: "Sleep", unit: "hours" },
  { kind: "water", label: "Water", unit: "cups" },
  { kind: "weight", label: "Weight", unit: "lb" },
  { kind: "mood", label: "Mood", unit: "1 to 5" },
];
// The operator's own calendar day, as YYYY-MM-DD.
const today = () => new Date().toLocaleDateString("en-CA");
const money = (n: number) => `$${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export default function LifePage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<"habits" | "health" | "money">("habits");
  const [logs, setLogs] = useState<any[]>([]);
  const [goals, setGoals] = useState<any[]>([]);
  const [spends, setSpends] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [savings, setSavings] = useState<any[]>([]);
  const [insights, setInsights] = useState<string[]>([]);
  const [form, setForm] = useState<Record<string, string>>({});
  const [days, setDays] = useState([0, 1, 2, 3, 4, 5, 6]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const val = (k: string) => form[k] ?? "";

  const load = useCallback(async () => {
    const month = today().slice(0, 8) + "01";
    const [l, g, s, b, v, i] = await Promise.all([
      db.from("health_logs").select("*").order("created_at", { ascending: false }).limit(100),
      db.from("health_goals").select("*"),
      db.from("money_entries").select("*").gte("day", month).order("created_at", { ascending: false }).limit(500),
      db.from("money_budgets").select("*"),
      db.from("savings_goals").select("*").order("created_at"),
      db.rpc("life_insights"),
    ]);
    setLogs(l.data ?? []); setGoals(g.data ?? []); setSpends(s.data ?? []); setBudgets(b.data ?? []); setSavings(v.data ?? []);
    setInsights(Array.isArray(i.data) ? i.data : []);
  }, []);
  useEffect(() => {
    if (!user) return;
    load();
    window.addEventListener("navi-life", load);
    return () => window.removeEventListener("navi-life", load);
  }, [user, load]);

  /** Runs a save, clears its inputs and refreshes. */
  const save = async (fn: string, args: Record<string, unknown>, clear: string[]) => {
    const { error } = await db.rpc(fn, args);
    if (error) { toast({ title: "Not saved", description: error.message, variant: "destructive" }); return; }
    setForm((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !clear.includes(k))));
    window.dispatchEvent(new Event("navi-life"));
  };
  const submit = (fn: string, args: () => Record<string, unknown>, clear: string[]) => (e: React.FormEvent) => {
    e.preventDefault();
    if (clear.some((k) => !val(k).trim() && k !== "note")) return;
    save(fn, args(), clear);
  };
  const remove = async (table: string, match: Record<string, string>) => {
    const { error } = await db.from(table).delete().match(match);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    load();
  };

  const spentBy = spends.reduce<Record<string, number>>((m, e) => ({ ...m, [e.category]: (m[e.category] ?? 0) + Number(e.amount) }), {});
  const categories = [...new Set([...budgets.map((b) => b.category), ...Object.keys(spentBy)])];

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <PageHeader title="LIFE" subtitle="Habits, health and money. Only you and your Navi." />
      <div className="flex gap-2" role="tablist">
        {(["habits", "health", "money"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`flex-1 py-2 rounded border text-[10px] font-mono uppercase ${tab === t ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}>{t}</button>
        ))}
      </div>

      {insights.length > 0 && (
        <HudCard title="PATTERNS">
          {insights.map((i) => <p key={i} className="text-xs font-body py-0.5">{i}</p>)}
        </HudCard>
      )}

      {tab === "habits" && (
        <>
          <HabitList />
          <HudCard title="ADD A HABIT">
            <form className="space-y-2" onSubmit={submit("add_habit", () => ({ p_name: val("habit"), p_days: days }), ["habit"])}>
              <div className="flex gap-2">
                <input aria-label="Habit" value={val("habit")} onChange={set("habit")} maxLength={80} placeholder="Stretch for 10 minutes" className={`${field} flex-1`} />
                <button type="submit" disabled={!val("habit").trim() || !days.length} className={button}>ADD</button>
              </div>
              <div className="flex gap-1" aria-label="Days">
                {DAYS.map((d, n) => (
                  <button type="button" key={n} aria-pressed={days.includes(n)} aria-label={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][n]}
                    onClick={() => setDays((x) => (x.includes(n) ? x.filter((y) => y !== n) : [...x, n]))}
                    className={`w-8 h-8 rounded border text-[10px] font-mono ${days.includes(n) ? "border-primary text-primary bg-primary/10" : "border-border text-muted-foreground"}`}>{d}</button>
                ))}
              </div>
            </form>
          </HudCard>
        </>
      )}

      {tab === "health" && (
        <>
          <HudCard title="LOG TODAY">
            {HEALTH.map(({ kind, label, unit }) => {
              const mine = logs.filter((l) => l.kind === kind);
              const now = kind === "water"
                ? mine.filter((l) => l.day === today()).reduce((n, l) => n + Number(l.value), 0) || null
                : mine[0]?.value ?? null;
              const goal = goals.find((g) => g.kind === kind)?.target;
              return (
                <div key={kind} className="py-2 border-b border-border last:border-0 space-y-1">
                  <p className="text-sm font-body">{label}
                    <span className="text-[10px] font-mono text-muted-foreground"> · {now === null ? "nothing yet" : `${kind === "water" ? "today" : "latest"} ${now} ${kind === "mood" ? "of 5" : unit}`}{goal ? ` · goal ${goal}` : ""}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input aria-label={`${label} (${unit})`} type="number" inputMode="decimal" step="any" value={val(kind)} onChange={set(kind)} placeholder={unit} className={`${field} w-24`} />
                    <button onClick={() => val(kind) && save("log_health", { p_kind: kind, p_value: Number(val(kind)) }, [kind])} disabled={!val(kind)} className={button}>LOG</button>
                    {kind !== "mood" && (
                      <button onClick={() => val(kind) && save("set_health_goal", { p_kind: kind, p_target: Number(val(kind)) }, [kind])} disabled={!val(kind)} className={button}>SET GOAL</button>
                    )}
                  </div>
                </div>
              );
            })}
          </HudCard>
          {logs.length > 0 && (
            <HudCard title="RECENT">
              {logs.slice(0, 15).map((l) => (
                <div key={l.id} className="flex items-center gap-2 text-xs font-body py-0.5">
                  <span className="flex-1">{l.kind} {l.value}</span>
                  <span className="text-[10px] font-mono text-muted-foreground">{l.day}</span>
                  <button onClick={() => remove("health_logs", { id: l.id })} aria-label={`Delete ${l.kind} ${l.value} on ${l.day}`} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 size={12} /></button>
                </div>
              ))}
            </HudCard>
          )}
        </>
      )}

      {tab === "money" && (
        <>
          <HudCard title="LOG SPENDING">
            <form className="flex flex-wrap gap-2" onSubmit={submit("log_spend", () => ({ p_amount: Number(val("amount")), p_category: val("category"), p_note: val("note") || null }), ["amount", "category", "note"])}>
              <input aria-label="Amount" type="number" inputMode="decimal" step="0.01" min="0.01" value={val("amount")} onChange={set("amount")} placeholder="$" className={`${field} w-24`} />
              <input aria-label="Category" value={val("category")} onChange={set("category")} maxLength={40} placeholder="food" className={`${field} w-28`} />
              <input aria-label="Note" value={val("note")} onChange={set("note")} maxLength={120} placeholder="note (optional)" className={`${field} flex-1 basis-32`} />
              <button type="submit" disabled={!val("amount") || !val("category").trim()} className={button}>LOG</button>
            </form>
          </HudCard>
          <HudCard title={`THIS MONTH · ${money(spends.reduce((n, e) => n + Number(e.amount), 0))}`}>
            {categories.map((c) => {
              const budget = budgets.find((b) => b.category === c);
              return (
                <div key={c} className="py-1">
                  <div className="flex items-center justify-between text-xs font-body">
                    <span>{c}</span>
                    <span className="flex items-center gap-1">{money(spentBy[c] ?? 0)}{budget ? ` of ${money(budget.monthly)}` : ""}
                      {budget && <button onClick={() => remove("money_budgets", { category: c })} aria-label={`Remove ${c} budget`} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 size={11} /></button>}
                    </span>
                  </div>
                  {budget && <ProgressBar showValue={false} value={Math.min(spentBy[c] ?? 0, budget.monthly)} max={Number(budget.monthly)} />}
                </div>
              );
            })}
            <form className="flex gap-2 pt-2" onSubmit={submit("set_budget", () => ({ p_category: val("bcat"), p_monthly: Number(val("bamt")) }), ["bcat", "bamt"])}>
              <input aria-label="Budget category" value={val("bcat")} onChange={set("bcat")} maxLength={40} placeholder="category" className={`${field} flex-1`} />
              <input aria-label="Monthly budget" type="number" min="1" value={val("bamt")} onChange={set("bamt")} placeholder="$ a month" className={`${field} w-28`} />
              <button type="submit" disabled={!val("bcat").trim() || !val("bamt")} className={button}>BUDGET</button>
            </form>
            {spends.slice(0, 10).map((e) => (
              <div key={e.id} className="flex items-center gap-2 text-xs font-body py-0.5">
                <span className="flex-1 min-w-0 truncate">{money(e.amount)} · {e.category}{e.note ? ` · ${e.note}` : ""}</span>
                <span className="text-[10px] font-mono text-muted-foreground">{e.day}</span>
                <button onClick={() => remove("money_entries", { id: e.id })} aria-label={`Delete ${money(e.amount)} ${e.category}`} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 size={12} /></button>
              </div>
            ))}
          </HudCard>
          <HudCard title="SAVINGS GOALS">
            {savings.map((g) => (
              <div key={g.id} className="py-1 space-y-1">
                <div className="flex items-center justify-between text-xs font-body">
                  <span>{g.name}</span>
                  <span className="flex items-center gap-1">{money(g.saved)} of {money(g.target)}
                    <button onClick={() => window.confirm(`Delete the goal "${g.name}"?`) && remove("savings_goals", { id: g.id })} aria-label={`Delete goal ${g.name}`} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 size={11} /></button>
                  </span>
                </div>
                <ProgressBar showValue={false} value={Math.min(Number(g.saved), Number(g.target))} max={Number(g.target)} />
                <form className="flex gap-2" onSubmit={submit("add_to_savings", () => ({ p_name: g.name, p_amount: Number(val(`s${g.id}`)) }), [`s${g.id}`])}>
                  <input aria-label={`Add to ${g.name}`} type="number" step="0.01" value={val(`s${g.id}`)} onChange={set(`s${g.id}`)} placeholder="$" className={`${field} w-24`} />
                  <button type="submit" disabled={!val(`s${g.id}`)} className={button}>ADD</button>
                </form>
              </div>
            ))}
            <form className="flex gap-2 pt-2" onSubmit={submit("add_savings_goal", () => ({ p_name: val("goal"), p_target: Number(val("target")) }), ["goal", "target"])}>
              <input aria-label="Saving for" value={val("goal")} onChange={set("goal")} maxLength={80} placeholder="saving for..." className={`${field} flex-1`} />
              <input aria-label="Target amount" type="number" min="1" value={val("target")} onChange={set("target")} placeholder="$ target" className={`${field} w-28`} />
              <button type="submit" disabled={!val("goal").trim() || !val("target")} className={button}>NEW GOAL</button>
            </form>
          </HudCard>
        </>
      )}

      <TriggerList />
    </div>
  );
}
