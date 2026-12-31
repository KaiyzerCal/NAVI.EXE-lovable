import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Lines } from "@/lib/lines";

export interface Speech { personality: string | null; lines: Lines }

const asked = new Set<string>(); // one request to write lines per person per visit

/** How these Navis talk. Asking for your own also has its lines written or refreshed. */
export function useNaviLines(ids: string[], mine?: string): Record<string, Speech> {
  const [speech, setSpeech] = useState<Record<string, Speech>>({});
  const key = ids.filter(Boolean).join(",");
  useEffect(() => {
    if (!key) return;
    let live = true;
    const read = () => (supabase as any).rpc("navi_speech", { p_ids: key.split(",") }).then(({ data }: any) => {
      if (live && Array.isArray(data)) setSpeech(Object.fromEntries(data.map((r: any) => [r.user_id, { personality: r.personality, lines: r.lines ?? {} }])));
    });
    read();
    if (mine && key.split(",").includes(mine) && !asked.has(mine)) {
      asked.add(mine);
      supabase.functions.invoke("navi-lines", { body: {} }).then(({ data }: any) => { if (data?.written) read(); });
    }
    return () => { live = false; };
  }, [key, mine]);
  return speech;
}
