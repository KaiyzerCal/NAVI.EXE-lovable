import { useCallback, useEffect, useState } from "react";
import { Flame } from "lucide-react";
import HudCard from "@/components/HudCard";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const db = supabase as any;

type Duo = { id: string; partner: string; name: string; status: string; incoming: boolean; streak: number; mine: boolean; theirs: boolean };
type Friend = { id: string; display_name: string | null; navi_name: string | null };

/** A streak two friends keep together. `compact` shows only today's state. */
export default function DuoStreaks({ compact = false }: { compact?: boolean }) {
  const [duos, setDuos] = useState<Duo[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pick, setPick] = useState("");

  const load = useCallback(async () => {
    const { data } = await db.rpc("my_duos");
    setDuos(Array.isArray(data) ? data : []);
    if (compact) return;
    const circle = await db.rpc("my_circle");
    setFriends(Array.isArray(circle.data) ? circle.data : []);
  }, [compact]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: string, args: object, done?: string) => {
    const { error } = await db.rpc(fn, args);
    if (error) return toast({ title: "Couldn't do that", description: error.message, variant: "destructive" });
    if (done) toast({ title: done });
    setPick("");
    load();
  };

  const rows = duos.map((d) => (
    <div key={d.id} className="flex flex-wrap items-center gap-2 text-xs font-body">
      <Flame size={12} className={d.streak ? "text-neon-amber" : "text-muted-foreground"} />
      {d.status === "active" ? (
        <span className="min-w-0 flex-1">
          {d.streak}-day duo with {d.name}. You {d.mine ? "✓" : "not yet"}, them {d.theirs ? "✓" : "not yet"}.
        </span>
      ) : d.incoming ? (
        <>
          <span className="min-w-0 flex-1">{d.name} wants a duo streak.</span>
          <Button size="sm" onClick={() => run("answer_duo", { p_duo: d.id, p_accept: true }, "Duo started")} className="text-[10px] font-mono">ACCEPT</Button>
          <Button size="sm" variant="ghost" onClick={() => run("answer_duo", { p_duo: d.id, p_accept: false })} className="text-[10px] font-mono">NO</Button>
        </>
      ) : (
        <span className="min-w-0 flex-1 text-muted-foreground">Waiting for {d.name} to accept.</span>
      )}
      {!compact && d.status === "active" && (
        <button onClick={() => run("end_duo", { p_duo: d.id })} className="text-[10px] font-mono text-muted-foreground hover:text-destructive">END</button>
      )}
    </div>
  ));

  if (compact) return duos.length ? <div className="space-y-1">{rows}</div> : null;

  const free = friends.filter((f) => !duos.some((d) => d.partner === f.id));
  return (
    <HudCard title="DUO STREAKS" icon={<Flame size={14} />} className="mb-6">
      <div className="space-y-2">
        <p className="text-[10px] font-mono text-muted-foreground">
          It grows on days you both finish a quest or a habit. Codex for both at 3, 7, 14, 30, 60 and 100 days.
        </p>
        {rows}
        {free.length > 0 ? (
          <div className="flex gap-2">
            <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Duo partner"
              className="min-w-0 flex-1 rounded border border-border bg-muted px-2 py-2 text-xs">
              <option value="">Choose a friend</option>
              {free.map((f) => <option key={f.id} value={f.id}>{f.display_name || f.navi_name || "Operator"}</option>)}
            </select>
            <Button size="sm" disabled={!pick} onClick={() => run("invite_duo", { p_friend: pick }, "Duo invite sent")} className="text-[10px] font-mono">INVITE</Button>
          </div>
        ) : duos.length === 0 && <p className="text-xs font-body text-muted-foreground">Add a friend to start one.</p>}
      </div>
    </HudCard>
  );
}
