import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Loader2, Lock, Play, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAppData } from "@/contexts/AppDataContext";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import Powers from "@/components/abilities/Powers";
import { toast } from "@/hooks/use-toast";
import { NAVI_SKILL_UNLOCKS } from "@/lib/naviSkillUnlocks";

const db = supabase as any;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const IDEAS = ["Brief me on my day and the one quest to do first", "Plan my week from my open quests", "Tell me who is waiting on a reply from me"];

const EVERYONE: [string, string, string][] = [
  ["Run your quests, journal and skills", "Ask in chat", "/mavis"],
  ["Reminders, once or repeating", "Ask in chat", "/mavis"],
  ["Track habits, health and money", "Life", "/life"],
  ["Message, plan, spar and invite, with your OK", "Ask in chat", "/mavis"],
  ["Morning missions and evening check-in", "On your home screen", "/"],
  ["Remembers you, and lets you edit it", "What Navi Knows", "/memory"],
];

// Level milestones: real abilities first, then how Navi talks with you.
const LADDER = [
  { level: 1, name: "Standing order", text: "One thing Navi does on its own, on a schedule" },
  { level: 5, name: "Second standing order", text: "Two schedules at once" },
  { level: 5, name: "Weekly patterns", text: "Habits, sleep and spending, this week against last" },
  { level: 15, name: "Sleep and mood", text: "Shows what your sleep does to your mood" },
  { level: 10, name: "Field research", text: "Standing orders can search the web and cite sources" },
  { level: 15, name: "Third standing order", text: "Three schedules at once" },
  { level: 30, name: "Five standing orders", text: "Five schedules at once" },
  ...NAVI_SKILL_UNLOCKS.map((s) => ({ level: s.level, name: s.skillName, text: s.description })),
].sort((a, b) => a.level - b.level);

interface Order { id: string; ask: string; cadence: string; hour: number; weekday: number; web: boolean; next_run: string; last_report: string | null }
const clock = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const field = "bg-muted border border-border rounded px-2 py-2 text-xs font-mono text-foreground outline-none";

export default function AbilitiesPage() {
  const { user } = useAuth();
  const { profile } = useAppData();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [limits, setLimits] = useState<{ level: number; slots: number; web: boolean } | null>(null);
  const [ask, setAsk] = useState("");
  const [cadence, setCadence] = useState("daily");
  const [hour, setHour] = useState(8);
  const [weekday, setWeekday] = useState(1);
  const [web, setWeb] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [list, lim] = await Promise.all([
      db.from("navi_orders").select("*").order("created_at"),
      db.rpc("order_limits"),
    ]);
    setOrders(list.data ?? []);
    setLimits(Array.isArray(lim.data) ? lim.data[0] ?? null : lim.data);
  }, []);
  useEffect(() => { if (user) load(); }, [user, load]);

  const level = limits?.level ?? Math.max(profile.operator_level ?? 1, profile.navi_level ?? 1);
  const full = !!limits && (orders?.length ?? 0) >= limits.slots;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ask.trim().length < 3) return;
    setBusy("add");
    const { error } = await db.rpc("create_order", { p_ask: ask, p_cadence: cadence, p_hour: hour, p_weekday: weekday, p_web: web });
    setBusy(null);
    if (error) { toast({ title: "Not set", description: error.message, variant: "destructive" }); return; }
    setAsk(""); setWeb(false);
    load();
  };

  const runNow = async (id: string) => {
    setBusy(id);
    const { error } = await supabase.functions.invoke("navi-orders", { body: { id } });
    if (error) {
      const detail = await (error as any).context?.json?.().catch(() => null);
      toast({ title: "Couldn't run it", description: detail?.error ?? "Try again in a minute.", variant: "destructive" });
    }
    await load();
    setBusy(null);
  };

  const remove = async (id: string) => {
    const { error } = await db.from("navi_orders").delete().eq("id", id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    load();
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <PageHeader title="NAVI ABILITIES" subtitle={`${profile.navi_name} // LEVEL ${level}`} />

      <Powers level={level} />

      <HudCard title="STANDING ORDERS">
        <p className="text-xs font-body text-muted-foreground mb-3">
          Tell {profile.navi_name} what to do on a schedule. It reports here and alerts you.
          {limits && ` ${orders?.length ?? 0} of ${limits.slots} in use.`}
        </p>
        {orders === null && <Loader2 className="animate-spin text-primary" size={16} />}
        <div className="space-y-2">
          {orders?.map((o) => (
            <div key={o.id} className="rounded border border-border bg-muted/30 p-3 space-y-1">
              <div className="flex items-start gap-2">
                <p className="flex-1 text-sm font-body">{o.ask}</p>
                <button onClick={() => runNow(o.id)} disabled={busy !== null} aria-label={`Run now: ${o.ask}`} className="p-1 text-primary disabled:opacity-40">
                  {busy === o.id ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                </button>
                <button onClick={() => remove(o.id)} aria-label={`Remove: ${o.ask}`} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
              </div>
              <p className="text-[10px] font-mono text-muted-foreground">
                {o.cadence === "weekly" ? `Every ${DAYS[o.weekday]}` : o.cadence === "weekdays" ? "Weekdays" : "Daily"} at {clock(o.hour)}{o.web ? " · web research" : ""}
              </p>
              {o.last_report && <p className="text-xs font-body whitespace-pre-wrap break-words border-t border-border pt-2">{o.last_report}</p>}
            </div>
          ))}
        </div>
        {!full && orders !== null && (
          <form onSubmit={add} className="mt-3 space-y-2">
            <input aria-label="What should Navi do?" value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={300} placeholder="What should I do?" className={`${field} w-full text-sm font-body`} />
            <div className="flex flex-wrap gap-1">
              {IDEAS.map((i) => (
                <button type="button" key={i} onClick={() => setAsk(i)} className="text-[10px] font-mono border border-border rounded px-2 py-1 text-muted-foreground">{i}</button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="How often" value={cadence} onChange={(e) => setCadence(e.target.value)} className={field}>
                <option value="daily">Daily</option><option value="weekdays">Weekdays</option><option value="weekly">Weekly</option>
              </select>
              {cadence === "weekly" && (
                <select aria-label="Day" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} className={field}>
                  {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                </select>
              )}
              <select aria-label="Time" value={hour} onChange={(e) => setHour(Number(e.target.value))} className={field}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{clock(h)}</option>)}
              </select>
              <label className={`flex items-center gap-1 text-[10px] font-mono ${limits?.web ? "text-foreground" : "text-muted-foreground"}`}>
                <input type="checkbox" checked={web} disabled={!limits?.web} onChange={(e) => setWeb(e.target.checked)} />
                Search the web{limits && !limits.web ? " (level 10)" : ""}
              </label>
              <button type="submit" disabled={busy !== null || ask.trim().length < 3} className="ml-auto px-3 py-2 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono disabled:opacity-40">SET ORDER</button>
            </div>
          </form>
        )}
        {full && <p className="mt-3 text-[10px] font-mono text-muted-foreground">All slots are in use. Level up for more, or remove one.</p>}
      </HudCard>

      <HudCard title="EVERY NAVI CAN">
        {EVERYONE.map(([what, where, to]) => (
          <Link key={what} to={to} className="flex items-center gap-2 py-1.5 text-sm font-body">
            <Check size={12} className="text-primary shrink-0" />
            <span className="flex-1">{what}</span>
            <span className="text-[10px] font-mono text-muted-foreground underline">{where}</span>
          </Link>
        ))}
      </HudCard>

      <HudCard title="UNLOCKS AS YOU LEVEL">
        {LADDER.map((a) => (
          <div key={`${a.level}-${a.name}`} className={`flex items-start gap-2 py-1.5 ${level >= a.level ? "" : "opacity-50"}`}>
            {level >= a.level ? <Check size={12} className="text-primary mt-1 shrink-0" /> : <Lock size={12} className="mt-1 shrink-0" />}
            <div className="flex-1">
              <p className="text-sm font-body">{a.name}</p>
              <p className="text-[10px] font-mono text-muted-foreground">{a.text}</p>
            </div>
            <span className="text-[10px] font-mono text-muted-foreground">LV {a.level}</span>
          </div>
        ))}
        <p className="text-[10px] font-mono text-muted-foreground pt-2 border-t border-border">
          Elite adds three more standing orders, web research from level 1, calendar-aware days, campaigns and away missions.
        </p>
      </HudCard>
    </div>
  );
}
