import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquare, Send, Target, Trash2 } from "lucide-react";
import HudCard from "@/components/HudCard";
import ProgressBar from "@/components/ProgressBar";
import SafetyMenu from "@/components/safety/SafetyMenu";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

type Msg = { id: string; user_id: string; body: string; created_at: string };
type Goal = { id: string; title: string; target: number; total: number; unit: string; created_by: string };
const db = supabase as any;
const input = "min-w-0 rounded border border-border bg-muted px-3 py-2 text-sm font-body text-foreground outline-none focus:border-primary/40";
const btn = "shrink-0 px-3 py-2 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono disabled:opacity-40";
const fail = (title: string, error: { message: string }) => toast({ title, description: error.message, variant: "destructive" });

/** Chat for a party or guild. */
export function GroupChat({ kind, groupId }: { kind: "party" | "guild"; groupId: string }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data } = await db.from("group_messages").select("id, user_id, body, created_at")
      .eq("group_id", groupId).order("created_at", { ascending: false }).limit(50);
    if (!data) return;
    setMessages([...data].reverse());
    const ids = [...new Set((data as Msg[]).map((m) => m.user_id))];
    if (!ids.length) return;
    const { data: people } = await db.from("profiles").select("id, display_name").in("id", ids);
    setNames(Object.fromEntries((people ?? []).map((p: any) => [p.id, p.display_name || "Operator"])));
  }, [groupId]);

  useEffect(() => {
    load();
    const channel = supabase.channel(`group-chat-${groupId}`)
      .on("postgres_changes" as any, { event: "INSERT", schema: "public", table: "group_messages", filter: `group_id=eq.${groupId}` }, () => load())
      .subscribe();
    // A backstop for dropped connections.
    const timer = setInterval(load, 30_000);
    return () => { supabase.removeChannel(channel); clearInterval(timer); };
  }, [groupId, load]);

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    const { error } = await db.rpc("send_group_message", { p_kind: kind, p_group: groupId, p_body: text });
    setBusy(false);
    if (error) return fail("Not sent", error);
    setText("");
    load();
  };

  const remove = async (id: string) => {
    const { error } = await db.from("group_messages").delete().eq("id", id);
    if (error) return fail("Couldn't delete", error);
    load();
  };

  return (
    <HudCard title={`${kind.toUpperCase()} CHAT`} icon={<MessageSquare size={14} />} glow>
      <div ref={list} className="max-h-72 overflow-y-auto space-y-2 mb-2">
        {!messages.length && <p className="text-[10px] font-mono text-muted-foreground">No messages yet. Say hello.</p>}
        {messages.map((m) => (
          <div key={m.id} className="flex items-start gap-2">
            <p className="flex-1 min-w-0 text-sm font-body break-words">
              <span className="font-display text-xs text-primary">{m.user_id === user?.id ? "You" : names[m.user_id] ?? "Operator"}: </span>
              {m.body}
            </p>
            {m.user_id === user?.id ? (
              <button type="button" onClick={() => remove(m.id)} aria-label="Delete message" className="p-1 text-muted-foreground/60 hover:text-destructive"><Trash2 size={11} /></button>
            ) : (
              <SafetyMenu type="message" contentId={m.id} userId={m.user_id} excerpt={m.body} onBlocked={load} />
            )}
          </div>
        ))}
      </div>
      <form onSubmit={send} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} aria-label={`Message your ${kind}`} placeholder={`Message your ${kind}...`} className={`${input} flex-1`} />
        <button disabled={busy || !text.trim()} aria-label="Send" className={btn}><Send size={12} /></button>
      </form>
    </HudCard>
  );
}

/** A shared total the whole group adds to. */
export function TeamGoals({ kind, groupId }: { kind: "party" | "guild"; groupId: string }) {
  const { user } = useAuth();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [unit, setUnit] = useState("");
  const [amount, setAmount] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await db.from("group_goals").select("id, title, target, total, unit, created_by")
      .eq("group_id", groupId).order("created_at", { ascending: false }).limit(10);
    setGoals(data ?? []);
  }, [groupId]);
  useEffect(() => { load(); }, [load]);

  const call = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true);
    const { error } = await db.rpc(fn, args);
    setBusy(false);
    if (error) { fail("That didn't work", error); return false; }
    await load();
    return true;
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await call("add_group_goal", { p_kind: kind, p_group: groupId, p_title: title, p_target: Number(target), p_unit: unit })) {
      setTitle(""); setTarget(""); setUnit("");
    }
  };

  const remove = async (id: string) => {
    const { error } = await db.from("group_goals").delete().eq("id", id);
    if (error) return fail("Couldn't delete", error);
    load();
  };

  return (
    <HudCard title="TEAM GOALS" icon={<Target size={14} />} glow>
      <div className="space-y-3">
        {goals.map((g) => (
          <div key={g.id} className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-body">
              <span className="flex-1 min-w-0 truncate">{g.title}</span>
              <span className="text-[10px] font-mono text-muted-foreground">{Number(g.total)} / {Number(g.target)} {g.unit}</span>
              {g.created_by === user?.id && (
                <button type="button" onClick={() => remove(g.id)} aria-label={`Delete ${g.title}`} className="text-muted-foreground/60 hover:text-destructive"><Trash2 size={11} /></button>
              )}
            </div>
            <ProgressBar showValue={false} value={Math.min(Number(g.total), Number(g.target))} max={Number(g.target)} />
            {Number(g.total) >= Number(g.target) ? (
              <p className="text-[10px] font-mono text-neon-green">REACHED</p>
            ) : (
              <form className="flex gap-2" onSubmit={async (e) => {
                e.preventDefault();
                if (await call("add_to_group_goal", { p_goal: g.id, p_amount: Number(amount[g.id]) })) setAmount((a) => ({ ...a, [g.id]: "" }));
              }}>
                <input type="number" min="0" step="any" value={amount[g.id] ?? ""} onChange={(e) => setAmount((a) => ({ ...a, [g.id]: e.target.value }))}
                  aria-label={`Add to ${g.title}`} placeholder="Amount" className={`${input} w-28`} />
                <button disabled={busy || !Number(amount[g.id])} className={btn}>ADD</button>
              </form>
            )}
          </div>
        ))}
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} aria-label="Goal name" placeholder="New team goal" className={`${input} flex-1 basis-40`} />
          <input type="number" min="0" step="any" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Target" placeholder="Target" className={`${input} w-24`} />
          <input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} aria-label="Unit" placeholder="miles, $" className={`${input} w-24`} />
          <button disabled={busy || !title.trim() || !Number(target)} className={btn}>SET GOAL</button>
        </form>
      </div>
    </HudCard>
  );
}
