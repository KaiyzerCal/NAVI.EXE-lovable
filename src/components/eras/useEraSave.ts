import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

// The table is newer than the generated types.
const table = () => supabase.from("era_saves" as never) as any;

function readLocal<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; }
}

/** Progress lives on the device at once and on the account shortly after. */
export function useEraSave<Save extends { updatedAt: number }>(
  era: number,
  key: string,
  /** Chooses between the device copy and the account copy. Must be a stable function. */
  pick: (device: Save | null, account: Save | null) => Save,
) {
  const { user } = useAuth();
  const [save, setSave] = useState<Save | null>(null);
  const [offline, setOffline] = useState(false);
  const pending = useRef<Save | null>(null);
  const timer = useRef<number>();

  const flush = useCallback(async () => {
    const state = pending.current;
    if (!state || !user) return;
    pending.current = null;
    const { error } = await table().upsert({ user_id: user.id, era, state, updated_at: new Date().toISOString() });
    setOffline(!!error);
  }, [user, era]);

  useEffect(() => {
    if (!user) return;
    let gone = false;
    void (async () => {
      const { data, error } = await table().select("state").eq("user_id", user.id).eq("era", era).maybeSingle();
      if (gone) return;
      setOffline(!!error);
      setSave(pick(readLocal<Save>(`${key}-${user.id}`), (data?.state as Save) ?? null));
    })();
    return () => { gone = true; window.clearTimeout(timer.current); void flush(); };
  }, [user, flush, era, key, pick]);

  const update = useCallback((change: (s: Save) => Save) => {
    setSave((old) => {
      if (!old || !user) return old;
      const next = change(old);
      if (next === old) return old;
      const stamped = { ...next, updatedAt: Date.now() };
      localStorage.setItem(`${key}-${user.id}`, JSON.stringify(stamped));
      pending.current = stamped;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 1500);
      return stamped;
    });
  }, [user, flush, key]);

  return { save, update, offline };
}
