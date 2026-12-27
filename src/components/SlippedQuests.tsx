import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAppData } from "@/contexts/AppDataContext";
import { toast } from "@/hooks/use-toast";
import { nextSlot } from "@/lib/nextSlot";

const db = supabase as any;

/** Navi follows up on quests that sat too long, with a new time one tap away. */
export default function SlippedQuests() {
  const { quests, toggleQuest } = useAppData();
  const [slipped, setSlipped] = useState<{ id: string; name: string }[]>([]);

  const load = useCallback(async () => {
    const { data } = await db.rpc("slipped_quests");
    setSlipped(Array.isArray(data) ? data : []);
  }, []);
  useEffect(() => { load(); }, [load, quests]);

  const move = async (id: string, when: Date) => {
    const { error } = await db.rpc("reschedule_quest", { p_quest: id, p_when: when.toISOString() });
    if (error) return toast({ title: "Couldn't reschedule", description: error.message, variant: "destructive" });
    toast({ title: "Rescheduled", description: `I'll remind you ${when.toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" })}.` });
    load();
  };

  if (!slipped.length) return null;
  const slot = nextSlot(new Date());
  return (
    <div className="space-y-2">
      <h3 className="text-[10px] font-mono tracking-widest text-neon-amber">THESE SLIPPED</h3>
      {slipped.map((q) => (
        <div key={q.id} className="flex flex-wrap items-center gap-2 text-xs font-body">
          <span className="min-w-0 flex-1 truncate">{q.name}</span>
          <button onClick={() => move(q.id, slot.at)} className="px-2 py-1.5 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono">{slot.label}</button>
          <button onClick={() => toggleQuest(q.id)} className="px-2 py-1.5 rounded border border-border text-muted-foreground text-[10px] font-mono">DID IT</button>
        </div>
      ))}
    </div>
  );
}
