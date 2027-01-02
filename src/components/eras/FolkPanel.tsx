import { useState } from "react";
import { befriend, demand, FAVOURS, GIFT_COST, MAX_FRIEND, says, townsfolk } from "@/lib/folk";
import { Town } from "@/lib/town";

/** Who lives here, what they wish for, and what the city is short of. */
export default function FolkPanel({ town, crystals, day, onBefriend }: { town: Town; crystals: number; day: string; onBefriend: (id: number, how: "chat" | "gift") => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const need = demand(town);
  const people = townsfolk(town);
  return (
    <div className="era-glass space-y-2 rounded-2xl p-3">
      <b className="text-sm text-amber-100">TOWNSFOLK</b>
      <div className="grid grid-cols-3 gap-2 text-xs">
        {([["Homes", need.homes], ["Work", need.work], ["Fun", need.fun]] as const).map(([label, n]) => (
          <div key={label}>
            <span>{label} demand</span>
            <div className="h-2 overflow-hidden rounded bg-slate-800"><div className={`h-full ${n > 60 ? "bg-rose-400" : n > 25 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${Math.max(6, n)}%` }} /></div>
          </div>
        ))}
      </div>
      {!people.length && <p className="text-xs text-muted-foreground">Build a House and someone will move in.</p>}
      <ul className="space-y-1">
        {people.map((p) => (
          <li key={p.id} className="rounded-xl border border-indigo-300/40 bg-slate-950/70 p-2 text-sm">
            <button className="flex w-full justify-between gap-2 text-left" aria-expanded={open === p.id} onClick={() => { setOpen((o) => (o === p.id ? null : p.id)); if (p.friend.chatted !== day) onBefriend(p.id, "chat"); }}>
              <span>{p.content ? "🙂" : "💭"} <b>{p.name}</b> <span className="text-xs text-muted-foreground">{p.trait}</span></span>
              <span className="text-rose-300">♥ {p.friend.level}/{MAX_FRIEND}</span>
            </button>
            {open === p.id && (
              <div className="mt-1 space-y-1">
                <p className="text-cyan-50">“{says(p)}”</p>
                <button className="rounded border border-rose-300/60 px-2 py-1 text-xs disabled:opacity-40" disabled={p.friend.gifted === day || crystals < GIFT_COST || p.friend.level >= MAX_FRIEND} onClick={() => onBefriend(p.id, "gift")}>
                  {p.friend.gifted === day ? "Gift given today" : `Give a gift ◆${GIFT_COST}`}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {people.length > 0 && <p className="text-xs text-muted-foreground">Talk once a day. Friends repay you at ♥ {Object.keys(FAVOURS).join(", ")}.</p>}
    </div>
  );
}
