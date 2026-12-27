import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAppData } from "@/contexts/AppDataContext";
import { toast } from "@/hooks/use-toast";

const box = "w-full min-w-0 rounded border border-border bg-background px-3 py-2 text-sm font-body";
const btn = "shrink-0 px-3 py-2 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono disabled:opacity-50";

/** Say what you did and Navi turns it into a finished quest, after you confirm. */
function QuickCapture() {
  const { refetchProfile, refetchQuests } = useAppData() as any;
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<{ name: string; xp: number; note: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const read = async () => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("navi-capture", { body: { text } });
    setBusy(false);
    if (error || data?.error) {
      const detail = data?.error ?? (await (error as any)?.context?.json?.().catch(() => null))?.error;
      toast({ title: detail ?? "Navi couldn't read that. Try again.", variant: "destructive" });
      return;
    }
    setDraft(data);
  };

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("capture_activity", { p_name: draft.name, p_xp: draft.xp, p_note: draft.note });
    setBusy(false);
    if (error) return toast({ title: error.message, variant: "destructive" });
    toast({ title: `Logged: +${data} XP` });
    setDraft(null);
    setText("");
    refetchProfile?.();
    refetchQuests?.();
  };

  if (draft) {
    return (
      <div className="rounded border border-primary/30 p-2 space-y-2">
        <p className="text-sm font-body">{draft.name} <span className="text-[10px] font-mono text-muted-foreground">+{draft.xp} XP</span></p>
        {draft.note && <p className="text-xs font-body text-muted-foreground">Journal: {draft.note}</p>}
        <div className="flex gap-2">
          <button onClick={save} disabled={busy} className={btn}>LOG IT</button>
          <button onClick={() => setDraft(null)} className="px-3 py-2 text-[10px] font-mono text-muted-foreground">CANCEL</button>
        </div>
      </div>
    );
  }
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim().length > 2) read(); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label="Quick log" placeholder="Did something? e.g. I ran 3 miles" className={box} />
      <button disabled={busy || text.trim().length < 3} className={btn}>{busy ? <Loader2 size={12} className="animate-spin" /> : "LOG"}</button>
    </form>
  );
}

/** From 6 PM, or from the evening notification: let go of what won't happen and set up tomorrow. */
function EveningCheckIn() {
  const { quests, createQuest, deleteQuest } = useAppData() as any;
  const [params, setParams] = useSearchParams();
  const today = new Date().toDateString();
  const [done, setDone] = useState(() => localStorage.getItem("navi_checkin") === today);
  const [drop, setDrop] = useState<string[]>([]);
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const open = quests.filter((q: any) => q.type === "Daily" && !q.completed).slice(0, 8);
  const asked = params.get("checkin") === "1";
  if (!asked && (done || new Date().getHours() < 18 || !open.length)) return null;

  const close = () => {
    localStorage.setItem("navi_checkin", today);
    setDone(true);
    params.delete("checkin");
    setParams(params, { replace: true });
  };

  const save = async () => {
    setBusy(true);
    try {
      for (const id of drop) await deleteQuest(id);
      if (next.trim() && !(await createQuest({ name: next.trim().slice(0, 60), type: "Daily", total: 1, xp_reward: 30 }))) return;
      toast({ title: "Tomorrow is set" });
      close();
    } catch (e: any) {
      toast({ title: e?.message ?? "Couldn't save that", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded border border-neon-amber/40 p-3 space-y-2">
      <p className="text-[10px] font-mono text-neon-amber">EVENING CHECK-IN</p>
      {open.length > 0 && <p className="text-xs font-body text-muted-foreground">Still open. Untick anything you want to let go of.</p>}
      {open.map((q: any) => (
        <label key={q.id} className="flex items-center gap-2 text-sm font-body">
          <input type="checkbox" checked={!drop.includes(q.id)}
            onChange={() => setDrop((d) => d.includes(q.id) ? d.filter((x) => x !== q.id) : [...d, q.id])} />
          <span className="min-w-0 truncate">{q.name}</span>
        </label>
      ))}
      <input value={next} onChange={(e) => setNext(e.target.value)} maxLength={60} aria-label="Tomorrow's one big thing" placeholder="Tomorrow's one big thing (optional)" className={box} />
      <div className="flex gap-2">
        <button onClick={save} disabled={busy} className={btn}>{drop.length ? `SAVE, DROP ${drop.length}` : "SAVE"}</button>
        <button onClick={close} className="px-3 py-2 text-[10px] font-mono text-muted-foreground">NOT TONIGHT</button>
      </div>
    </div>
  );
}

/** Last week's league prize, waiting to be collected. */
function LeaguePrize() {
  const { user } = useAuth();
  const { refetchProfile } = useAppData() as any;
  const [prize, setPrize] = useState<{ prize: number; place: number } | null>(null);
  useEffect(() => {
    if (!user) return;
    (supabase as any).rpc("league_board").then(({ data }: any) => data?.prize && setPrize({ prize: data.prize, place: data.last_place }));
  }, [user]);
  if (!prize) return null;
  return (
    <button className={btn} onClick={async () => {
      const { data, error } = await (supabase as any).rpc("claim_league");
      if (error) return toast({ title: error.message, variant: "destructive" });
      toast({ title: `+${data} Codex` });
      setPrize(null);
      refetchProfile?.();
    }}>YOU PLACED #{prize.place} LAST WEEK. CLAIM {prize.prize} CODEX</button>
  );
}

export default function TodayExtras() {
  return (
    <>
      <EveningCheckIn />
      <QuickCapture />
      <LeaguePrize />
    </>
  );
}
