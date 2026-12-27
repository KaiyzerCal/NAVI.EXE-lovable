import { startSpar } from "@/lib/startSpar";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAppData } from "@/contexts/AppDataContext";
import { Button } from "@/components/ui/button";

// Anything Navi does that reaches another person waits here for the operator's tap.
export const SOCIAL_ACTIONS = new Set([
  "send_friend_message", "plan_with_friend", "spar_friend", "invite_friend", "answer_request",
]);

const CHANGED = "navi-social-actions";
const KEY = "navi_social_pending";
const db = supabase as any;

interface Pending {
  id: string;
  user: string;
  type: string;
  params: Record<string, any>;
  friend: { id: string; name: string };
  summary: string;
  at: number;
}

function read(): Pending[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Pending[];
    return list.filter((p) => Date.now() - p.at < 86_400_000);
  } catch {
    return [];
  }
}
function write(list: Pending[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(CHANGED));
}

/** Matches a name the operator said to exactly one person. Never guesses between two. */
export function findFriend(circle: any[], said: string): { id: string; name: string } | string {
  const want = said.trim().toLowerCase().replace(/^@/, "");
  const label = (p: any) => p.display_name || p.navi_name || p.username || "Operator";
  const names = (p: any) => [p.display_name, p.navi_name, p.username].filter(Boolean).map((n: string) => n.toLowerCase());
  let hits = circle.filter((p) => names(p).includes(want));
  if (!hits.length && want.length >= 3) hits = circle.filter((p) => names(p).some((n) => n.startsWith(want)));
  if (hits.length === 1) return { id: hits[0].id, name: label(hits[0]) };
  if (hits.length > 1) return `More than one person matches "${said}": ${hits.map((p) => `${label(p)}${p.username ? ` (@${p.username})` : ""}`).join(", ")}. Which one?`;
  return `I don't see "${said}" in your friends, party or guild.`;
}

function summarize(type: string, p: Record<string, any>, name: string): string {
  if (type === "send_friend_message") return `Send ${name} this message`;
  if (type === "plan_with_friend") return `Propose the mission "${p.title}" to ${name}`;
  if (type === "spar_friend") return `Challenge ${name} to a ${Math.min(24, Math.max(1, Math.round(Number(p.hours)) || 3))} hour spar`;
  if (type === "invite_friend") return `Invite ${name} to your ${p.kind}`;
  return `${p.accept ? "Accept" : "Decline"} the ${p.kind === "plan" ? "shared mission" : p.kind === "spar" ? "spar" : "group invite"} from ${name}`;
}

/** Called by chat: checks the request makes sense, then stores it for approval. */
export async function prepareSocialAction(userId: string, type: string, params: Record<string, any>) {
  const fail = (message: string) => ({ type, success: false, message });
  const said = String(params.friend ?? "");
  if (!said.trim()) return fail("I need to know who that's for.");
  if (type === "send_friend_message" && !String(params.text ?? "").trim()) return fail("I need the message to send.");
  if (type === "plan_with_friend" && !String(params.title ?? "").trim()) return fail("I need a name for the mission.");
  if ((type === "invite_friend" && !["party", "guild"].includes(params.kind)) ||
      (type === "answer_request" && !["plan", "spar", "invite"].includes(params.kind))) {
    return fail("I'm not sure which kind of request that is.");
  }
  const { data, error } = await db.rpc("my_circle");
  if (error) return fail("Couldn't load your friends.");
  let circle: any[] = data ?? [];
  // Invites can come from someone who isn't a friend yet.
  if (type === "answer_request" && params.kind === "invite") {
    const { data: invites } = await db.rpc("my_invites");
    circle = [...circle, ...(invites ?? []).map((i: any) => ({ id: `invite:${i.id}`, display_name: i.inviter_name }))];
    circle = circle.filter((p) => p.id.startsWith("invite:"));
  }
  const friend = findFriend(circle, said);
  if (typeof friend === "string") return fail(friend);
  write([
    { id: crypto.randomUUID(), user: userId, type, params, friend, summary: summarize(type, params, friend.name), at: Date.now() },
    ...read(),
  ].slice(0, 5));
  return { type, success: true, message: "Waiting for your approval below." };
}

const must = <T,>(r: { data: T; error: any }): T => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

async function run(a: Pending, me: string, naviName: string): Promise<string> {
  const { type, params: p, friend } = a;
  if (type === "plan_with_friend") {
    must(await db.rpc("propose_plan", { p_friend: friend.id, p_title: String(p.title).slice(0, 80) }));
    return "Proposed. You'll hear when they answer.";
  }
  if (type === "spar_friend") {
    const failed = await startSpar(friend.id, Number(p.hours) || 3);
    if (failed) throw new Error(failed);
    return "Challenge sent.";
  }
  if (type === "send_friend_message") {
    const pair = `and(sender_user_id.eq.${me},receiver_user_id.eq.${friend.id}),and(sender_user_id.eq.${friend.id},receiver_user_id.eq.${me})`;
    let thread: any = must(await db.from("navi_message_threads").select("id").or(pair).limit(1).maybeSingle());
    thread ??= must(await db.from("navi_message_threads").insert({ sender_user_id: me, receiver_user_id: friend.id }).select("id").single());
    must(await db.from("navi_messages").insert({
      thread_id: thread.id, sender_user_id: me, sender_navi_name: naviName, content: String(p.text).slice(0, 2000),
    }));
    return "Message sent.";
  }
  if (type === "invite_friend") {
    const mine: any = must(await db.from(`${p.kind}_members`).select(`${p.kind}_id`).eq("user_id", me).limit(1).maybeSingle());
    if (!mine) throw new Error(`You're not in a ${p.kind} yet. Create one on the ${p.kind === "party" ? "Party" : "Guild"} tab first.`);
    must(await db.rpc("invite_to_group", { p_kind: p.kind, p_group: mine[`${p.kind}_id`], p_user: friend.id }));
    return "Invite sent.";
  }
  if (p.kind === "plan") {
    const row: any = must(await db.from("navi_plans").select("id").eq("from_user", friend.id).eq("to_user", me)
      .eq("status", "proposed").order("created_at", { ascending: false }).limit(1).maybeSingle());
    if (!row) throw new Error("That mission is no longer open.");
    must(await db.rpc("answer_plan", { p_plan: row.id, p_accept: !!p.accept }));
  } else if (p.kind === "spar") {
    const row: any = must(await db.from("navi_spars").select("id").eq("challenger", friend.id).eq("opponent", me)
      .eq("status", "pending").limit(1).maybeSingle());
    if (!row) throw new Error("That match is no longer open.");
    must(await db.rpc("answer_spar", { p_spar: row.id, p_accept: !!p.accept }));
  } else {
    const id = friend.id.replace("invite:", "");
    const invites: any[] = must(await db.rpc("my_invites")) ?? [];
    const invite = invites.find((i) => i.id === id);
    if (!invite) throw new Error("That invite is gone.");
    if (p.accept) {
      must(await db.from(`${invite.kind}_members`).insert({ [`${invite.kind}_id`]: invite.group_id, user_id: me, role: "member" }));
      if (invite.kind === "guild") must(await db.from("profiles").update({ guild_id: invite.group_id }).eq("id", me));
    } else {
      must(await db.from("group_invites").delete().eq("id", id));
    }
  }
  return p.accept ? "Accepted." : "Declined.";
}

export default function SocialActions() {
  const { user } = useAuth();
  const { profile } = useAppData();
  const [list, setList] = useState<Pending[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(() => setList(read().filter((p) => p.user === user?.id)), [user]);
  useEffect(() => {
    load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, [load]);

  const drop = (id: string) => write(read().filter((p) => p.id !== id));
  const approve = async (a: Pending) => {
    if (!user) return;
    setBusy(a.id);
    setNote("");
    try {
      setNote(await run(a, user.id, profile.navi_name || "NAVI"));
      drop(a.id);
    } catch (e: any) {
      setNote(e.message);
    }
    setBusy(null);
  };

  if (!list.length && !note) return null;
  return (
    <div className="space-y-2 mb-2 max-h-64 overflow-y-auto">
      {list.map((a) => (
        <div key={a.id} className="rounded border border-primary/30 bg-card p-3 space-y-2">
          <p className="text-[10px] font-mono text-primary">NEEDS YOUR OK</p>
          <p className="text-xs font-body">{a.summary}</p>
          {a.type === "send_friend_message" && (
            <p className="text-xs font-body text-muted-foreground whitespace-pre-wrap break-words">“{a.params.text}”</p>
          )}
          <div className="flex gap-2">
            <Button size="sm" disabled={busy !== null} onClick={() => approve(a)} className="text-[10px] font-mono">
              {busy === a.id ? "WORKING…" : "APPROVE"}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => drop(a.id)} className="text-[10px] font-mono">CANCEL</Button>
          </div>
        </div>
      ))}
      {note && <p className="text-[10px] font-mono text-muted-foreground">{note}</p>}
    </div>
  );
}
