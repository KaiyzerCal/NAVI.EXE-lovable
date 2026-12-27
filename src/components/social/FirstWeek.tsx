import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Circle, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

const db = supabase as any;
const STEPS = [
  { key: "quest", label: "Finish your first quest", to: "/quests" },
  { key: "talk", label: "Say something to your Navi", to: "/mavis" },
  { key: "friend", label: "Follow someone", to: "/search" },
  { key: "group", label: "Join or start a party or guild", to: "/party" },
  { key: "alerts", label: "Turn on alerts", to: "/notifications" },
] as const;

/** The user guide: a short checklist for someone's first week. */
export default function FirstWeek() {
  const { user } = useAuth();
  const key = `navi_first_week_hidden_${user?.id}`;
  const [done, setDone] = useState<Record<string, boolean> | null>(null);
  const [hidden, setHidden] = useState(() => !!localStorage.getItem(key));
  const fresh = !!user && Date.now() - new Date(user.created_at).getTime() < 7 * 86_400_000;

  useEffect(() => {
    if (!user || !fresh || hidden) return;
    const count = async (table: string, column: string, extra?: [string, unknown]) => {
      let q = db.from(table).select("*", { count: "exact", head: true }).eq(column, user.id);
      if (extra) q = q.eq(extra[0], extra[1]);
      return ((await q).count ?? 0) > 0;
    };
    Promise.all([
      count("quests", "user_id", ["completed", true]),
      count("chat_messages", "user_id", ["role", "user"]),
      count("operator_follows", "follower_id"),
      count("party_members", "user_id"),
      count("guild_members", "user_id"),
    ]).then(([quest, talk, friend, party, guild]) => setDone({
      quest, talk, friend, group: party || guild,
      alerts: "Notification" in window && Notification.permission === "granted",
    }));
  }, [user, fresh, hidden]);

  if (!fresh || hidden || !done || STEPS.every((s) => done[s.key])) return null;
  return (
    <div className="rounded-lg border border-primary/30 bg-card p-3 mb-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[10px] font-mono text-primary">USER GUIDE // {STEPS.filter((s) => done[s.key]).length} OF {STEPS.length}</p>
        <button aria-label="Hide the user guide" onClick={() => { localStorage.setItem(key, "1"); setHidden(true); }} className="text-muted-foreground"><X size={12} /></button>
      </div>
      {STEPS.map((s) => (
        <Link key={s.key} to={s.to} className={`flex items-center gap-2 py-1 text-xs font-body ${done[s.key] ? "text-muted-foreground line-through" : ""}`}>
          {done[s.key] ? <Check size={12} className="text-primary" /> : <Circle size={12} />} {s.label}
        </Link>
      ))}
    </div>
  );
}
