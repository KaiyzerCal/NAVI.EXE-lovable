import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { SPECIES } from "@/lib/monsters";
import { capture, Navi } from "@/lib/oneNavi";

export interface Rival { user_id: string; name: string; level: number; skin: string; skins: string[] }
// Newer than the generated types.
const db = () => supabase as any;

/** The other players: battle their Navi, or send them one of your programs. */
export default function Friends({ navi, onBattle, onNavi }: { navi: Navi; onBattle: (r: Rival) => void; onNavi: (change: (n: Navi) => Navi) => void }) {
  const { user } = useAuth();
  const [players, setPlayers] = useState<Rival[] | null>(null);
  const [gift, setGift] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await db().rpc("era_players");
    if (error || !Array.isArray(data)) return setPlayers(null);
    setPlayers(data);
    const { data: gifts } = await db().from("era_gifts").select("id, skin").eq("to_id", user.id).eq("claimed", false);
    for (const g of gifts ?? []) {
      if (!SPECIES[g.skin]) continue;
      onNavi((n) => capture(n, g.skin));
      await db().from("era_gifts").update({ claimed: true }).eq("id", g.id);
      setNote(`A gift arrived: your Navi can wear ${g.skin}.`);
    }
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);

  if (!players) return null;
  const spare = navi.skins.filter((s) => s !== "NAVI");

  return (
    <div className="era-glass space-y-2 rounded-2xl p-3">
      <b className="text-sm text-amber-100">FRIENDS</b>
      {note && <p className="text-xs text-emerald-200" role="status">{note}</p>}
      {!players.length && <p className="text-xs text-muted-foreground">Nobody else has played an era yet.</p>}
      {players.map((p) => (
        <div key={p.user_id} className="space-y-1 rounded-xl border border-indigo-300/40 bg-slate-950/70 p-2 text-sm">
          <p><b>{p.name}</b> <span className="text-xs text-muted-foreground">Navi Lv{p.level} · {p.skins.length} skins</span></p>
          <div className="flex flex-wrap gap-2">
            <button className="rounded border border-amber-400 px-2 py-1 text-xs text-amber-100" onClick={() => onBattle(p)}>⚔ Battle their Navi</button>
            {spare.length > 0 && (
              <>
                <select aria-label={`Program to send ${p.name}`} value={gift} onChange={(e) => setGift(e.target.value)} className="rounded border border-border bg-slate-950 px-1 text-xs">
                  <option value="">Pick a program</option>
                  {spare.filter((s) => !p.skins.includes(s)).map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button className="rounded border border-cyan-500 px-2 py-1 text-xs text-cyan-100 disabled:opacity-40" disabled={!gift}
                  onClick={async () => {
                    const { error } = await db().from("era_gifts").insert({ to_id: p.user_id, skin: gift });
                    setNote(error ? "It did not send. Try again." : `Sent ${gift} to ${p.name}. You keep yours too.`);
                    setGift("");
                  }}>
                  Send
                </button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
