import { useEffect, useState } from "react";
import { AlarmClock, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

type Reminder = { id: string; text: string; due_at: string; repeat?: string | null };

/** Upcoming reminders, with a box to add one and a way to cancel. */
export default function ReminderList() {
  const { user } = useAuth();
  const [items, setItems] = useState<Reminder[]>([]);
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  const [repeat, setRepeat] = useState("");

  const load = async () => {
    const { data } = await (supabase as any).from("reminders")
      .select("*").is("sent_at", null).order("due_at").limit(50);
    setItems(data ?? []);
  };
  useEffect(() => { if (user) load(); }, [user]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !when) return;
    // The picker gives this device's time; send it as an exact instant.
    const args = { p_text: text, p_when: new Date(when).toISOString() };
    const { error } = repeat
      ? await (supabase as any).rpc("add_repeating_reminder", { ...args, p_repeat: repeat })
      : await (supabase as any).rpc("add_reminder", args);
    if (error) { toast({ title: "Reminder not set", description: error.message, variant: "destructive" }); return; }
    setText(""); setWhen(""); setRepeat("");
    load();
  };

  const cancel = async (id: string) => {
    const { error } = await (supabase as any).from("reminders").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    load();
  };

  return (
    <section className="mb-4 rounded-lg border border-border bg-card p-3 space-y-2">
      <h2 className="flex items-center gap-1 text-[10px] font-mono text-primary"><AlarmClock size={10} /> REMINDERS</h2>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input aria-label="Remind me to" value={text} onChange={(e) => setText(e.target.value)} maxLength={160} placeholder="Remind me to..."
          className="min-w-0 flex-1 basis-40 bg-muted border border-border rounded px-3 py-2 text-sm font-body text-foreground outline-none focus:border-primary/40" />
        <input aria-label="When" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)}
          className="bg-muted border border-border rounded px-2 py-2 text-xs font-mono text-foreground outline-none" />
        <select aria-label="Repeat" value={repeat} onChange={(e) => setRepeat(e.target.value)}
          className="bg-muted border border-border rounded px-2 py-2 text-xs font-mono text-foreground outline-none">
          <option value="">Once</option><option value="daily">Daily</option><option value="weekdays">Weekdays</option><option value="weekly">Weekly</option>
        </select>
        <button type="submit" disabled={!text.trim() || !when}
          className="px-3 py-2 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono disabled:opacity-40">SET</button>
      </form>
      {items.map((r) => (
        <div key={r.id} className="flex items-center gap-2 text-sm font-body">
          <span className="min-w-0 flex-1 truncate">{r.text}{r.repeat && <span className="text-[10px] font-mono text-primary"> · {r.repeat}</span>}</span>
          <span className="text-[10px] font-mono text-muted-foreground">
            {new Date(r.due_at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </span>
          <button onClick={() => cancel(r.id)} aria-label={`Cancel reminder: ${r.text}`} className="p-1 text-muted-foreground hover:text-destructive"><X size={12} /></button>
        </div>
      ))}
    </section>
  );
}
