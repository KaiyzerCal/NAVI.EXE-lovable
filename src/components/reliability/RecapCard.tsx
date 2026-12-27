import { Share2 } from "lucide-react";
import { useAppData } from "@/contexts/AppDataContext";
import { toast } from "@/hooks/use-toast";

/** A picture of the last seven days that can be shared as an "episode". */
export default function RecapCard() {
  const { profile, quests } = useAppData();
  const since = Date.now() - 7 * 864e5;
  const done = quests.filter((q) => q.completed && new Date(q.updated_at).getTime() >= since);
  const xp = done.reduce((sum, q) => sum + (q.xp_reward ?? 0), 0);

  const share = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.fillStyle = "#0b0f1a";
    g.fillRect(0, 0, 1080, 1350);
    g.strokeStyle = "#00e5ff";
    g.lineWidth = 6;
    g.strokeRect(40, 40, 1000, 1270);
    const line = (text: string, y: number, size: number, color = "#e8f6ff") => {
      g.fillStyle = color;
      g.font = `bold ${size}px sans-serif`;
      g.fillText(text, 100, y, 880);
    };
    line("NAVI.EXE // THIS WEEK'S EPISODE", 150, 40, "#00e5ff");
    line(`${profile.display_name || "Operator"} & ${profile.navi_name || "NAVI"}`, 260, 72);
    line(`${done.length} quests cleared`, 420, 88);
    line(`+${xp} XP`, 540, 88, "#00e5ff");
    line(`${profile.current_streak ?? 0}-day streak`, 660, 72, "#ffb020");
    line(`Level ${profile.operator_level ?? 1}`, 760, 72);
    // Quest names can be private, so only counts go on the card.
    line("Real life is the game.", 1230, 40, "#8aa0b8");

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return toast({ title: "Couldn't make the card", variant: "destructive" });
    const file = new File([blob], "navi-week.png", { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "My week on NAVI.EXE" });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(a.href);
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") toast({ title: "Couldn't share the card", variant: "destructive" });
    }
  };

  return (
    <section className="mb-6 rounded-lg border border-border bg-card p-4 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-mono text-primary">THIS WEEK</p>
        <p className="text-sm font-body">{done.length} quests, +{xp} XP, {profile.current_streak ?? 0}-day streak</p>
      </div>
      <button onClick={share} className="shrink-0 flex items-center gap-1 px-3 py-2 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono">
        <Share2 size={12} /> SHARE CARD
      </button>
    </section>
  );
}
