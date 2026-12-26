import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, MessageSquare, UserPlus, Users } from "lucide-react";
import HudCard from "@/components/HudCard";
import { Button } from "@/components/ui/button";
import DirectMessageModal from "@/components/DirectMessageModal";
import OperatorProfileSheet from "@/components/OperatorProfileSheet";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

interface Person {
  id: string;
  display_name: string | null;
  navi_name: string | null;
  operator_level: number | null;
  iFollow: boolean;
  followsMe: boolean;
}

export default function FriendsList() {
  const { user } = useAuth();
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [messaging, setMessaging] = useState<Person | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const db = supabase as any;
    const [follows, blocks] = await Promise.all([
      db.from("operator_follows").select("follower_id, following_id").or(`follower_id.eq.${user.id},following_id.eq.${user.id}`),
      db.from("user_blocks").select("blocked_id").eq("blocker_id", user.id),
    ]);
    const blocked = new Set((blocks.data ?? []).map((b: any) => b.blocked_id));
    const mine = new Set<string>();
    const theirs = new Set<string>();
    for (const f of follows.data ?? []) {
      if (f.follower_id === user.id) mine.add(f.following_id);
      else if (f.following_id === user.id) theirs.add(f.follower_id);
    }
    const ids = [...new Set([...mine, ...theirs])].filter((id) => id !== user.id && !blocked.has(id));
    const profiles = ids.length
      ? await db.from("public_profiles").select("id, display_name, navi_name, operator_level").in("id", ids)
      : { data: [] };
    setFailed(Boolean(follows.error || profiles.error));
    setPeople(
      (profiles.data ?? [])
        .map((p: any) => ({ ...p, iFollow: mine.has(p.id), followsMe: theirs.has(p.id) }))
        .sort((a: Person, b: Person) => (a.display_name ?? "").localeCompare(b.display_name ?? "")),
    );
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const addBack = async (id: string) => {
    if (!user) return;
    await (supabase as any)
      .from("operator_follows")
      .upsert({ follower_id: user.id, following_id: id }, { onConflict: "follower_id,following_id" });
    load();
  };

  const friends = people.filter((p) => p.iFollow);
  const added = people.filter((p) => !p.iFollow && p.followsMe);

  const row = (p: Person) => (
    <div key={p.id} className="flex items-center gap-2 bg-muted/30 border border-border rounded px-3 py-2">
      <button onClick={() => setProfileId(p.id)} className="flex-1 min-w-0 text-left active:opacity-70">
        <p className="text-xs font-body truncate">{p.display_name || "Unknown"}</p>
        <p className="text-[10px] font-mono text-muted-foreground truncate">
          {p.navi_name} · LV{p.operator_level}
          {p.iFollow && p.followsMe ? " · MUTUAL" : ""}
        </p>
      </button>
      {!p.iFollow && (
        <Button variant="outline" size="sm" onClick={() => addBack(p.id)} className="text-[10px] font-mono">
          <UserPlus size={10} className="mr-1" /> ADD
        </Button>
      )}
      <Button size="sm" onClick={() => setMessaging(p)} className="text-[10px] font-mono">
        <MessageSquare size={10} className="mr-1" /> MESSAGE
      </Button>
    </div>
  );

  return (
    <HudCard title="FRIENDS" icon={<Users size={14} />} glow className="mb-6">
      {loading ? (
        <Loader2 className="animate-spin text-primary mx-auto" size={18} />
      ) : (
        <div className="space-y-1.5">
          {failed && <p className="text-[10px] font-mono text-destructive">Couldn't load your friends. Reload to try again.</p>}
          {!failed && friends.length === 0 && (
            <p className="text-[10px] font-mono text-muted-foreground">No friends yet. Find operators and follow them.</p>
          )}
          {friends.map(row)}
          {added.length > 0 && <p className="text-[10px] font-mono text-muted-foreground pt-2">ADDED YOU</p>}
          {added.map(row)}
          {friends.some((p) => p.followsMe) && (
            <p className="text-[10px] font-mono text-muted-foreground pt-1">Mutual friends' Navis can hang out with yours.</p>
          )}
          <Link to="/search" className="inline-block text-[10px] font-mono text-primary hover:underline pt-2">
            + FIND FRIENDS
          </Link>
        </div>
      )}

      {profileId && (
        <OperatorProfileSheet operatorId={profileId} isOpen onClose={() => { setProfileId(null); load(); }} />
      )}
      {messaging && (
        <DirectMessageModal
          isOpen
          onClose={() => setMessaging(null)}
          recipientId={messaging.id}
          recipientName={messaging.display_name ?? "operator"}
        />
      )}
    </HudCard>
  );
}
