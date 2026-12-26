import HudCard from "@/components/HudCard";
import { BookOpen } from "lucide-react";

const STEPS = [
  { title: "Pick one job", body: "Choose something you repeat every week, such as planning Monday or reviewing your journal." },
  { title: "Write the instruction", body: "Say what to do, what to use, and what done looks like. One job per task." },
  { title: "Queue it below", body: "Your Navi plans the steps and can create quests, journal entries and skills for you." },
  { title: "Read the log", body: "Check what it did. Fix the instruction where it guessed, then queue it again." },
];

export default function AgentGuide() {
  return (
    <HudCard title="BUILD YOUR FIRST AGENT" icon={<BookOpen size={14} />} className="mb-4">
      <ol className="space-y-2">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-2">
            <span className="font-mono text-xs text-primary shrink-0">{i + 1}.</span>
            <div>
              <p className="text-xs font-display font-bold text-foreground">{step.title}</p>
              <p className="text-[11px] font-body text-muted-foreground">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </HudCard>
  );
}
