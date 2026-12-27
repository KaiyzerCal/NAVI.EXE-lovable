import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import HudCard from "@/components/HudCard";
import { supabase } from "@/integrations/supabase/client";
import { useSubscription } from "@/hooks/useSubscription";
import { elite } from "./elite";

interface Ev { id: string; title: string; starts_at: string; ends_at: string; all_day: boolean }

/** What's left on today's calendar. Shows nothing until a calendar is connected. */
export default function TodayCalendar() {
  const { isElite } = useSubscription();
  const [events, setEvents] = useState<Ev[]>([]);

  useEffect(() => {
    if (!isElite) return;
    let live = true;
    const read = async () => {
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      const { data } = await (supabase as any).from("calendar_events").select("id, title, starts_at, ends_at, all_day")
        .gte("ends_at", new Date().toISOString()).lte("starts_at", end.toISOString()).order("starts_at").limit(8);
      if (live) setEvents(data ?? []);
    };
    read();
    elite("calendar_sync").then(read);
    return () => { live = false; };
  }, [isElite]);

  if (!events.length) return null;
  const time = (d: string) => new Date(d).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return (
    <HudCard title="ON YOUR CALENDAR" icon={<CalendarDays size={14} />}>
      <ul className="space-y-1">
        {events.map((e) => (
          <li key={e.id} className="flex gap-3 text-xs font-body">
            <span className="w-20 shrink-0 font-mono text-[11px] text-primary">{e.all_day ? "All day" : time(e.starts_at)}</span>
            <span className="min-w-0 break-words">{e.title}</span>
          </li>
        ))}
      </ul>
    </HudCard>
  );
}
