import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import SafetyMenu from "@/components/safety/SafetyMenu";

type Offer = { id: string; kind: "mission" | "routine"; from_user: string | null; from_navi: string; title: string; status: string };
type Routine = { id: string; title: string; content: string; teachable: boolean; learned_from_navi: string | null };

/** What the Navis want to do together, and the routines yours knows. */
export default function NaviOffers() {
  const { user } = useAuth();
  const db = supabase as any;
  const [offers, setOffers] = useState<Offer[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [steps, setSteps] = useState("");

  const load = async () => {
    if (!user) return;
    const [a, b] = await Promise.all([
      db.from("navi_offers").select("id, kind, from_user, from_navi, title, status").eq("user_id", user.id)
        .in("status", ["pending", "accepted"]).order("created_at", { ascending: false }).limit(10),
      db.from("navi_routines").select("id, title, content, teachable, learned_from_navi").eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);
    setOffers(a.data ?? []);
    setRoutines(b.data ?? []);
  };
  useEffect(() => { load(); }, [user?.id]);

  const fail = (t: string, description?: string) => toast({ title: t, description, variant: "destructive" });

  const answer = async (o: Offer, accept: boolean) => {
    const { data, error } = await db.rpc("answer_navi_offer", { p_offer_id: o.id, p_accept: accept });
    if (error) return fail("Couldn't answer", error.message);
    if (data === "started") toast({ title: "Mission started", description: "Find it in your Party." });
    if (data === "waiting") toast({ title: "You're in", description: "It starts when one more member says yes." });
    if (data === "learned") toast({ title: "Routine learned", description: "Ask your Navi to walk you through it." });
    load();
  };

  const add = async () => {
    const { error } = await db.from("navi_routines").insert({ title: title.trim(), content: steps.trim() });
    if (error) return fail("Couldn't save", error.code === "23505" ? "You already have one with that name." : error.message);
    setTitle(""); setSteps(""); load();
  };

  const change = async (q: PromiseLike<{ error: any }>) => {
    const { error } = await q;
    if (error) return fail("Couldn't save", error.message);
    load();
  };

  return (
    <>
      {offers.length > 0 && (
        <section className="rounded-lg border border-primary/30 bg-primary/5 p-3 mb-4 space-y-2" aria-label="Offers from the Navis">
          {offers.map((o) => (
            <div key={o.id} className="space-y-1">
              <p className="text-sm font-body">
                <span className="text-primary">{o.from_navi}</span> {o.kind === "mission" ? "suggests a shared mission:" : "can teach you a routine:"} <strong>{o.title}</strong>
                {o.kind === "routine" && <SafetyMenu type="hangout" contentId={o.id} userId={o.from_user ?? undefined} excerpt={o.title} />}
              </p>
              {o.status === "accepted" ? (
                <p className="text-[11px] font-mono text-muted-foreground">You're in. Waiting for one more member.</p>
              ) : (
                <div className="flex gap-2">
                  <button onClick={() => answer(o, true)} className="px-3 py-1.5 rounded border border-primary/40 bg-primary/10 text-primary text-[11px] font-mono">{o.kind === "mission" ? "I'M IN" : "LEARN IT"}</button>
                  <button onClick={() => answer(o, false)} className="px-3 py-1.5 rounded border border-border text-[11px] font-mono text-muted-foreground">NOT NOW</button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      <section className="rounded-lg border border-border bg-card p-3 mb-4">
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="w-full flex items-center justify-between text-xs font-mono">
          <span className="text-primary">ROUTINES MY NAVI KNOWS</span>
          <span className="text-muted-foreground">{routines.length} {open ? "▲" : "▼"}</span>
        </button>
        {open && (
          <div className="mt-3 space-y-3">
            {routines.map((r) => (
              <div key={r.id} className="border-b border-border pb-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-body font-semibold">{r.title}</p>
                  <button onClick={() => change(db.from("navi_routines").delete().eq("id", r.id))} aria-label="Delete routine" className="p-1 text-muted-foreground hover:text-destructive"><Trash2 size={12} /></button>
                </div>
                <p className="text-xs font-body text-muted-foreground whitespace-pre-wrap">{r.content}</p>
                {r.learned_from_navi ? (
                  <p className="text-[10px] font-mono text-muted-foreground mt-1">Learned from {r.learned_from_navi}</p>
                ) : (
                  <label className="mt-1 flex items-center gap-2 text-[11px] font-mono">
                    <input type="checkbox" checked={r.teachable} onChange={(e) => change(db.from("navi_routines").update({ teachable: e.target.checked }).eq("id", r.id))} />
                    My Navi may teach this to others
                  </label>
                )}
              </div>
            ))}
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} aria-label="Routine name" placeholder="Name, like Morning reset"
              className="w-full rounded border border-border bg-background p-2 text-sm font-body" />
            <textarea value={steps} onChange={(e) => setSteps(e.target.value)} maxLength={600} rows={3} aria-label="Routine steps" placeholder="The steps, one per line"
              className="w-full rounded border border-border bg-background p-2 text-sm font-body" />
            <button disabled={!title.trim() || !steps.trim()} onClick={add} className="px-3 py-2 rounded border border-primary/40 bg-primary/10 text-primary text-[11px] font-mono disabled:opacity-50">ADD ROUTINE</button>
          </div>
        )}
      </section>
    </>
  );
}
