import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlarmClock, Check, Share2, Swords, Phone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAppData } from "@/contexts/AppDataContext";
import { toast } from "@/hooks/use-toast";
import { inviteLink } from "@/lib/invite";
import { greeting } from "@/lib/greeting";
import SlippedQuests from "@/components/SlippedQuests";
import DuoStreaks from "@/components/social/DuoStreaks";
import HabitList from "@/components/life/HabitList";
import TodayCalendar from "@/components/elite/TodayCalendar";
import TodayExtras from "@/components/reliability/TodayExtras";

type Reminder = { id: string; text: string; due_at: string };

/** Navi speaks first, then today's missions and reminders. */
export default function TodayPanel({ compact }: { compact?: boolean }) {
  const { user } = useAuth();
  const { profile, quests, toggleQuest } = useAppData();
  const navigate = useNavigate();
  const [reminders, setReminders] = useState<Reminder[]>([]);

  useEffect(() => {
    if (!user) return;
    const endOfTomorrow = new Date();
    endOfTomorrow.setHours(47, 59, 59, 999);
    (supabase as any).from("reminders").select("id, text, due_at").is("sent_at", null)
      .lte("due_at", endOfTomorrow.toISOString()).order("due_at").limit(4)
      .then(({ data }: { data: Reminder[] | null }) => setReminders(data ?? []));
  }, [user]);

  const daily = quests.filter((q) => q.type === "Daily");
  const open = daily.filter((q) => !q.completed).slice(0, 5);
  const others = quests.filter((q) => q.type !== "Daily" && !q.completed).slice(0, 3);
  const doneToday = quests.filter((q) => q.completed && new Date(q.updated_at).toDateString() === new Date().toDateString()).length;

  // Must match streak_reward() in the database.
  const list = [...open, ...others];
  const shown = compact ? list.slice(0, 3) : list;

  const nextStreak = [[3, 20], [7, 50], [14, 100], [30, 200], [60, 350], [100, 600], [365, 2000]].find(([d]) => d > (profile.current_streak ?? 0));

  const invite = async () => {
    if (!user) return;
    const url = inviteLink(user.id);
    const text = `Join me on NAVI.EXE, where your real life is the game. ${url}`;
    try {
      if (navigator.share) await navigator.share({ title: "NAVI.EXE", text });
      else {
        await navigator.clipboard.writeText(url);
        toast({ title: "Invite link copied", description: url });
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") toast({ title: "Your invite link", description: url });
    }
  };

  return (
    <section className="mb-4 md:mb-6 rounded-lg border border-primary/30 bg-card p-4 space-y-3">
      <p className="text-sm font-body text-foreground">
        <span className="font-display text-primary">{profile.navi_name || "NAVI"}:</span>{" "}
        {greeting({
          hour: new Date().getHours(), name: profile.display_name, streak: profile.current_streak,
          open: open.length, doneToday,
        })}
      </p>

      <h2 className="text-[10px] font-mono tracking-widest text-muted-foreground">TODAY</h2>

      {list.length > 0 && (
        <ul className="space-y-1">
          {shown.map((q) => (
            <li key={q.id} className="flex items-center gap-2">
              <button onClick={() => toggleQuest(q.id)} aria-label={`Complete ${q.name}`}
                className="shrink-0 w-7 h-7 rounded border border-neon-green/40 flex items-center justify-center text-neon-green hover:bg-neon-green/10">
                <Check size={12} />
              </button>
              <span className="min-w-0 flex-1 truncate text-sm font-body">{q.name}</span>
              <span className="text-[10px] font-mono text-muted-foreground">+{q.xp_reward} XP</span>
            </li>
          ))}
        </ul>
      )}
      {list.length > shown.length && (
        <button onClick={() => navigate("/quests")} className="text-[10px] font-mono text-primary">+{list.length - shown.length} MORE</button>
      )}

      {open.some((q) => (q as any).source === "navi_daily") && (
        <p className="text-[10px] font-mono text-neon-amber">DAILY CLEAR: finish all of today's Navi missions for +30 Codex.</p>
      )}
      {!compact && nextStreak && (
        <p className="text-[10px] font-mono text-muted-foreground">NEXT STREAK REWARD: day {nextStreak[0]}, +{nextStreak[1]} Codex (you're at {profile.current_streak}).</p>
      )}

      <SlippedQuests />
      <DuoStreaks compact />
      <HabitList todayOnly />
      <TodayCalendar />

      <TodayExtras compact={compact} />

      {reminders.map((r) => (
        <p key={r.id} className="flex items-center gap-2 text-xs font-body text-muted-foreground">
          <AlarmClock size={12} className="shrink-0 text-neon-amber" />
          <span className="min-w-0 flex-1 truncate">{r.text}</span>
          <span className="text-[10px] font-mono">{new Date(r.due_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</span>
        </p>
      ))}

      <div className="flex flex-wrap gap-2 pt-1">
        <button onClick={() => navigate("/quests")} className="flex items-center gap-1 px-3 py-2 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono">
          <Swords size={12} /> {open.length ? "ALL QUESTS" : "PICK A MISSION"}
        </button>
        <button onClick={() => navigate("/mavis?call=1")} className="flex items-center gap-1 px-3 py-2 rounded border border-border text-muted-foreground text-[10px] font-mono">
          <Phone size={12} /> TALK
        </button>
        {!compact && (
        <button onClick={() => navigate("/notifications")} className="flex items-center gap-1 px-3 py-2 rounded border border-border text-muted-foreground text-[10px] font-mono">
          <AlarmClock size={12} /> REMIND ME
        </button>
        )}
        <button onClick={invite} className="ml-auto flex items-center gap-1 px-3 py-2 rounded border border-border text-muted-foreground text-[10px] font-mono">
          <Share2 size={12} /> {compact ? "INVITE" : "INVITE A FRIEND"}
        </button>
      </div>
    </section>
  );
}
