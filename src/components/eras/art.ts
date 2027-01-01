import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// The painted game art sits in the private era-art bucket, which only the admin can read.
export const GAME_ART = ["room.webp", "hero1.webp", "navi1.webp", "base.webp", "hero2.webp", "navi2.webp", "foe1.webp", "foe2.webp", "foe3.webp", "foe4.webp"];
const BUCKET = "era-art";

export function useGameArt(names: string[]) {
  const [urls, setUrls] = useState<Record<string, string> | null>(null);
  const [missing, setMissing] = useState(false);
  const key = names.join(",");

  const load = useCallback(async () => {
    const wanted = key.split(",");
    const found: Record<string, string> = {};
    await Promise.all(
      wanted.map(async (name) => {
        const { data } = await supabase.storage.from(BUCKET).createSignedUrl(`game/${name}`, 3600);
        if (data?.signedUrl) found[name] = data.signedUrl;
      }),
    );
    const complete = wanted.every((n) => found[n]);
    setUrls(complete ? found : null);
    setMissing(!complete);
  }, [key]);

  useEffect(() => { void load(); }, [load]);
  return { urls, missing, reload: load };
}

/** Saves the chosen files under their own names; returns how many did not save. */
export async function addGameArt(files: FileList) {
  let failed = 0;
  for (const file of Array.from(files)) {
    const name = GAME_ART.find((n) => file.name.toLowerCase().endsWith(n));
    if (!name) { failed += 1; continue; }
    const { error } = await supabase.storage.from(BUCKET).upload(`game/${name}`, file, { upsert: true, contentType: "image/webp" });
    if (error) failed += 1;
  }
  return failed;
}
