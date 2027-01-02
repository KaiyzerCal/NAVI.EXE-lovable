import { CAMPS, Army, armyRoom, armySize, campPay, KINDS, NO_ARMY, Unit, UNITS } from "@/lib/war";
import { Town } from "@/lib/town";

/** Train troops, then march on the next camp. */
export default function ArmyPanel({ town, crystals, onTrain, onMarch }: { town: Town; crystals: number; onTrain: (u: Unit) => void; onMarch: (camp: number) => void }) {
  const army: Army = town.army ?? NO_ARMY;
  const room = armyRoom(town);
  const camp = Math.min(town.camps ?? 0, CAMPS.length - 1);
  const pay = campPay(camp);
  return (
    <div className="era-glass space-y-2 rounded-2xl p-3">
      <p className="flex justify-between text-sm"><b className="text-amber-100">ARMY</b><span>{armySize(army)}/{room} · {town.camps ?? 0}/{CAMPS.length} camps down</span></p>
      {!room ? (
        <p className="text-xs text-muted-foreground">Build a Barracks (Town Hall 2) to start an army.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {KINDS.map((k) => (
              <button key={k} disabled={armySize(army) >= room || crystals < UNITS[k].crystals} onClick={() => onTrain(k)} title={UNITS[k].about}
                className="rounded-xl border-2 border-indigo-300/60 bg-slate-950/80 p-1 text-center text-xs text-cyan-50 disabled:opacity-40">
                <b className="block" style={{ color: UNITS[k].color }}>{UNITS[k].name}</b>
                <span className="block">×{army[k]}</span>
                <span className="block text-muted-foreground">+1 ◆{UNITS[k].crystals}</span>
              </button>
            ))}
          </div>
          <button disabled={!armySize(army)} onClick={() => onMarch(camp)} className="w-full rounded-xl border-b-4 border-rose-900 bg-rose-600 py-2 text-sm font-bold text-white disabled:opacity-40">
            March on {CAMPS[camp]} (◆{pay.crystals} ✧{pay.essence})
          </button>
        </>
      )}
    </div>
  );
}
