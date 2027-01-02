import { useState } from "react";
import { FUSE_COST, fuse, fusionOf } from "@/lib/fusion";
import { SPECIES } from "@/lib/monsters";
import { Navi } from "@/lib/oneNavi";
import NaviFigure from "./NaviFigure";

/** Pick two captured programs and merge them into a new skin. Both originals stay. */
export default function FusionLab({ navi, essence, onFuse }: { navi: Navi; essence: number; onFuse: (change: (n: Navi) => Navi) => void }) {
  const [pick, setPick] = useState<string[]>([]);
  const [made, setMade] = useState("");
  const skins = navi.skins.filter((s) => s !== "NAVI");
  const child = pick.length === 2 ? fusionOf(navi, pick[0], pick[1]) : null;
  return (
    <div className="era-glass space-y-2 rounded-2xl p-3">
      <b className="text-sm text-amber-100">FUSION LAB</b>
      {skins.length < 2 ? <p className="text-xs text-muted-foreground">Capture two programs and you can merge them here.</p> : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {skins.map((s) => (
              <button key={s} aria-pressed={pick.includes(s)} onClick={() => { setMade(""); setPick((p) => (p.includes(s) ? p.filter((q) => q !== s) : [...p, s].slice(-2))); }}
                className={`era-card era-${SPECIES[s].kind} w-20 shrink-0 rounded-xl border-2 p-1 text-xs ${pick.includes(s) ? "border-amber-300" : "border-slate-600"}`}>
                <span className="flex h-12 items-end justify-center"><NaviFigure skin={s} px={44} /></span>
                <span className="block truncate">{s}</span>
              </button>
            ))}
          </div>
          <button disabled={!child || essence < FUSE_COST} onClick={() => { setMade(child!); onFuse((n) => fuse(n, pick[0], pick[1])); setPick([]); }}
            className="w-full rounded-xl border-b-4 border-fuchsia-900 bg-fuchsia-600 py-2 text-sm font-bold text-white disabled:opacity-40">
            {pick.length < 2 ? "Pick two" : child ? `Merge into something new (✧${FUSE_COST})` : "Already merged these two"}
          </button>
          {made && <p className="text-center text-sm text-amber-100" role="status">✦ {made} is born. Your Navi can wear it.</p>}
        </>
      )}
    </div>
  );
}
