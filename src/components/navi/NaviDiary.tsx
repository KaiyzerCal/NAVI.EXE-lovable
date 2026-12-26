import { useCallback, useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

interface Entry { day: string; content: string }

export default function NaviDiary() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [writing, setWriting] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  const load = useCallback(async () => {
    const { data } = await (supabase as any).from("navi_diary").select("day, content").order("day", { ascending: false }).limit(14);
    setEntries(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const write = async () => {
    setWriting(true);
    const { data, error } = await supabase.functions.invoke("navi-persona", { body: { action: "diary" } });
    setWriting(false);
    if (error || !data?.entry) return toast({ title: "Your NAVI couldn't write just now", description: "Try again in a moment.", variant: "destructive" });
    load();
  };

  const remove = async (day: string) => {
    await (supabase as any).from("navi_diary").delete().eq("day", day);
    load();
  };

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-mono text-muted-foreground">Only you can read this.</p>
      {!entries.some((e) => e.day === today) && (
        <Button variant="outline" size="sm" onClick={write} disabled={writing} className="text-[10px] font-mono">
          {writing ? <Loader2 size={12} className="animate-spin" /> : "READ TODAY'S ENTRY"}
        </Button>
      )}
      {entries.map((e) => (
        <div key={e.day} className="bg-muted/30 border border-border rounded px-3 py-2">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-mono text-primary">{e.day}</span>
            <button onClick={() => remove(e.day)} aria-label="Delete entry" className="text-muted-foreground hover:text-destructive"><Trash2 size={11} /></button>
          </div>
          <p className="text-xs font-body text-foreground mt-1 leading-relaxed">{e.content}</p>
        </div>
      ))}
    </div>
  );
}
