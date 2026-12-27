import { useState } from "react";
import { Lock, Map as MapIcon } from "lucide-react";
import HudCard from "@/components/HudCard";
import ProgressBar from "@/components/ProgressBar";
import { useAppData } from "@/contexts/AppDataContext";

/** Areas of the Net that open as you make real progress, each with a piece of story. */
const AREAS = [
  { name: "HOME PORT", level: 1, quests: 0, story: "Your NAVI boots for the first time. The port is small and quiet, but every light in it is one you switched on." },
  { name: "SIGNAL STREET", level: 3, quests: 5, story: "Five real things done. The street outside the port powers up, and other NAVIs start to notice yours." },
  { name: "THE DOJO ROOFTOP", level: 5, quests: 15, story: "Your NAVI finds an old training ground. A message is scratched into the floor: practice beats talent on the days talent stays home." },
  { name: "DEEP ARCHIVE", level: 10, quests: 40, story: "The archive opens to those who keep showing up. Inside is a record of every small day that looked like nothing at the time." },
  { name: "STORM CIRCUIT", level: 15, quests: 80, story: "The current runs fast here. Your NAVI holds steady, because you taught it what a hard week looks like and how one ends." },
  { name: "THE OASIS GATE", level: 25, quests: 150, story: "A gate of clear light. It is not open yet. Your NAVI stands beside you in front of it, and for once neither of you is in a hurry." },
];

export default function NetStory() {
  const { profile, quests } = useAppData();
  const [open, setOpen] = useState<string | null>(null);
  const done = quests.filter((q) => q.completed).length;
  const level = profile.operator_level ?? 1;
  const unlocked = (a: (typeof AREAS)[number]) => level >= a.level && done >= a.quests;
  const next = AREAS.find((a) => !unlocked(a));

  return (
    <HudCard title="NET MAP" icon={<MapIcon size={14} />} glow>
      <div className="space-y-1.5">
        {AREAS.map((a, i) => {
          const isOpen = unlocked(a);
          return (
            <div key={a.name}>
              <button type="button" disabled={!isOpen} aria-expanded={open === a.name} onClick={() => setOpen(open === a.name ? null : a.name)}
                className={`w-full flex items-center gap-2 rounded border px-3 py-2 text-left ${isOpen ? "border-primary/30 bg-primary/5" : "border-border opacity-60"}`}>
                <span className="text-[10px] font-mono text-muted-foreground">{i + 1}</span>
                <span className="flex-1 text-xs font-display">{a.name}</span>
                {isOpen ? <span className="text-[10px] font-mono text-primary">{open === a.name ? "CLOSE" : "READ"}</span> : <Lock size={11} />}
              </button>
              {open === a.name && isOpen && <p className="px-3 py-2 text-sm font-body text-muted-foreground">{a.story}</p>}
            </div>
          );
        })}
        {next && (
          <div className="pt-1 space-y-1">
            <p className="text-[10px] font-mono text-muted-foreground">NEXT: {next.name} needs level {next.level} (you're {level}) and {next.quests} finished quests (you have {done}).</p>
            <ProgressBar showValue={false} value={Math.min(done, next.quests)} max={next.quests || 1} />
          </div>
        )}
      </div>
    </HudCard>
  );
}
