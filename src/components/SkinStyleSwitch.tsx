import { useSkinStyle } from "@/components/SkinArt";
import { setSkinStyle, type SkinStyle } from "@/lib/skinStyle";

const CHOICES: [SkinStyle, string][] = [["animated", "ANIMATED"], ["render", "3D"]];

export default function SkinStyleSwitch() {
  const style = useSkinStyle();
  return (
    <div role="group" aria-label="Skin style" className="flex justify-center gap-1">
      {CHOICES.map(([value, label]) => (
        <button key={value} type="button" aria-pressed={style === value} onClick={() => setSkinStyle(value)}
          className={`px-3 py-1.5 rounded border text-[10px] font-mono ${style === value ? "bg-primary/20 text-primary border-primary/40" : "bg-muted/30 text-muted-foreground border-border"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
