import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

/** Settings: people you've blocked, with a way to undo it. */
export default function BlockedList() {
  const [rows, setRows] = useState<{ id: string; name: string }[]>([]);

  const load = async () => {
    const { data } = await (supabase as any).from("user_blocks").select("blocked_id");
    const ids = (data ?? []).map((r: any) => r.blocked_id);
    if (!ids.length) return setRows([]);
    const { data: people } = await (supabase as any).from("public_profiles").select("id, display_name").in("id", ids);
    setRows(ids.map((id: string) => ({ id, name: people?.find((p: any) => p.id === id)?.display_name ?? "Operator" })));
  };
  useEffect(() => { load(); }, []);

  const unblock = async (id: string) => {
    const { error } = await (supabase as any).from("user_blocks").delete().eq("blocked_id", id);
    if (error) return toast({ title: "Couldn't unblock", description: error.message, variant: "destructive" });
    load();
  };

  if (!rows.length) return null;
  return (
    <section className="rounded-lg border border-border bg-card p-4 space-y-2">
      <h2 className="text-xs font-mono text-muted-foreground">BLOCKED PEOPLE</h2>
      {rows.map((r) => (
        <div key={r.id} className="flex items-center justify-between">
          <span className="text-sm font-body">{r.name}</span>
          <button onClick={() => unblock(r.id)} className="text-[10px] font-mono text-primary px-2 py-1 border border-primary/30 rounded">UNBLOCK</button>
        </div>
      ))}
    </section>
  );
}
