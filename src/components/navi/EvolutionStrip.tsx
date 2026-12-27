import { Lock } from "lucide-react";
import { useSkinStyle } from "@/components/SkinArt";
import { useMyForm } from "@/hooks/useMyForm";
import { useOwner } from "@/hooks/useOwner";
import { FORMS, pickForm } from "@/lib/evolution";
import { onFormError, skinFormUrl } from "@/lib/skinArt";
import { setSkinStyle } from "@/lib/skinStyle";

/** The four forms of the equipped skin, locked ones dimmed. */
export default function EvolutionStrip({ skin, level }: { skin: string; level: number }) {
  const style = useSkinStyle();
  const mine = useMyForm();
  const owner = useOwner();
  return (
    <div className="mb-3 flex flex-col items-center gap-1">
      <p className="text-[10px] font-mono text-muted-foreground">EVOLUTION</p>
      <div role="group" aria-label="Evolution form" className="flex gap-2">
        {FORMS.map((f) => {
          const open = owner || level >= f.level;
          const on = style === "render" && mine === f.id;
          return (
            <button key={f.id} type="button" disabled={!open} aria-pressed={on}
              onClick={() => { pickForm(f.id, level); setSkinStyle("render"); }}
              className={`w-16 rounded border p-1 flex flex-col items-center gap-0.5 ${on ? "border-primary bg-primary/10" : "border-border bg-muted/20"}`}>
              <img src={skinFormUrl(skin, f.id)} alt="" loading="lazy" onError={onFormError(skin)}
                className={`w-12 h-12 object-contain ${level >= f.level ? "" : "opacity-40 grayscale"}`} />
              <span className="text-[9px] font-mono">{f.label}</span>
              {level < f.level && <span className="flex items-center gap-0.5 text-[9px] font-mono text-muted-foreground"><Lock size={8} />LV {f.level}</span>}
            </button>
          );
        })}
      </div>
      {style === "animated" && (
        <p className="text-[10px] font-mono text-muted-foreground text-center max-w-[260px]">
          Animated skins are the Net's rogue programs. Evolutions use the 3D art.
        </p>
      )}
    </div>
  );
}
