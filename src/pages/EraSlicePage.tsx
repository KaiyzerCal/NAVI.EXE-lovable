import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PageHeader from "@/components/PageHeader";
import EraTwoSlice from "@/components/eras/slice/EraTwoSlice";

export default function EraSlicePage() {
  const { user } = useAuth();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase.rpc("is_admin", { _user_id: user.id }).then(({ data }) => setAllowed(!!data));
  }, [user]);

  if (allowed === null) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (!allowed) return <Navigate to="/" replace />;

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-3">
      <PageHeader title="Island sample" subtitle="A first look at the new Era 2" />
      <Link to="/eras" className="inline-block text-xs font-mono text-muted-foreground underline">Back to My World</Link>
      <EraTwoSlice />
    </div>
  );
}
