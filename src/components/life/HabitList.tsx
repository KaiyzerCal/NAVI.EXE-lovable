import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Flame, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import HudCard from "@/components/HudCard";
import { toast } from "@/hooks/use-toast";

const db = supabase as any;
interface Habit { id: string; name: string; due_today: boolean; done_today: boolean; streak: number }

/** Habits with a tap to check off. On the home screen only today's show, and nothing if there are none. */
export default function HabitList({ todayOnly = false }: { todayOnly?: boolean }) {
  const { user } = useAuth();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await db.rpc("my_habits");
    setHabits(Array.isArray(data) ? data : []);
  }, []);
  useEffect(() => {
    if (!user) return;
    load();
    window.addEventListener("navi-life", load);
    return () => window.removeEventListener("navi-life", load);
  }, [user, load]);

  const toggle = async (h: Habit) => {
    setBusy(true);
    const { error } = await db.rpc("check_habit", { p_name: h.name, p_done: !h.done_today });
    if (error) toast({ title: "Not saved", description: error.message, variant: "destructive" });
    await load();
    setBusy(false);
  };
  const remove = async (h: Habit) => {
    if (!window.confirm(`Stop tracking "${h.name}"? Its streak is deleted.`)) return;
    const { error } = await db.from("habits").delete().eq("id", h.id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    load();
  };

  const shown = todayOnly ? habits.filter((h) => h.due_today) : habits;
  if (todayOnly && !shown.length) return null;
  return (
    <HudCard title={todayOnly ? "TODAY'S HABITS" : "YOUR HABITS"}>
      {!shown.length && <p className="text-xs font-body text-muted-foreground">No habits yet. Add one below, or tell your Navi.</p>}
      {shown.map((h) => (
        <div key={h.id} className="flex items-center gap-2 py-1">
          <button onClick={() => toggle(h)} disabled={busy} aria-label={`${h.done_today ? "Uncheck" : "Check off"} ${h.name}`} aria-pressed={h.done_today}
            className={`w-6 h-6 shrink-0 rounded border flex items-center justify-center ${h.done_today ? "bg-primary border-primary text-primary-foreground" : "border-border"}`}>
            {h.done_today && <Check size={14} />}
          </button>
          <span className={`flex-1 min-w-0 truncate text-sm font-body ${h.done_today ? "text-muted-foreground line-through" : ""}`}>{h.name}</span>
          {h.streak > 0 && <span className="flex items-center gap-0.5 text-[10px] font-mono text-primary"><Flame size={10} />{h.streak}</span>}
          {!todayOnly && <button onClick={() => remove(h)} aria-label={`Stop tracking ${h.name}`} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 size={12} /></button>}
        </div>
      ))}
      {todayOnly && <Link to="/life" className="text-[10px] font-mono text-muted-foreground underline">All habits, health and money</Link>}
    </HudCard>
  );
}
