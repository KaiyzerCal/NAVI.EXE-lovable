import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { newest, Save } from "@/lib/eraTwo";

const KEY = "navi-era-two";
// The table is newer than the generated types.
const table = () => supabase.from("era_saves" as never) as any;

const readLocal = (key: string): Save | null => {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; }
};

/** Progress lives on the device at once and on the account shortly after. */
export function useEraSave() {
  const { user } = useAuth();
  const [save, setSave] = useState<Save | null>(null);
  const [offline, setOffline] = useState(false);
  const pending = useRef<Save | null>(null);
  const timer = useRef<number>();

  const flush = useCallback(async () => {
    const state = pending.current;
    if (!state || !user) return;
    pending.current = null;
    const { error } = await table().upsert({ user_id: user.id, era: 2, state, updated_at: new Date().toISOString() });
    setOffline(!!error);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let gone = false;
    void (async () => {
      const { data, error } = await table().select("state").eq("user_id", user.id).eq("era", 2).maybeSingle();
      if (gone) return;
      setOffline(!!error);
      setSave(newest(readLocal(`${KEY}-${user.id}`), (data?.state as Save) ?? null, Date.now()));
    })();
    return () => { gone = true; window.clearTimeout(timer.current); void flush(); };
  }, [user, flush]);

  const update = useCallback((change: (s: Save) => Save) => {
    setSave((old) => {
      if (!old || !user) return old;
      const next = change(old);
      if (next === old) return old;
      const stamped = { ...next, updatedAt: Date.now() };
      localStorage.setItem(`${KEY}-${user.id}`, JSON.stringify(stamped));
      pending.current = stamped;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 1500);
      return stamped;
    });
  }, [user, flush]);

  return { save, update, offline };
}
