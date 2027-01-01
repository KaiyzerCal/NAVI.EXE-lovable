import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useOwner } from "./useOwner";

/**
 * Who may play the eras: the admin, and named testers. Testers see Eras 1 and 2 only.
 * `null` while still finding out.
 */
export function useEraAccess(): { admin: boolean; allowed: boolean | null } {
  const { user } = useAuth();
  const admin = useOwner();
  const [found, setFound] = useState<{ admin: boolean; allowed: boolean } | null>(null);

  useEffect(() => {
    if (!user) { setFound(null); return; }
    let gone = false;
    Promise.all([
      supabase.rpc("is_admin", { _user_id: user.id }),
      // Not in the generated types yet.
      (supabase.rpc as unknown as (fn: string) => PromiseLike<{ data: unknown }>).call(supabase, "can_play_eras"),
    ]).then(([a, p]) => {
      if (!gone) setFound({ admin: a.data === true, allowed: a.data === true || p.data === true });
    });
    return () => { gone = true; };
  }, [user]);

  if (admin) return { admin: true, allowed: true };
  return found ?? { admin: false, allowed: null };
}
