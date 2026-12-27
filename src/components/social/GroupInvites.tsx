import { useCallback, useEffect, useState } from "react";
import OperatorProfileSheet from "@/components/OperatorProfileSheet";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { groupLink } from "@/lib/invite";

type Kind = "party" | "guild";
const db = supabase as any;
const fail = (title: string, error: { message: string }) => toast({ title, description: error.message, variant: "destructive" });

/** Invite friends or share a link; the creator can also make the group invite-only. */
export function InvitePeople({ kind, groupId, isOwner, memberIds }: { kind: Kind; groupId: string; isOwner: boolean; memberIds: string[] }) {
  const { user } = useAuth();
  const table = kind === "party" ? "parties" : "guilds";
  const [open, setOpen] = useState(false);
  const [friends, setFriends] = useState<{ id: string; name: string }[]>([]);
  const [sent, setSent] = useState<string[]>([]);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [inviteOnly, setInviteOnly] = useState<boolean | null>(null);

  useEffect(() => {
    db.from(table).select("invite_only").eq("id", groupId).maybeSingle()
      .then(({ data }: any) => setInviteOnly(data ? !!data.invite_only : null));
  }, [table, groupId]);

  const openList = async () => {
    setOpen(!open);
    if (open || !user) return;
    const { data: rows } = await db.from("operator_follows").select("follower_id, following_id")
      .or(`follower_id.eq.${user.id},following_id.eq.${user.id}`);
    const ids = [...new Set((rows ?? []).map((r: any) => (r.follower_id === user.id ? r.following_id : r.follower_id)))];
    if (!ids.length) return setFriends([]);
    const { data } = await db.from("public_profiles").select("id, display_name, navi_name").in("id", ids);
    setFriends((data ?? []).map((p: any) => ({ id: p.id, name: p.display_name || p.navi_name || "Operator" })));
  };

  const invite = async (id: string) => {
    const { error } = await db.rpc("invite_to_group", { p_kind: kind, p_group: groupId, p_user: id });
    if (error) return fail("Couldn't invite", error);
    setSent((s) => [...s, id]);
  };

  const share = async () => {
    const { data: code, error } = await db.rpc("group_link", { p_kind: kind, p_group: groupId });
    if (error || !user) return fail("Couldn't make a link", error ?? { message: "Please sign in" });
    const url = groupLink(user.id, code);
    try {
      if (navigator.share) await navigator.share({ title: "Join me on Navi", url });
      else { await navigator.clipboard.writeText(url); toast({ title: "Invite link copied", description: url }); }
    } catch (e: any) {
      if (e?.name !== "AbortError") toast({ title: "Your invite link", description: url });
    }
  };

  const toggle = async () => {
    const next = !inviteOnly;
    const { error } = await db.from(table).update({ invite_only: next }).eq("id", groupId);
    if (error) return fail("Couldn't change that", error);
    setInviteOnly(next);
  };

  if (inviteOnly && !isOwner) return <p className="text-[10px] font-mono text-muted-foreground">Invite-only. Its creator sends invites.</p>;
  const others = friends.filter((f) => !memberIds.includes(f.id));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={openList} className="text-[10px] font-mono">INVITE</Button>
        <Button size="sm" variant="outline" onClick={share} className="text-[10px] font-mono">SHARE LINK</Button>
        {isOwner && inviteOnly !== null && (
          <Button size="sm" variant="ghost" onClick={toggle} className="text-[10px] font-mono">
            {inviteOnly ? "INVITE-ONLY: ON" : "INVITE-ONLY: OFF"}
          </Button>
        )}
      </div>
      {open && (
        <div className="space-y-1 max-h-40 overflow-y-auto">
          {!others.length && <p className="text-[10px] font-mono text-muted-foreground">Follow people in Search, then invite them here.</p>}
          {others.map((f) => (
            <div key={f.id} className="flex items-center justify-between bg-muted/30 border border-border rounded px-3 py-1.5">
              <button onClick={() => setProfileId(f.id)} className="text-xs font-body truncate text-left underline decoration-dotted">{f.name}</button>
              <Button size="sm" variant="outline" disabled={sent.includes(f.id)} onClick={() => invite(f.id)} className="text-[10px] font-mono">
                {sent.includes(f.id) ? "INVITED" : "INVITE"}
              </Button>
            </div>
          ))}
        </div>
      )}
      {profileId && <OperatorProfileSheet operatorId={profileId} isOpen onClose={() => setProfileId(null)} />}
    </div>
  );
}

interface Invite { id: string; kind: Kind; group_id: string; group_name: string; inviter_name: string }

/** Invites waiting for this person, on the matching tab. */
export function MyInvites({ kind, onJoin }: { kind: Kind; onJoin: (groupId: string) => Promise<unknown> }) {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [profileId, setProfileId] = useState<string | null>(null);
  const showInviter = async (id: string) => {
    const { data } = await db.from("group_invites").select("inviter").eq("id", id).maybeSingle();
    if (data) setProfileId(data.inviter);
  };
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await db.rpc("my_invites");
    setInvites(((data ?? []) as Invite[]).filter((i) => i.kind === kind));
  }, [kind]);

  useEffect(() => {
    load();
    window.addEventListener("navi-invites", load);
    return () => window.removeEventListener("navi-invites", load);
  }, [load]);

  if (!invites.length) return null;
  return (
    <div className="space-y-2 mb-4">
      {invites.map((i) => (
        <div key={i.id} className="flex items-center justify-between gap-2 rounded border border-primary/30 bg-card px-3 py-2">
          <p className="text-xs font-body min-w-0"><button onClick={() => showInviter(i.id)} className="font-bold underline decoration-dotted">{i.inviter_name}</button> invited you to <b>{i.group_name}</b></p>
          <div className="flex gap-1 shrink-0">
            <Button size="sm" disabled={busy} className="text-[10px] font-mono"
              onClick={async () => { setBusy(true); await onJoin(i.group_id); await load(); setBusy(false); }}>JOIN</Button>
            <Button size="sm" variant="ghost" className="text-[10px] font-mono"
              onClick={async () => { await db.from("group_invites").delete().eq("id", i.id); load(); }}>NO</Button>
          </div>
        </div>
      ))}
      {profileId && <OperatorProfileSheet operatorId={profileId} isOpen onClose={() => setProfileId(null)} />}
    </div>
  );
}
