// The cartoon cast of Era 2: big heads, thick outlines, bright colours. All original, drawn in code.
import type { Beast } from "@/lib/wilds";

const INK = "#2b1a12";

export function Chibi({ hair = "#5a3420", shirt = "#e4572e", swing = false, walking = false }: { hair?: string; shirt?: string; swing?: boolean; walking?: boolean }) {
  return (
    <g stroke={INK} strokeWidth={1.6} strokeLinejoin="round">
      <g className={walking ? "toon-legs" : undefined}>
        <path d="M-6 -8 L-8 0 L-2 0 L-1 -8 Z" fill="#3b4a6b" />
        <path d="M6 -8 L8 0 L2 0 L1 -8 Z" fill="#3b4a6b" />
      </g>
      <path d="M-9 -8 Q-10 -20 0 -20 Q10 -20 9 -8 Z" fill={shirt} />
      <circle cx={0} cy={-31} r={13} fill="#ffd9b3" />
      <path d="M-13 -31 Q-15 -47 0 -46 Q16 -47 13 -30 Q9 -40 2 -38 Q-4 -34 -13 -31 Z" fill={hair} />
      <ellipse cx={3} cy={-29} rx={2.2} ry={3.2} fill={INK} stroke="none" />
      <ellipse cx={10} cy={-29} rx={1.8} ry={3} fill={INK} stroke="none" />
      <circle cx={3.8} cy={-30.3} r={0.9} fill="#fff" stroke="none" />
      <circle cx={10.6} cy={-30.3} r={0.8} fill="#fff" stroke="none" />
      <circle cx={-1} cy={-24} r={2} fill="#ff9d8a" opacity={0.7} stroke="none" />
      <path d="M4 -23 q3 2 5 0" fill="none" strokeWidth={1.1} />
      <g transform={swing ? "rotate(70 7 -15)" : "rotate(-35 7 -15)"}>
        <rect x={5} y={-34} width={4} height={18} rx={2} fill="#8ee8ff" />
        <rect x={3} y={-18} width={8} height={4} rx={1} fill="#f2c14e" />
      </g>
      <circle cx={8} cy={-14} r={3} fill="#ffd9b3" />
    </g>
  );
}

const BODY: Record<Beast, string> = { jelly: "#5fd0ff", snail: "#8ed66a", mite: "#ffd23f", krab: "#ff6b4a", puff: "#e8f0ff", imp: "#b45cff" };

/** Feet at 0,0, about 30 wide. */
export function Critter({ beast, hurt = false, boss = false }: { beast: Beast; hurt?: boolean; boss?: boolean }) {
  const c = hurt ? "#ffffff" : BODY[beast];
  const eyes = (y: number, x = 5) => (
    <g stroke="none">
      {[-x, x].map((dx) => (<g key={dx}><ellipse cx={dx} cy={y} rx={3} ry={3.8} fill="#fff" /><circle cx={dx - 0.8} cy={y + 0.6} r={2} fill={INK} /></g>))}
      {boss && <path d={`M${-x - 5} ${y - 7} l8 3 M${x + 5} ${y - 7} l-8 3`} stroke={INK} strokeWidth={2} />}
    </g>
  );
  return (
    <g stroke={INK} strokeWidth={1.6} strokeLinejoin="round" className="toon-squash">
      {beast === "jelly" && (<><path d="M-16 0 Q-19 -24 0 -27 Q19 -24 16 0 Q8 4 0 0 Q-8 4 -16 0 Z" fill={c} /><ellipse cx={-7} cy={-20} rx={4} ry={2.4} fill="#fff" opacity={0.75} stroke="none" />{eyes(-12)}<path d="M-3 -5 q3 3 6 0" fill="none" /></>)}
      {beast === "snail" && (<><path d="M-18 0 Q-18 -8 -6 -8 L16 -8 Q20 0 14 0 Z" fill="#f4d7a1" /><circle cx={4} cy={-16} r={13} fill={c} /><path d="M4 -16 m-7 0 a7 7 0 1 1 7 7 a4 4 0 1 1 0 -8" fill="none" /><path d="M-12 -8 v-10 M-6 -8 v-11" fill="none" /><circle cx={-12} cy={-19} r={3} fill="#fff" /><circle cx={-6} cy={-20} r={3} fill="#fff" /><circle cx={-12.6} cy={-19} r={1.4} fill={INK} /><circle cx={-6.6} cy={-20} r={1.4} fill={INK} /></>)}
      {beast === "mite" && (<><path d="M-12 -2 l-6 2 M12 -2 l6 2 M-8 -1 v3 M8 -1 v3" fill="none" /><circle cx={0} cy={-13} r={12} fill={c} /><path d="M-6 -23 l-5 -9 l6 3 M6 -23 l5 -9 l-6 3" fill="#fff8b0" />{eyes(-14, 4.5)}<path d="M-4 -6 l2 2 l2 -2 l2 2 l2 -2" fill="none" /></>)}
      {beast === "krab" && (<><path d="M-14 -4 l-6 6 M-9 -2 l-3 4 M14 -4 l6 6 M9 -2 l3 4" fill="none" /><ellipse cx={0} cy={-11} rx={17} ry={11} fill={c} /><path d="M-15 -16 Q-27 -30 -16 -30 L-19 -24 L-11 -27 Q-9 -20 -15 -16 Z" fill={c} /><path d="M15 -16 Q27 -30 16 -30 L19 -24 L11 -27 Q9 -20 15 -16 Z" fill={c} />{eyes(-15, 5)}<path d="M-5 -6 h10" fill="none" /></>)}
      {beast === "puff" && (<><path d="M-18 -6 Q-22 -18 -11 -19 Q-12 -32 1 -30 Q14 -33 13 -20 Q23 -18 17 -6 Q10 1 0 -4 Q-10 2 -18 -6 Z" fill={c} />{eyes(-16)}<ellipse cx={0} cy={-8} rx={3} ry={2} fill={INK} /></>)}
      {beast === "imp" && (<><path d="M-10 0 l2 -8 M10 0 l-2 -8" strokeWidth={4} /><path d="M-13 -8 Q-16 -28 0 -28 Q16 -28 13 -8 Z" fill={c} /><path d="M-11 -24 l-7 -12 l12 6 Z M11 -24 l7 -12 l-12 6 Z" fill="#ff4fd8" />{eyes(-18, 5)}<path d="M-6 -11 q6 6 12 0 z" fill="#fff" /></>)}
    </g>
  );
}
