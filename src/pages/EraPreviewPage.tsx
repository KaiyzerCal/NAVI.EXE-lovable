import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useEraAccess } from "@/hooks/useEraAccess";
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
  const { admin, allowed } = useEraAccess();
  const [era, setEra] = useState<number>(() => (user && eraMode(user.id)) || 1);
  const [mode, setMode] = useState(() => (user ? eraMode(user.id) : null));

  if (allowed === null) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (!allowed) return <Navigate to="/" replace />;

  // Eras 3 to 5 are still being prepared: only the admin sees them or any concept art.
  const shown = admin ? ERAS : ERAS.slice(0, 2);
  const current = ERAS[era - 1];
  return (
    <div className="mx-auto max-w-2xl p-4 space-y-4">
      <PageHeader title="My World" subtitle={admin ? "Only you and your testers can play the eras" : "You are testing the new eras"} />
      <Link to="/worlds" className="inline-block text-xs font-mono text-muted-foreground underline">Back to worlds</Link>
      <div className={`grid gap-1 ${admin ? "grid-cols-5" : "grid-cols-2"}`} role="tablist">
        {shown.map((e) => (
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
      {era === 2 && <EraTwo />}
      {admin && era <= 2 && <AddGameArt />}
      {era >= 3 && <p className="text-xs text-muted-foreground">Concept only. This era is not playable yet.</p>}
      {admin && ART[era].map(([slot, label]) => <EraArt key={slot} slot={slot} label={label} />)}
    </div>
  );
}
