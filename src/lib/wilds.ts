// Era 2's adventure zones: run, jump and fight from the side. Pure physics and rules
// so they can be tested; Wilds.tsx draws them. Distances are in screen pixels.

export const FLOOR = 200;
export const VIEW = 360;

export type Beast = "jelly" | "snail" | "mite" | "krab" | "puff" | "imp";
export const BEASTS: Record<Beast, { name: string; hp: number; hit: number; speed: number; crystals: number; xp: number }> = {
  jelly: { name: "Jellybit", hp: 30, hit: 6, speed: 22, crystals: 3, xp: 3 },
  snail: { name: "Mossnail", hp: 46, hit: 8, speed: 14, crystals: 4, xp: 4 },
  mite: { name: "Sparkmite", hp: 55, hit: 11, speed: 46, crystals: 6, xp: 6 },
  krab: { name: "Rustkrab", hp: 90, hit: 14, speed: 28, crystals: 8, xp: 8 },
  puff: { name: "Puffcloud", hp: 120, hit: 18, speed: 36, crystals: 11, xp: 11 },
  imp: { name: "Glitchimp", hp: 170, hit: 24, speed: 52, crystals: 15, xp: 15 },
};

export interface Platform { x: number; y: number; w: number }
export interface Zone {
  id: string;
  name: string;
  /** Town Hall level that opens it. */
  hall: number;
  width: number;
  sky: [string, string];
  hills: [string, string];
  ground: [string, string];
  platforms: Platform[];
  /** [what, where along, which platform or -1 for the floor] */
  spawns: [Beast, number, number][];
  boss: { name: string; beast: Beast; hp: number; hit: number; skin: string };
}

const ledges = (width: number): Platform[] => Array.from({ length: Math.floor(width / 280) }, (_, i) => ({ x: 170 + i * 280, y: i % 2 ? 96 : 142, w: 130 }));
const zone = (id: string, name: string, hall: number, width: number, sky: [string, string], hills: [string, string], ground: [string, string], beasts: Beast[], boss: Zone["boss"]): Zone => {
  const platforms = ledges(width);
  const spawns: Zone["spawns"] = [];
  for (let i = 0; i < Math.floor(width / 190); i++) spawns.push([beasts[i % beasts.length], 300 + i * 170, -1]);
  platforms.forEach((p, i) => spawns.push([beasts[(i + 1) % beasts.length], p.x + p.w / 2, i]));
  return { id, name, hall, width, sky, hills, ground, platforms, spawns, boss };
};

export const ZONES: Zone[] = [
  zone("shore", "Sunny Shallows", 1, 1200, ["#8fd8ff", "#fff1c9"], ["#9ad4a8", "#6fbf7d"], ["#7cc653", "#b9814f"], ["jelly", "jelly", "snail"], { name: "Big Wobble", beast: "jelly", hp: 200, hit: 10, skin: "AQUACAT" }),
  zone("grove", "Lantern Grove", 2, 1500, ["#6a58b8", "#f7b6a0"], ["#4f8a6a", "#2f6650"], ["#4fae5e", "#7a5236"], ["snail", "mite", "jelly"], { name: "Old Mossback", beast: "snail", hp: 380, hit: 15, skin: "DEERLING" }),
  zone("quarry", "Rustpeak Quarry", 4, 1700, ["#f4a259", "#ffe2b0"], ["#c1774f", "#8f4f38"], ["#c99a5b", "#6e4a38"], ["krab", "mite", "krab"], { name: "Quarry King", beast: "krab", hp: 700, hit: 24, skin: "GOLEM" }),
  zone("clouds", "Cloudstep Heights", 6, 1900, ["#3f7fd6", "#d9f2ff"], ["#cfe6ff", "#a9ccf5"], ["#eef6ff", "#9fb6d8"], ["puff", "mite", "puff"], { name: "Storm Mother", beast: "puff", hp: 1100, hit: 32, skin: "TEMPEST" }),
  zone("rift", "Static Rift", 8, 2100, ["#14052e", "#8a2be2"], ["#3b1766", "#24093f"], ["#7c3aed", "#1e1038"], ["imp", "puff", "imp"], { name: "The Unwritten", beast: "imp", hp: 1900, hit: 44, skin: "XENOMORPH" }),
];

export interface Mob { id: number; beast: Beast; name: string; x: number; y: number; lo: number; hi: number; dir: 1 | -1; hp: number; max: number; hit: number; hurt: number; dead: number; boss: boolean }
export interface Pop { x: number; y: number; text: string; t: number; bad?: boolean }
export interface Drop { x: number; y: number; crystals: number }
export interface Run {
  zone: string;
  x: number; y: number; vx: number; vy: number; face: 1 | -1; grounded: boolean;
  hp: number; maxHp: number; power: number;
  swing: number; burst: number; burstCd: number; safe: number;
  mobs: Mob[]; drops: Drop[]; pops: Pop[];
  crystals: number; xp: number; kills: number; boss: boolean; over: boolean;
  /** Energy for spells, and the count of the current attack chain. */
  mp: number; combo: number; chain: number; zap: number;
}
export interface Input { left: boolean; right: boolean; jump: boolean; attack: boolean; burst: boolean; cast: boolean; mend: boolean }
export const IDLE: Input = { left: false, right: false, jump: false, attack: false, burst: false, cast: false, mend: false };
export const BURST_CD = 5;
export const MAX_MP = 3;

export function startRun(zoneId: string, level: number, edge: number): Run {
  const z = ZONES.find((q) => q.id === zoneId)!;
  const mobs: Mob[] = z.spawns.map(([beast, x, p], i) => {
    const b = BEASTS[beast];
    const ledge = p >= 0 ? z.platforms[p] : null;
    return { id: i, beast, name: b.name, x, y: ledge ? ledge.y : FLOOR, lo: ledge ? ledge.x + 10 : x - 60, hi: ledge ? ledge.x + ledge.w - 10 : x + 60, dir: i % 2 ? 1 : -1, hp: b.hp, max: b.hp, hit: b.hit, hurt: 0, dead: 0, boss: false };
  });
  const end = z.width - 90;
  mobs.push({ id: mobs.length, beast: z.boss.beast, name: z.boss.name, x: end, y: FLOOR, lo: end - 110, hi: end + 40, dir: -1, hp: z.boss.hp, max: z.boss.hp, hit: z.boss.hit, hurt: 0, dead: 0, boss: true });
  const maxHp = 90 + level * 8 + edge * 10;
  return {
    zone: zoneId, x: 60, y: FLOOR, vx: 0, vy: 0, face: 1, grounded: true, hp: maxHp, maxHp, power: 12 + level * 2 + edge * 3,
    swing: 0, burst: 0, burstCd: 0, safe: 1, mobs, drops: [], pops: [], crystals: 0, xp: 0, kills: 0, boss: false, over: false, mp: MAX_MP, combo: 0, chain: 0, zap: 0,
  };
}

export function stepRun(s: Run, input: Input, dt: number, rng: () => number = Math.random): Run {
  if (s.over) return s;
  const z = ZONES.find((q) => q.id === s.zone)!;
  const n: Run = { ...s, mobs: s.mobs.map((m) => ({ ...m })), drops: [...s.drops], pops: s.pops.map((p) => ({ ...p, t: p.t - dt, y: p.y - 30 * dt })).filter((p) => p.t > 0) };
  const tick = (v: number) => Math.max(0, v - dt);
  n.swing = tick(n.swing); n.burst = tick(n.burst); n.burstCd = tick(n.burstCd); n.safe = tick(n.safe); n.zap = tick(n.zap); n.chain = tick(n.chain);
  if (n.chain === 0) n.combo = 0;

  // Walking, jumping, landing on ledges from above.
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir) n.face = dir as 1 | -1;
  n.vx = dir * 140;
  if (input.jump && n.grounded) { n.vy = -370; n.grounded = false; }
  n.vy += 900 * dt;
  n.x = Math.max(16, Math.min(z.width - 16, n.x + n.vx * dt));
  const before = n.y;
  n.y += n.vy * dt;
  let floor = FLOOR;
  for (const p of z.platforms) if (n.x >= p.x && n.x <= p.x + p.w && before <= p.y + 0.5 && p.y < floor) floor = p.y;
  if (n.y >= floor && n.vy >= 0) { n.y = floor; n.vy = 0; n.grounded = true; } else n.grounded = false;

  // Attacks reach a short way in front; the burst hits all around.
  const swinging = input.attack && n.swing === 0;
  const bursting = input.burst && n.burstCd === 0;
  // Swings in quick succession chain; the third one is a finisher.
  if (swinging) { n.swing = 0.35; n.combo = (n.combo % 3) + 1; n.chain = 0.9; }
  const finisher = swinging && n.combo === 3;
  // A spell strikes everything in front; mending heals. Both spend energy.
  const casting = input.cast && n.zap === 0 && n.mp >= 1;
  if (casting) { n.mp -= 1; n.zap = 0.5; }
  if (input.mend && n.zap === 0 && n.mp >= 2 && n.hp < n.maxHp) {
    const heal = Math.round(n.maxHp * 0.35);
    n.mp -= 2; n.zap = 0.5;
    n.pops.push({ x: n.x, y: n.y - 60, text: `+${Math.min(heal, n.maxHp - n.hp)}`, t: 0.9 });
    n.hp = Math.min(n.maxHp, n.hp + heal);
  }
  if (bursting) { n.burstCd = BURST_CD; n.burst = 0.4; }

  for (const m of n.mobs) {
    const b = BEASTS[m.beast];
    if (m.dead > 0) {
      if (!m.boss && (m.dead = tick(m.dead)) === 0) m.hp = m.max;
      continue;
    }
    m.hurt = tick(m.hurt);
    if (m.hurt === 0) {
      m.x += m.dir * b.speed * dt;
      if (m.x < m.lo) m.dir = 1;
      if (m.x > m.hi) m.dir = -1;
    }
    const ahead = (m.x - n.x) * n.face;
    const size = m.boss ? 34 : 16;
    const reached = swinging && ahead > -10 && ahead < 46 + size && Math.abs(m.y - n.y) < 30 + size;
    const caught = bursting && Math.abs(m.x - n.x) < 110 && Math.abs(m.y - n.y) < 90;
    const zapped = casting && ahead > -10 && ahead < 210 && Math.abs(m.y - n.y) < 50 + size;
    if (reached || caught || zapped) {
      const dmg = Math.max(1, Math.round(n.power * (caught ? 2.2 : zapped ? 1.6 : finisher ? 1.8 : 1) * (0.85 + rng() * 0.3)));
      m.hp -= dmg;
      m.hurt = 0.25;
      m.x += (m.boss ? 4 : 14) * (m.x >= n.x ? 1 : -1);
      n.pops.push({ x: m.x, y: m.y - size * 2 - 6, text: String(dmg), t: 0.8 });
      if (m.hp <= 0) {
        m.hp = 0;
        m.dead = m.boss ? 1 : 7;
        n.kills += 1;
        n.mp = Math.min(MAX_MP, n.mp + 1);
        n.xp += m.boss ? b.xp * 12 : b.xp;
        if (m.boss) n.boss = true;
        n.drops.push({ x: m.x, y: m.y, crystals: m.boss ? b.crystals * 20 : b.crystals });
      }
    } else if (n.safe === 0 && Math.abs(m.x - n.x) < size + 8 && Math.abs(m.y - n.y) < size + 14) {
      n.hp = Math.max(0, n.hp - m.hit);
      n.safe = 1;
      n.vy = -220;
      n.grounded = false;
      n.x = Math.max(16, n.x - (m.x >= n.x ? 26 : -26));
      n.pops.push({ x: n.x, y: n.y - 50, text: `-${m.hit}`, t: 0.8, bad: true });
    }
  }
  n.drops = n.drops.filter((d) => {
    if (Math.abs(d.x - n.x) > 24 || Math.abs(d.y - n.y) > 30) return true;
    n.crystals += d.crystals;
    n.pops.push({ x: d.x, y: d.y - 30, text: `+◆${d.crystals}`, t: 0.9 });
    return false;
  });
  if (n.hp === 0) n.over = true;
  return n;
}

/** Falling costs half of what you were carrying. */
export const haul = (r: Run) => ({ crystals: r.over ? Math.floor(r.crystals / 2) : r.crystals + r.drops.reduce((a, d) => a + d.crystals, 0), xp: r.xp });
