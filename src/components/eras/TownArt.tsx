import type { Building, Kind } from "@/lib/town";

/** Half tile width and height of the isometric grid. */
export const TW = 32;
export const TH = 16;
export const iso = (x: number, y: number) => ({ sx: (x - y) * TW, sy: (x + y) * TH });

/** Walls and roofs for each age: Camp, Village, Town, City, Citadel. */
const AGE = [
  { left: "#8a6a45", right: "#a98356", roof: "#c9a15f", trim: "#f3dca8" },
  { left: "#b7a488", right: "#d9c7a8", roof: "#c0563b", trim: "#fff2d6" },
  { left: "#8f9bb0", right: "#b6c1d4", roof: "#2f6fa8", trim: "#e6f2ff" },
  { left: "#5f6b87", right: "#8390b0", roof: "#3ec6c0", trim: "#c9fffb" },
  { left: "#3d3566", right: "#5a4f92", roof: "#f2c14e", trim: "#fff3c4" },
];

const pts = (p: [number, number][]) => p.map((q) => q.join(",")).join(" ");
/** The thick cartoon outline everything on the island shares. */
const INK = { stroke: "#3a2416", strokeWidth: 1.2, strokeLinejoin: "round" as const };

/** An isometric block standing on a tile centred at 0,0. */
function Block({ w = 0.7, h, y = 0, left, right, top }: { w?: number; h: number; y?: number; left: string; right: string; top: string }) {
  const a = TW * w;
  const b = TH * w;
  return (
    <g transform={`translate(0 ${-y})`} {...INK}>
      <polygon points={pts([[-a, 0], [0, b], [0, b - h], [-a, -h]])} fill={left} />
      <polygon points={pts([[a, 0], [0, b], [0, b - h], [a, -h]])} fill={right} />
      <polygon points={pts([[-a, -h], [0, b - h], [a, -h], [0, -b - h]])} fill={top} />
    </g>
  );
}

// Roofs bulge a little, like a storybook house.
function Roof({ w = 0.75, y, h, color }: { w?: number; y: number; h: number; color: string }) {
  const a = TW * w + 3;
  const b = TH * w + 2;
  return (
    <g {...INK}>
      <path d={`M${-a} ${-y} Q${-a * 0.7} ${b * 0.4 - y - h * 0.2} 0 ${b - y} L0 ${-y - h - 4} Q${-a * 0.5} ${-y - h * 0.5} ${-a} ${-y} Z`} fill={color} />
      <path d={`M${a} ${-y} Q${a * 0.7} ${b * 0.4 - y - h * 0.2} 0 ${b - y} L0 ${-y - h - 4} Q${a * 0.5} ${-y - h * 0.5} ${a} ${-y} Z`} fill={color} style={{ filter: "brightness(1.25)" }} />
    </g>
  );
}

const windows = (n: number, h: number, color: string) =>
  Array.from({ length: n }, (_, i) => (
    <g key={i}>
      <rect x={-14} y={-h + 8 + i * 9} width={4} height={5} fill={color} transform="skewY(26.5)" />
      <rect x={10} y={-h + 8 + i * 9} width={4} height={5} fill={color} transform="skewY(-26.5)" />
    </g>
  ));

const Flag = ({ y, color }: { y: number; color: string }) => (
  <g>
    <line x1={0} y1={-y} x2={0} y2={-y - 14} stroke="#334155" strokeWidth={1.5} />
    <polygon points={pts([[0, -y - 14], [12, -y - 11], [0, -y - 7]])} fill={color} />
  </g>
);

/** What a building looks like: it gets taller and gains parts as it levels, and changes style with the age. */
export function BuildingArt({ b, age }: { b: Pick<Building, "kind" | "level" | "broken" | "ready">; age: number }) {
  const c = AGE[age];
  const L = b.level;
  const h = 12 + L * 3;
  const win = Math.min(4, Math.ceil(L / 2));
  const glow = "#fde68a";
  const house = (extra?: JSX.Element, roof = c.roof, w = 0.65) => (
    <>
      <Block w={w} h={h} left={c.left} right={c.right} top={c.trim} />
      {windows(Math.max(0, win - 1), h, glow)}
      <Roof w={w + 0.08} y={h} h={10 + L} color={roof} />
      {extra}
    </>
  );
  const art: Record<Kind, () => JSX.Element> = {
    hall: () => (
      <g transform="scale(1.7)">
        <Block w={0.9} h={6} left="#6b7280" right="#9ca3af" top="#d1d5db" />
        <Block w={0.7} h={h} y={6} left={c.left} right={c.right} top={c.trim} />
        {windows(win, h + 6, glow)}
        {L >= 3 && [-1, 1].map((s) => (<g key={s} transform={`translate(${s * 20} 4)`}><Block w={0.2} h={h + 8} left={c.left} right={c.right} top={c.trim} /><Roof w={0.24} y={h + 8} h={9} color={c.roof} /></g>))}
        <Roof w={0.75} y={h + 6} h={12 + L} color={c.roof} />
        {L >= 5 && <circle cx={0} cy={-h - 14 - L} r={4} fill="#67e8f9" className="animate-pulse" />}
        <Flag y={h + 16 + L} color="#22d3ee" />
      </g>
    ),
    house: () => house(L >= 4 ? <g transform="translate(14 -4)"><Block w={0.18} h={h} left={c.left} right={c.right} top={c.roof} /></g> : undefined, ["#d9804f", "#c0563b", "#8b5cf6", "#0ea5a4", "#f2c14e"][age], 0.55),
    mine: () => (
      <>
        <polygon points={pts([[-24, 2], [-8, -16 - L * 2], [4, -8], [12, -22 - L * 2], [26, 2], [0, 14]])} fill="#64748b" />
        <polygon points={pts([[-8, 6], [-8, -4], [0, -9], [8, -4], [8, 6]])} fill="#111827" />
        {Array.from({ length: Math.min(6, L) }, (_, i) => <polygon key={i} points={pts([[-20 + i * 8, 4], [-17 + i * 8, -8], [-14 + i * 8, 4]])} fill="#67e8f9" />)}
        {L >= 6 && <g transform="translate(-16 -10)"><Block w={0.18} h={14} left={c.left} right={c.right} top={c.roof} /></g>}
      </>
    ),
    forge: () => house(
      <><rect x={8} y={-h - 18} width={7} height={18} fill="#374151" /><circle cx={11} cy={-h - 24} r={4} fill="#9ca3af" opacity={0.7} className="animate-pulse" /><circle cx={0} cy={2} r={4} fill="#fb923c" className="animate-pulse" /></>, "#7f1d1d"),
    dome: () => (
      <>
        <Block w={0.75} h={6 + L} left={c.left} right={c.right} top={c.trim} />
        <path d={`M-22 ${-6 - L} A22 ${16 + L * 2} 0 0 1 22 ${-6 - L} Z`} fill="#7dd3fc" opacity={0.75} />
        <path d={`M0 ${-22 - L * 3} L0 ${-6 - L} M-12 ${-6 - L} Q-10 ${-18 - L * 2} 0 ${-22 - L * 3} Q10 ${-18 - L * 2} 12 ${-6 - L}`} stroke="#e0f2fe" fill="none" />
        {L >= 5 && <circle cx={0} cy={-24 - L * 3} r={3} fill={glow} />}
      </>
    ),
    gate: () => (
      <>
        <Block w={0.8} h={5} left="#4b5563" right="#6b7280" top="#9ca3af" />
        <path d={`M-16 -2 L-16 ${-22 - L * 2} Q0 ${-42 - L * 2} 16 ${-22 - L * 2} L16 -2`} stroke={c.left} strokeWidth={6 + L / 3} fill="none" />
        <ellipse cx={0} cy={-18 - L} rx={10} ry={14 + L} fill="#d946ef" opacity={0.65} className="animate-pulse" />
      </>
    ),
    store: () => house(<g transform="translate(-16 6)"><Block w={0.16} h={8} left="#92400e" right="#b45309" top="#fbbf24" /></g>, "#78716c", 0.75),
    clinic: () => house(<g transform={`translate(0 ${-h - 16 - L})`}><rect x={-2} y={-6} width={4} height={12} fill="#ef4444" /><rect x={-6} y={-2} width={12} height={4} fill="#ef4444" /></g>, "#f8fafc"),
    market: () => (
      <>
        <Block w={0.7} h={9} left="#92400e" right="#b45309" top="#fcd34d" />
        <rect x={-18} y={-26 - L} width={2} height={20 + L} fill="#57534e" /><rect x={16} y={-26 - L} width={2} height={20 + L} fill="#57534e" />
        {Array.from({ length: 6 }, (_, i) => <polygon key={i} points={pts([[-21 + i * 7, -26 - L], [-14 + i * 7, -26 - L], [-17 + i * 7, -17 - L]])} fill={i % 2 ? "#fff7ed" : "#f43f5e"} />)}
      </>
    ),
    dojo: () => (<>{house(undefined, "#1f2937", 0.75)}<Roof w={0.95} y={h - 3} h={7} color="#dc2626" /><Roof w={0.6} y={h + 7} h={10} color="#1f2937" /></>),
    barracks: () => (<>{house(undefined, "#334155", 0.8)}<rect x={-1} y={-h - 40 - L} width={2} height={20} fill="#475569" /><polygon points={pts([[1, -h - 40 - L], [20, -h - 34 - L], [1, -h - 28 - L]])} fill="#38bdf8" /><circle cx={-18} cy={-6} r={7} fill="#38bdf8" stroke="#0f172a" strokeWidth={2} /></>),
    lab: () => house(<><circle cx={0} cy={-h - 20 - L} r={6 + L / 3} fill="#a78bfa" opacity={0.85} className="animate-pulse" /><ellipse cx={0} cy={-h - 20 - L} rx={14} ry={4} fill="none" stroke="#c4b5fd" /></>, c.roof, 0.6),
    harbor: () => (
      <>
        <Block w={0.85} h={4} left="#78350f" right="#92400e" top="#d6a46c" />
        <path d="M-18 -8 L18 -8 L10 0 L-10 0 Z" fill="#7c2d12" />
        <rect x={-1} y={-34 - L} width={2} height={26 + L} fill="#334155" />
        <polygon points={pts([[1, -34 - L], [18, -18], [1, -14]])} fill="#f8fafc" />
      </>
    ),
    turret: () => (
      <>
        <Block w={0.4} h={14 + L * 2} left={c.left} right={c.right} top={c.trim} />
        <circle cx={0} cy={-20 - L * 2} r={7} fill="#334155" />
        <line x1={0} y1={-20 - L * 2} x2={14 + L} y2={-26 - L * 2} stroke="#0f172a" strokeWidth={3 + L / 4} />
        <circle cx={0} cy={-20 - L * 2} r={2.5} fill="#f43f5e" className="animate-pulse" />
      </>
    ),
    wall: () => (<><Block w={0.8} h={7 + L * 1.5} left={c.left} right={c.right} top={c.trim} />{L >= 4 && <line x1={-20} y1={-9 - L * 1.5} x2={20} y2={-9 - L * 1.5} stroke="#22d3ee" strokeWidth={1.5} />}</>),
    park: () => (
      <>
        <polygon points={pts([[-28, 0], [0, 14], [28, 0], [0, -14]])} fill="#4ade80" />
        {Array.from({ length: Math.min(5, 1 + L) }, (_, i) => { const x = [-14, 12, 0, -4, 16][i]; const y = [-2, 2, -8, 6, -4][i]; return (<g key={i}><rect x={x - 1} y={y - 6} width={2} height={6} fill="#78350f" /><circle cx={x} cy={y - 10} r={6} fill={i % 2 ? "#16a34a" : "#f9a8d4"} /></g>); })}
      </>
    ),
    road: () => <polygon points={pts([[-TW, 0], [0, TH], [TW, 0], [0, -TH]])} fill="#cbb994" stroke="#a8956d" />,
    lamp: () => (<><rect x={-1.5} y={-24} width={3} height={24} fill="#475569" /><circle cx={0} cy={-27} r={5} fill={glow} /><circle cx={0} cy={-27} r={11} fill={glow} opacity={0.25} className="animate-pulse" /></>),
    tree: () => (<><rect x={-2} y={-10} width={4} height={10} fill="#7c5a3a" /><polygon points={pts([[0, -38], [11, -22], [6, -9], [-6, -9], [-11, -22]])} fill="#67e8f9" stroke="#0e7490" /></>),
    banner: () => (<><rect x={-1} y={-34} width={2.5} height={34} fill="#475569" /><polygon points={pts([[1, -34], [18, -34], [13, -27], [18, -20], [1, -20]])} fill="#f472b6" /></>),
    fountain: () => (<><ellipse cx={0} cy={0} rx={20} ry={9} fill="#94a3b8" /><ellipse cx={0} cy={-2} rx={15} ry={6} fill="#38bdf8" /><rect x={-2} y={-18} width={4} height={16} fill="#cbd5e1" /><path d="M0 -18 q-14 0 -11 14 M0 -18 q14 0 11 14" stroke="#bae6fd" strokeWidth={2} fill="none" className="animate-pulse" /></>),
    statue: () => (<><Block w={0.35} h={10} left="#475569" right="#64748b" top="#94a3b8" /><circle cx={0} cy={-30} r={7} fill="#e2e8f0" /><polygon points={pts([[-8, -10], [-6, -23], [6, -23], [8, -10]])} fill="#cbd5e1" /><circle cx={0} cy={-30} r={2.5} fill="#22d3ee" /></>),
  };
  return (
    <g style={b.broken ? { filter: "grayscale(1) brightness(0.55)" } : b.ready ? { opacity: 0.75 } : undefined}>
      <ellipse cx={3} cy={3} rx={b.kind === "road" ? 0 : b.kind === "hall" ? 50 : 22} ry={b.kind === "hall" ? 22 : 9} fill="rgba(0,0,0,0.22)" />
      {art[b.kind]()}
      {b.ready && <g><line x1={-22} y1={2} x2={-22} y2={-30} stroke="#f59e0b" strokeWidth={2} /><line x1={22} y1={2} x2={22} y2={-30} stroke="#f59e0b" strokeWidth={2} /><line x1={-22} y1={-26} x2={22} y2={-26} stroke="#f59e0b" strokeWidth={2} /></g>}
      {b.broken && <text x={0} y={-20} textAnchor="middle" fontSize={18}>🔥</text>}
    </g>
  );
}
