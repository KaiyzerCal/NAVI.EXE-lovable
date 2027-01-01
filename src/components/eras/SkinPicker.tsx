import { ABILITIES, movesOf, SPECIES } from "@/lib/monsters";
import { Navi, naviMon } from "@/lib/oneNavi";
import NaviFigure from "./NaviFigure";

export default function SkinPicker({ navi, art, onWear }: { navi: Navi; art?: string; onWear: (skin: string) => void }) {
  const worn = SPECIES[navi.skin];
  return (
    <div className="space-y-2 rounded-lg border border-border p-2 font-mono">
      <p className="text-xs">
        <b>Your Navi Lv{navi.level}</b> · {worn.kind} · {movesOf(naviMon(navi)).join(", ")}
      </p>
      <p className="text-[10px] text-muted-foreground">{ABILITIES[worn.ability]} (Abilities work from Era 2.)</p>
      <ul className="grid grid-cols-4 gap-2">
        {navi.skins.map((s) => (
          <li key={s}>
            <button aria-pressed={navi.skin === s} onClick={() => onWear(s)} className={`w-full rounded border p-1 text-[10px] ${navi.skin === s ? "border-amber-400" : "border-border"}`}>
              <span className="flex h-12 items-end justify-center"><NaviFigure skin={s} art={art} px={44} /></span>
              <span className="block truncate">{s === "NAVI" ? "Original" : s}</span>
              <span className="block text-muted-foreground">{SPECIES[s].kind}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
