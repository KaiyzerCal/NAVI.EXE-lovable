import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PageHeader from "@/components/PageHeader";
import EraOne from "@/components/eras/EraOne";
import EraArt from "@/components/eras/EraArt";
import EraTwo from "@/components/eras/EraTwo";
import AddGameArt from "@/components/eras/AddGameArt";
import { eraMode, setEraMode } from "@/lib/eraMode";

const ERAS = [
  { n: 1, name: "Boot", feel: "A pixel RPG. One room, one promise, one voice." },
  { n: 2, name: "Render", feel: "Base building with your partners. Your base, with your real level and quests." },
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
  const [era, setEra] = useState<number>(() => (user && eraMode(user.id)) || 1);
  const [mode, setMode] = useState(() => (user ? eraMode(user.id) : null));

  useEffect(() => {
    if (!user) return;
    supabase.rpc("is_admin", { _user_id: user.id }).then(({ data }) => setAllowed(!!data));
  }, [user]);

  if (allowed === null) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (!allowed) return <Navigate to="/" replace />;

  const current = ERAS[era - 1];
  return (
    <div className="mx-auto max-w-2xl p-4 space-y-4">
      <PageHeader title="My World" subtitle="Only you can see the eras for now" />
      <Link to="/worlds" className="inline-block text-xs font-mono text-muted-foreground underline">Back to worlds</Link>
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
      {user && (era === 1 || era === 2) && (
        <button
          className={`w-full rounded border py-2 text-xs ${mode === era ? "border-amber-400 text-amber-100" : "border-cyan-500/60 text-cyan-100"}`}
          aria-pressed={mode === era}
          onClick={() => { const next = mode === era ? null : (era as 1 | 2); setEraMode(user.id, next); setMode(next); }}
        >
          {mode === era ? `Era ${era} is your Navi. Tap for the normal look.` : `Play Era ${era} as my Navi`}
        </button>
      )}
      {era === 1 && <EraOne onIsland={() => setEra(2)} />}
      {era === 2 && (
        <Link to="/eras/slice" className="block rounded border-2 border-amber-400 py-2 text-center text-sm text-amber-100">
          Try the new island look (sample)
        </Link>
      )}
      {era === 2 && <EraTwo />}
      {era <= 2 && <AddGameArt />}
      {era >= 3 && <p className="text-xs text-muted-foreground">Concept only. This era is not playable yet.</p>}
      {ART[era].map(([slot, label]) => <EraArt key={slot} slot={slot} label={label} />)}
    </div>
  );
}
