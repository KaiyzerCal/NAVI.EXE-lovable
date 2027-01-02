import { bondLevel, DECK_SIZE, EARNED, nature, NATURES, pool, toggleMove, toNext } from "@/lib/deck";
import { MOVES, movesOf } from "@/lib/monsters";
import { Navi, naviMon } from "@/lib/oneNavi";

/** Pick the moves your Navi takes into battle. */
export default function CommandDeck({ navi, quests, onChange }: { navi: Navi; quests: number; onChange: (change: (n: Navi) => Navi) => void }) {
  const deck = movesOf(naviMon(navi));
  const have = pool(navi, quests);
  const next = EARNED.find(([m]) => !have.includes(m));
  return (
    <div className="era-glass space-y-2 rounded-2xl p-3">
      <b className="text-sm text-amber-100">COMMAND DECK {deck.length}/{DECK_SIZE}</b>
      <div className="grid grid-cols-2 gap-2">
        {have.map((m) => (
          <button key={m} aria-pressed={deck.includes(m)} onClick={() => onChange((n) => toggleMove(n, movesOf(naviMon(n)), m))}
            className={`era-card era-${MOVES[m].kind} rounded-xl border-2 px-2 py-2 text-left text-sm ${deck.includes(m) ? "border-amber-300" : "border-slate-600 opacity-70"}`}>
            <b className="block">{deck.includes(m) ? "✦ " : ""}{m}</b>
            <span className="text-xs text-muted-foreground">{MOVES[m].heal ? "heals" : MOVES[m].guard ? "guards" : `${MOVES[m].kind} · ${MOVES[m].power}`}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Tap to add or remove. {next ? `Next move, ${next[0]}, unlocks at ${next[1]} finished quests (you have ${quests}).` : "Every earned move is unlocked."}
      </p>
    </div>
  );
}

/** How close you and your Navi are, and what that has made of it. */
export function BondCard({ navi }: { navi: Navi }) {
  const level = bondLevel(navi.bond);
  const kind = NATURES[nature(navi.bond)];
  return (
    <div className="era-glass rounded-2xl p-3 text-sm">
      <p className="flex justify-between"><b className="text-amber-100">BOND {level}/10</b><span style={{ color: kind.aura }}>{level ? `${kind.name} Navi` : "Just met"}</span></p>
      <div className="my-1 h-2 overflow-hidden rounded bg-slate-800"><div className="h-full" style={{ width: `${level * 10}%`, background: kind.aura }} /></div>
      <p className="text-xs text-muted-foreground">
        {level ? `Its nature is ${kind.says}. ` : "Finish quests, win fights and talk to it. "}
        {level < 10 && `${toNext(navi.bond)} more to the next bond.`} Every 3 bond levels, it fights 1 level higher.
      </p>
    </div>
  );
}
