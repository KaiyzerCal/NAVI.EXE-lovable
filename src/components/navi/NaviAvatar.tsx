import type { Mood } from "@/lib/navi";

// Original head shapes: each is a helmet outline in a 48x48 box.
const SHAPES = [
  "M24 4 L40 14 V32 L24 44 L8 32 V14 Z",
  "M10 20 C10 9 16 5 24 5 C32 5 38 9 38 20 V34 C38 40 32 43 24 43 C16 43 10 40 10 34 Z",
  "M8 10 L18 14 L24 5 L30 14 L40 10 L38 34 L24 44 L10 34 Z",
  "M12 8 H36 L42 24 L36 40 H12 L6 24 Z",
  "M24 5 C36 5 43 14 43 25 C43 36 35 43 24 43 C13 43 5 36 5 25 C5 14 12 5 24 5 Z",
  "M14 6 L34 6 L42 18 L32 44 L16 44 L6 18 Z",
];

export default function NaviAvatar({ color, shape, face = "calm", size = 44 }: { color: string; shape: number; face?: Mood["face"]; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={{ filter: `drop-shadow(0 0 5px ${color}99)` }}>
      <path d={SHAPES[Math.abs(shape) % SHAPES.length]} fill={`${color}26`} stroke={color} strokeWidth="2" strokeLinejoin="round" />
      <rect x="12" y="18" width="24" height="14" rx="6" fill="#0a0e1a" stroke={color} strokeWidth="1" />
      {face === "happy" && <path d="M16 26 q3 -5 6 0 M26 26 q3 -5 6 0" stroke={color} strokeWidth="2" fill="none" strokeLinecap="round" />}
      {face === "fired" && <path d="M16 22 l6 3 M32 22 l-6 3 M18 27 h3 M27 27 h3" stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" />}
      {face === "calm" && <path d="M19 23 v4 M29 23 v4" stroke={color} strokeWidth="2.6" strokeLinecap="round" />}
      {face === "sleepy" && <path d="M16 25 h6 M26 25 h6" stroke={color} strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}
