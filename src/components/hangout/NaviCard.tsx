import { useEffect, useState } from "react";
import { Loader2, Sparkles, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

/** What your Navi is allowed to bring into hangouts, and what it remembers from them. */
export default function NaviCard() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<{ id: string; content: string }[]>([]);
  const db = supabase as any;

  useEffect(() => {
    if (!user) return;
    db.from("navi_persona").select("content, shared").eq("user_id", user.id).maybeSingle()
      .then(({ data }: any) => { if (data) { setText(data.content); setShared(data.shared); } });
    db.from("navi_hangout_memories").select("id, content").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10)
      .then(({ data }: any) => setNotes(data ?? []));
  }, [user?.id]);

  const fail = (title: string, description?: string) => toast({ title, description, variant: "destructive" });

  const draft = async () => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("navi-persona", { body: {} });
    setBusy(false);
    if (error || !data?.card) return fail("Navi couldn't write it", data?.error ?? error?.message);
    setText(data.card);
    toast({ title: "Draft ready", description: "Edit it, then save to share. Nothing is shared yet." });
  };

  const save = async (share: boolean) => {
    if (!user) return;
    setBusy(true);
    const { error } = await db.from("navi_persona").upsert({ user_id: user.id, content: text.trim().slice(0, 600), shared: share, updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) return fail("Couldn't save", error.message);
    setShared(share);
    toast({ title: share ? "Your Navi will use this card" : "Stopped sharing" });
  };

  const forget = async (id: string) => {
    const { error } = await db.from("navi_hangout_memories").delete().eq("id", id);
    if (error) return fail("Couldn't delete", error.message);
    setNotes((n) => n.filter((x) => x.id !== id));
  };

  return (
    <section className="rounded-lg border border-border bg-card p-3 mb-4">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="w-full flex items-center justify-between text-xs font-mono">
        <span className="text-primary">MY NAVI'S CARD</span>
        <span className="text-muted-foreground">{shared ? "SHARING" : "NOT SHARED"} {open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <p className="text-xs font-body text-muted-foreground">
            Who your Navi is and what you're into. Friends, party and guild members can learn this from the conversation.
          </p>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={600} rows={5} aria-label="Navi card"
            placeholder="I'm a night-owl strategist. My operator is into running and building things..."
            className="w-full rounded border border-border bg-background p-2 text-sm font-body" />
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={draft} className="inline-flex items-center gap-1 px-3 py-2 rounded border border-border text-[11px] font-mono disabled:opacity-50">
              {busy ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} WRITE IT FOR ME
            </button>
            <button disabled={busy || !text.trim()} onClick={() => save(true)} className="px-3 py-2 rounded border border-primary/40 bg-primary/10 text-primary text-[11px] font-mono disabled:opacity-50">SAVE AND SHARE</button>
            {shared && <button disabled={busy} onClick={() => save(false)} className="px-3 py-2 rounded border border-border text-[11px] font-mono text-muted-foreground">STOP SHARING</button>}
          </div>
          {notes.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-mono text-muted-foreground">WHAT YOUR NAVI REMEMBERS</p>
              {notes.map((n) => (
                <div key={n.id} className="flex items-start justify-between gap-2 text-xs font-body">
                  <span>{n.content}</span>
                  <button onClick={() => forget(n.id)} aria-label="Delete memory" className="p-1 text-muted-foreground hover:text-destructive"><Trash2 size={12} /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
