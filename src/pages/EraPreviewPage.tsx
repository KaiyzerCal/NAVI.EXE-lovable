import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PageHeader from "@/components/PageHeader";
import EraOne from "@/components/eras/EraOne";
import EraArt from "@/components/eras/EraArt";

const ERAS = [
  { n: 1, name: "Boot", feel: "A pixel RPG. One room, one promise, one voice." },
  { n: 2, name: "Render", feel: "Base building with your partners. This is today's Navi." },
  { n: 3, name: "Living World", feel: "A city that lives, with residents who need you." },
  { n: 4, name: "Open Oasis", feel: "An open online world with parties and fast travel." },
  { n: 5, name: "Cinematic", feel: "Anime first, then live action and CGI." },
];
const ART: Record<number, [string, string][]> = {
  1: [["era1", "Era 1 concept"]],
  2: [["era2", "Era 2 concept"]],
  3: [["era3", "Era 3 concept"]],
  4: [["era4", "Era 4 concept"]],
  5: [["era5-anime", "Era 5 anime concept"], ["era5-live", "Era 5 live action concept"]],
};

export default function EraPreviewPage() {
  const { user } = useAuth();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [era, setEra] = useState(1);

  useEffect(() => {
    if (!user) return;
    supabase.rpc("is_admin", { _user_id: user.id }).then(({ data }) => setAllowed(!!data));
  }, [user]);

  if (allowed === null) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (!allowed) return <Navigate to="/" replace />;

  const current = ERAS[era - 1];
  return (
    <div className="mx-auto max-w-2xl p-4 space-y-4">
      <PageHeader title="Era Preview" subtitle="Only you can see this" />
      <div className="grid grid-cols-5 gap-1" role="tablist">
        {ERAS.map((e) => (
          <button
            key={e.n}
            role="tab"
            aria-selected={era === e.n}
            onClick={() => setEra(e.n)}
            className={`rounded border py-2 text-xs font-mono ${era === e.n ? "border-primary text-primary" : "border-border text-muted-foreground"}`}
          >
            Era {e.n}
          </button>
        ))}
      </div>
      <div>
        <h2 className="text-lg font-semibold">{current.name}</h2>
        <p className="text-sm text-muted-foreground">{current.feel}</p>
      </div>
      {era === 1 && <EraOne />}
      {era === 2 && (
        <div className="flex gap-2">
          <Link to="/" className="flex-1 rounded border border-primary py-2 text-center text-sm text-primary">Open Navi</Link>
          <Link to="/worlds" className="flex-1 rounded border border-border py-2 text-center text-sm">My World</Link>
        </div>
      )}
      {era >= 3 && <p className="text-xs text-muted-foreground">Concept only. This era is not playable yet.</p>}
      {ART[era].map(([slot, label]) => <EraArt key={slot} slot={slot} label={label} />)}
    </div>
  );
}
