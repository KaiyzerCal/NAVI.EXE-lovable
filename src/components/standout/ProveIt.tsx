import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

/** Shrinks a photo so it uploads quickly; the server never keeps it. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

export default function ProveIt({ questId, onProved }: { questId: string; onProved: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const send = async (file: File) => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("navi-proof", { body: { quest_id: questId, image: await shrink(file) } });
      if (error) {
        const detail = await (error as any).context?.json?.().catch(() => null);
        throw new Error(detail?.error ?? "Try again in a minute.");
      }
      if (data.verified) {
        toast({ title: `Mission proved! +${data.bonus} bonus XP`, description: data.comment });
        onProved();
      } else {
        toast({ title: "Not proved yet", description: data.comment });
      }
    } catch (e: any) {
      toast({ title: "Couldn't check that photo", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Photo proof"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) send(f); }} />
      <button type="button" disabled={busy} onClick={(e) => { e.stopPropagation(); input.current?.click(); }}
        className="flex items-center gap-1 px-2 py-1 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono disabled:opacity-50">
        {busy ? <Loader2 size={11} className="animate-spin" /> : <Camera size={11} />} {busy ? "CHECKING" : "PROVE IT +25%"}
      </button>
    </>
  );
}
