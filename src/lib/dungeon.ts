// Dungeons: rooms of puzzles, tools, keys and a guardian, one step at a time. Pure rules.
export type Dir = "up" | "down" | "left" | "right";
export type Tool = "pulse" | "tether";
export const TOOLS: Record<Tool, { name: string; does: string }> = {
  pulse: { name: "Pulse Hammer", does: "Breaks cracked walls." },
  tether: { name: "Data Tether", does: "Swings you across a one-tile gap." },
};
export const SIZE = 9;

// # wall  . floor  D door  L locked door  b block  s switch  G gate (opens when every switch holds a block)
// k key  P pulse hammer  T tether  * treasure  c cracked wall  w gap  e static wisp  B guardian
export interface Dungeon {
  id: string;
  name: string;
  intro: string;
  start: { room: string; x: number; y: number };
  /** Rooms sit on a grid: "x,y". A door on an edge leads to the room on that side. */
  rooms: Record<string, string[]>;
  boss: { name: string; skin: string; hp: number };
  pays: { crystals: number; essence: number };
}

export const DUNGEONS: Record<string, Dungeon> = {
  relay: {
    id: "relay", name: "The Sunken Relay", intro: "An old relay tower under your island. Something in it is still transmitting Static.",
    start: { room: "1,2", x: 4, y: 7 },
    boss: { name: "The Garbled Warden", skin: "GOLEM", hp: 3 },
    pays: { crystals: 150, essence: 60 },
    rooms: {
      "1,2": ["####D####", "#.......#", "#.##.##.#", "#...e...#", "#.##.##.#", "#.......#", "#..###..#", "#.......#", "#########"],
      "1,1": ["####L####", "#.......#", "#.#...#.#", "#...e...#", "D.......D", "#.......#", "#.#...#.#", "#.......#", "####D####"],
      "2,1": ["#########", "#...#...#", "#.b.#.P.#", "#...G...#", "D...#...#", "#.s.#####", "#.......#", "#..e....#", "#########"],
      "0,1": ["#########", "#...#...#", "#.k.c...#", "#...#...#", "#####...D", "#.......#", "#.e...e.#", "#.......#", "#########"],
      "1,0": ["#########", "#...B...#", "#.......#", "#.s...s.#", "#.......#", "#.b...b.#", "#.......#", "#.......#", "####D####"],
    },
  },
  drive: {
    id: "drive", name: "The Old Drive", intro: "A forgotten disk inside the computer. Its sectors are still locked tight.",
    start: { room: "0,1", x: 1, y: 4 },
    boss: { name: "The Bad Sector", skin: "HEXCORE", hp: 3 },
    pays: { crystals: 90, essence: 40 },
    rooms: {
      "0,1": ["#########", "#.......#", "#.##.##.#", "#.......#", "#...e...D", "#.......#", "#.##.##.#", "#.......#", "#########"],
      "1,1": ["####L####", "#.......#", "#.......#", "#wwwwwww#", "D.......D", "#.......#", "#...e...#", "#.......#", "####D####"],
      "1,2": ["####D####", "#.......#", "#.b...b.#", "#.......#", "#.s.e.s.#", "#.......#", "####G####", "#...T...#", "#########"],
      "2,1": ["#########", "#.......#", "#...e...#", "#.......#", "D...w.k.#", "#...w...#", "#####...#", "#.......#", "#########"],
      "1,0": ["#########", "#...B...#", "#.......#", "#.s.....#", "#.......#", "#.b.....#", "#.......#", "#.......#", "####D####"],
    },
  },
};

export interface Wisp { x: number; y: number }
export interface Run {
  dungeon: string;
  room: string;
  x: number;
  y: number;
  face: Dir;
  hearts: number;
  maxHearts: number;
  keys: number;
  tools: Tool[];
  /** Things changed for good: "room:x,y" for taken items and broken walls, "room:gate" for opened gates. */
  done: string[];
  blocks: string[];
  wisps: Wisp[];
  bossHp: number;
  steps: number;
  log: string;
  over: "won" | "lost" | null;
}

const VEC: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const key = (x: number, y: number) => `${x},${y}`;
export const dungeonOf = (r: Run) => DUNGEONS[r.dungeon];

/** What is on a tile now, after everything you have changed. */
export function tileAt(r: Run, x: number, y: number): string {
  const t = dungeonOf(r).rooms[r.room][y]?.[x] ?? "#";
  if ("be".includes(t)) return ".";
  if (r.done.includes(`${r.room}:${x},${y}`)) return t === "D" || t === "L" ? "D" : ".";
  if (t === "G" && r.done.includes(`${r.room}:gate`)) return ".";
  return t;
}

function marks(room: string[], mark: string) {
  const out: Wisp[] = [];
  room.forEach((row, y) => [...row].forEach((t, x) => { if (t === mark) out.push({ x, y }); }));
  return out;
}

function enter(r: Run, room: string, x: number, y: number): Run {
  const plan = DUNGEONS[r.dungeon].rooms[room];
  const cleared = r.done.includes(`${room}:clear`);
  return { ...r, room, x, y, blocks: marks(plan, "b").map((b) => key(b.x, b.y)), wisps: cleared ? [] : marks(plan, "e") };
}

export function begin(id: string, extraHearts = 0): Run {
  const d = DUNGEONS[id];
  const hearts = 3 + Math.max(0, Math.min(3, extraHearts));
  return enter({ dungeon: id, room: d.start.room, x: 0, y: 0, face: "up", hearts, maxHearts: hearts, keys: 0, tools: [], done: [], blocks: [], wisps: [], bossHp: d.boss.hp, steps: 0, log: d.intro, over: null }, d.start.room, d.start.x, d.start.y);
}

/** Put the blocks back if a puzzle got stuck. */
export const resetRoom = (r: Run): Run => {
  const plan = dungeonOf(r).rooms[r.room];
  return { ...r, blocks: marks(plan, "b").map((b) => key(b.x, b.y)), log: "The room settles back the way it was." };
};

/** The guardian's shield drops only while every switch in its room holds a block. */
export const shielded = (r: Run) => marks(dungeonOf(r).rooms[r.room], "s").some((s) => !r.blocks.includes(key(s.x, s.y)));

const walkable = (r: Run, x: number, y: number) => ".sD".includes(tileAt(r, x, y)) && !r.blocks.includes(key(x, y));

export function step(r: Run, dir: Dir): Run {
  if (r.over) return r;
  const [dx, dy] = VEC[dir];
  const x = r.x + dx;
  const y = r.y + dy;
  let n: Run = { ...r, face: dir, steps: r.steps + 1, log: "" };

  // Off the edge through a door: into the next room.
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) {
    if (tileAt(r, r.x, r.y) !== "D") return { ...r, face: dir };
    const [rx, ry] = r.room.split(",").map(Number);
    const next = `${rx + dx},${ry + dy}`;
    if (!dungeonOf(r).rooms[next]) return { ...r, face: dir };
    return enter(n, next, (x + SIZE) % SIZE, (y + SIZE) % SIZE);
  }

  const wisp = r.wisps.findIndex((w) => w.x === x && w.y === y);
  if (wisp >= 0) {
    const wisps = r.wisps.filter((_, i) => i !== wisp);
    return { ...n, wisps, done: wisps.length ? n.done : [...n.done, `${n.room}:clear`], log: "Your Navi scatters a wisp of Static." };
  }

  const t = tileAt(r, x, y);
  const here = `${r.room}:${x},${y}`;
  if (r.blocks.includes(key(x, y))) {
    const bx = x + dx;
    const by = y + dy;
    const free = ".s".includes(tileAt(r, bx, by)) && !r.blocks.includes(key(bx, by)) && !r.wisps.some((w) => w.x === bx && w.y === by) && bx > 0 && by > 0 && bx < SIZE - 1 && by < SIZE - 1;
    if (!free) return { ...r, face: dir, log: "It will not budge that way." };
    n = { ...n, x, y, blocks: r.blocks.map((b) => (b === key(x, y) ? key(bx, by) : b)) };
    const plan = dungeonOf(r).rooms[r.room];
    const gate = marks(plan, "G").length > 0;
    if (gate && !n.done.includes(`${r.room}:gate`) && marks(plan, "s").every((s) => n.blocks.includes(key(s.x, s.y)))) {
      n = { ...n, done: [...n.done, `${r.room}:gate`], log: "Something heavy slides open." };
    } else if (plan.join("").includes("B") && !shielded(n)) n.log = "The guardian's shield flickers out!";
  } else if (t === "B") {
    if (shielded(r)) return { ...r, face: dir, log: "A shield of Static. The switches on the floor feed it." };
    const bossHp = r.bossHp - 1;
    return bossHp <= 0
      ? { ...n, bossHp: 0, over: "won", log: `${dungeonOf(r).boss.name} falls quiet. The signal is clear.` }
      : { ...n, bossHp, log: `A clean hit! ${bossHp} to go.` };
  } else if (t === "L") {
    if (!r.keys) return { ...r, face: dir, log: "Locked. There is a key somewhere." };
    return { ...n, keys: r.keys - 1, done: [...n.done, here], log: "The lock gives way." };
  } else if (t === "c") {
    if (!r.tools.includes("pulse")) return { ...r, face: dir, log: "This wall is cracked. Something heavy could break it." };
    return { ...n, done: [...n.done, here], log: "The wall bursts apart." };
  } else if (t === "w") {
    if (!r.tools.includes("tether")) return { ...r, face: dir, log: "A gap in the data. Too wide to step across." };
    if (!walkable(r, x + dx, y + dy)) return { ...r, face: dir, log: "Nowhere to land over there." };
    n = { ...n, x: x + dx, y: y + dy, log: "Your Navi swings you across." };
  } else if ("kPT*".includes(t)) {
    n = { ...n, x, y, done: [...n.done, here] };
    if (t === "k") { n.keys += 1; n.log = "A key!"; }
    else if (t === "*") n.log = "A cache of crystals.";
    else { const tool: Tool = t === "P" ? "pulse" : "tether"; n.tools = [...n.tools, tool]; n.log = `You found the ${TOOLS[tool].name}. ${TOOLS[tool].does}`; }
  } else if (walkable(r, x, y)) {
    n = { ...n, x, y };
  } else return { ...r, face: dir };

  return haunt(n);
}

/** Wisps drift closer every other step, and sting if they reach you. */
function haunt(r: Run): Run {
  if (r.steps % 2 || !r.wisps.length) return r;
  let hearts = r.hearts;
  let stung = false;
  const taken = new Set(r.wisps.map((w) => key(w.x, w.y)));
  const wisps = r.wisps.map((w) => {
    const dx = Math.sign(r.x - w.x);
    const dy = Math.sign(r.y - w.y);
    const tries = Math.abs(r.x - w.x) >= Math.abs(r.y - w.y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
    for (const [mx, my] of tries) {
      if (!mx && !my) continue;
      const nx = w.x + mx;
      const ny = w.y + my;
      if (nx === r.x && ny === r.y) { hearts -= 1; stung = true; return w; }
      if (!taken.has(key(nx, ny)) && walkable(r, nx, ny) && tileAt(r, nx, ny) !== "D") { taken.delete(key(w.x, w.y)); taken.add(key(nx, ny)); return { x: nx, y: ny }; }
    }
    return w;
  });
  return { ...r, wisps, hearts: Math.max(0, hearts), over: hearts <= 0 ? "lost" : r.over, log: stung ? "Static stings! Strike it by stepping into it." : r.log };
}

/** The first clear pays in full and teaches a skin; later runs pay a quarter. */
export function reward(id: string, cleared: string[], won: boolean, treasures: number) {
  const d = DUNGEONS[id];
  const first = won && !cleared.includes(id);
  const share = !won ? 0 : first ? 1 : 0.25;
  return { first, crystals: Math.round(d.pays.crystals * share) + treasures * 20, essence: Math.round(d.pays.essence * share) };
}
