import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// Concept art lives in a private bucket that only the admin can read or write.
const BUCKET = "era-art";

export default function EraArt({ slot, label }: { slot: string; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrl(slot, 3600);
    setUrl(data?.signedUrl ?? null);
  }, [slot]);

  useEffect(() => { void load(); }, [load]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    const { error } = await supabase.storage.from(BUCKET).upload(slot, file, { upsert: true, contentType: file.type });
    if (error) setProblem("That picture did not save. Try again.");
    else await load();
  };

  return (
    <figure className="space-y-1">
      {url ? (
        <img src={url} alt={label} className="w-full rounded-lg border border-border" />
      ) : (
        <div className="aspect-video rounded-lg border border-dashed border-border flex items-center justify-center text-xs text-muted-foreground">
          No picture added yet
        </div>
      )}
      <figcaption className="flex justify-between gap-2 text-xs text-muted-foreground">
        <span>{label}</span>
        <label className="cursor-pointer text-primary">
          {url ? "Replace" : "Add picture"}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} />
        </label>
      </figcaption>
      {problem && <p className="text-xs text-destructive">{problem}</p>}
    </figure>
  );
}
