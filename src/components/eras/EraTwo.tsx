import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bot, Hammer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PaintedScene from "./PaintedScene";
import { useGameArt } from "./art";

interface Base { level: number; xp: number; codex: number; coins: number; streak: number; quests: string[] }

export default function EraTwo() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { urls } = useGameArt(["base.webp", "hero2.webp", "navi2.webp"]);
  const [base, setBase] = useState<Base | null>(null);
  const [whole, setWhole] = useState(false);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      const [{ data: p }, { data: q }] = await Promise.all([
        supabase.from("profiles").select("operator_level, xp_total, codex_points, cali_coins, current_streak").eq("id", user.id).maybeSingle(),
        supabase.from("quests").select("name").eq("user_id", user.id).eq("completed", false).limit(3),
      ]);
      setBase({
        level: p?.operator_level ?? 1,
        xp: p?.xp_total ?? 0,
        codex: p?.codex_points ?? 0,
        coins: p?.cali_coins ?? 0,
        streak: p?.current_streak ?? 0,
        quests: (q ?? []).map((r) => r.name),
      });
    })();
  }, [user]);

  const counters = base
    ? [["XP", base.xp], ["Codex", base.codex], ["Coins", base.coins], ["Streak", base.streak]]
    : [];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
        <span className="rounded-full border border-cyan-500/70 bg-slate-950 px-3 py-1 font-bold text-cyan-100">LV. {base?.level ?? "…"}</span>
        {counters.map(([label, value]) => (
          <span key={label} className="rounded-full border border-border bg-slate-950 px-3 py-1 text-cyan-100">
            {label} {Number(value).toLocaleString()}
          </span>
        ))}
      </div>
      {urls ? (
        <>
        <PaintedScene
          className={whole ? "aspect-video" : "aspect-[4/5] sm:aspect-video"}
          background={urls["base.webp"]}
          alt="Your base on a floating island"
          hero={{ src: urls["hero2.webp"], x: 46.5, y: 62.5, height: 22 }}
          navi={{ src: urls["navi2.webp"], x: 51.5, y: 62, height: 16.2 }}
          area={{ minX: 36, maxX: 64, minY: 52, maxY: 72 }}
          hotspots={[
            { label: "Quests", x: 28, y: 43, onPick: () => navigate("/quests") },
            { label: "Partners", x: 62.5, y: 39, onPick: () => navigate("/navi") },
            { label: "Shop", x: 20, y: 79, onPick: () => navigate("/shop") },
            { label: "Build", x: 71, y: 74, onPick: () => navigate("/worlds") },
          ]}
        />
        <button className="text-xs text-primary sm:hidden" onClick={() => setWhole((w) => !w)}>
          {whole ? "Zoom in" : "See the whole base"}
        </button>
        </>
      ) : (
        <div className="flex gap-2">
          <Link to="/" className="flex-1 rounded border border-primary py-2 text-center text-sm text-primary">Open Navi</Link>
          <Link to="/worlds" className="flex-1 rounded border border-border py-2 text-center text-sm">My World</Link>
        </div>
      )}
      <div className="rounded-lg border-2 border-cyan-700/70 bg-slate-950/90 p-3">
        <p className="font-mono text-xs font-bold text-cyan-100">ACTIVE QUESTS</p>
        <ul className="mt-1 space-y-1 text-sm">
          {base?.quests.length === 0 && <li className="text-muted-foreground">No open quests.</li>}
          {base?.quests.map((name, i) => <li key={`${name}-${i}`}>☐ {name}</li>)}
        </ul>
      </div>
      <div className="flex gap-2">
        <Link to="/worlds" className="flex flex-1 items-center justify-center gap-2 rounded-full border border-cyan-500/70 py-2 text-sm"><Hammer size={16} /> Build</Link>
        <Link to="/navi" className="flex flex-1 items-center justify-center gap-2 rounded-full border border-cyan-500/70 py-2 text-sm"><Bot size={16} /> Partners</Link>
      </div>
    </div>
  );
}
