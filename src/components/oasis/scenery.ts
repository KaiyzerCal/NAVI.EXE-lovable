// The ground, plants, sky and light of the 3D world, all drawn in code. Nothing is downloaded.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** A repeatable random run, so the world looks the same each time it is rebuilt. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Textures, painted once and shared ───────────────────────────
const made = new Map<string, THREE.CanvasTexture>();
function texture(name: string, w: number, h: number, paint: (g: CanvasRenderingContext2D, r: () => number) => void) {
  let t = made.get(name);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d")!, rng(name.length * 977 + name.charCodeAt(0)));
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.shared = true;
  made.set(name, t);
  return t;
}
export function dropTextures() {
  made.forEach((t) => t.dispose());
  made.clear();
}
export const dotTex = () => texture("dot", 128, 128, (g) => {
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, "rgba(255,255,255,1)");
  fade.addColorStop(0.35, "rgba(255,255,255,.45)");
  fade.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
});

type Floor = "plaza" | "garden" | "pond";
/** The top of one tile. `glow` paints only what shines by itself. Paths run to all four edges so tiles join into streets. */
function floor(kind: Floor, glow: boolean) {
  return texture(`${kind}-${glow ? "glow" : "map"}`, 256, 256, (g, r) => {
    g.fillStyle = glow ? "#000" : kind === "plaza" ? "#28566a" : "#1d5a55";
    g.fillRect(0, 0, 256, 256);
    if (!glow) {
      if (kind === "plaza") for (let y = 0; y < 256; y += 32) for (let x = (y / 32) % 2 ? -16 : 0; x < 256; x += 32) {
        g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.1})` : `rgba(0,0,0,${r() * 0.22})`;
        g.fillRect(x + 1, y + 1, 30, 30);
      }
      else for (let i = 0; i < 2600; i++) {
        g.strokeStyle = ["#2f8a70", "#1f6f66", "#48a884", "#174a50", "#3f7f9a"][Math.floor(r() * 5)];
        const x = r() * 256, y = r() * 256;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 4 - 2, y - 2 - r() * 5); g.stroke();
      }
    }
    // The paths.
    if (!glow) {
      g.fillStyle = "#3d7286";
      g.fillRect(108, 0, 40, 256); g.fillRect(0, 108, 256, 40);
      g.beginPath(); g.arc(128, 128, 52, 0, 7); g.fill();
      g.fillStyle = "rgba(0,0,0,.25)";
      for (let i = 0; i < 256; i += 20) { g.fillRect(108, i, 40, 2); g.fillRect(i, 108, 2, 40); }
    }
    g.strokeStyle = glow ? "#1ba9c4" : "#6ad4e4";
    g.lineWidth = 3;
    for (const o of [109, 147]) {
      for (const [from, to] of [[0, 78], [178, 256]]) {
        g.beginPath(); g.moveTo(o, from); g.lineTo(o, to); g.stroke();
        g.beginPath(); g.moveTo(from, o); g.lineTo(to, o); g.stroke();
      }
    }
    g.beginPath(); g.arc(128, 128, 54, 0, 7); g.stroke();
    // Circuit traces in the corners.
    g.lineWidth = 2;
    g.strokeStyle = glow ? "#0d6f86" : "#3fb3c8";
    g.fillStyle = g.strokeStyle;
    if (kind === "plaza") for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let i = 0; i < 3; i++) {
      const x = 128 + sx * (40 + i * 22), y = 128 + sy * (100 - i * 12);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, 128 + sy * 114); g.lineTo(x + sx * 14, 128 + sy * 124); g.stroke();
      g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill();
    }
    else for (let i = 0; i < 70; i++) {
      // Little glowing flowers.
      const x = r() * 256, y = r() * 256;
      if (Math.abs(x - 128) < 30 || Math.abs(y - 128) < 30) continue;
      g.fillStyle = ["#67e8f9", "#c4b5fd", "#f9a8d4", "#a7f3d0"][Math.floor(r() * 4)];
      g.beginPath(); g.arc(x, y, glow ? 1.8 : 2.4, 0, 7); g.fill();
    }
    // The rim.
    g.strokeStyle = glow ? "#22d3ee" : "#8ae9f5";
    g.lineWidth = 4;
    g.strokeRect(6, 6, 244, 244);
  });
}
const waterTex = () => {
  const t = texture("water", 128, 128, (g, r) => {
    g.fillStyle = "#1578a0"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 46; i++) {
      const x = r() * 128, y = r() * 128;
      g.strokeStyle = `rgba(190,250,255,${0.2 + r() * 0.6})`; g.lineWidth = 1.5;
      for (const dx of [-128, 0, 128]) { g.beginPath(); g.arc(x + dx, y, 5 + r() * 9, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

// ── Shapes ──────────────────────────────────────────────────────
function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
function join(list: THREE.BufferGeometry[]) {
  const geo = mergeGeometries(list);
  list.forEach((g) => g.dispose());
  return geo;
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z = 0) => (g.translate(x, y, z), g);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (top: number, bottom: number, h: number, sides = 8) => new THREE.CylinderGeometry(top, bottom, h, sides);
const ball = (r: number, detail = 1) => new THREE.IcosahedronGeometry(r, detail);
const lambert = (emissive = "#000000") => new THREE.MeshLambertMaterial({ vertexColors: true, emissive });
const basic = () => new THREE.MeshBasicMaterial({ vertexColors: true });

interface Spot { x: number; y: number; z: number; s: number; turn: number }
function instances(geo: THREE.BufferGeometry, material: THREE.Material, spots: Spot[], cast = false) {
  const m = new THREE.InstancedMesh(geo, material, spots.length);
  const o = new THREE.Object3D();
  spots.forEach((s, i) => {
    o.position.set(s.x, s.y, s.z);
    o.rotation.y = s.turn;
    o.scale.setScalar(s.s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.castShadow = cast;
  return m;
}
const glowMaterial = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ map: dotTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
function disc(size: number, x: number, y: number, z: number) {
  const g = new THREE.PlaneGeometry(size, size);
  g.rotateX(-Math.PI / 2);
  g.translate(x, y, z);
  return g;
}
export function groundGlow(color: string, size: number, opacity: number) {
  const m = new THREE.Mesh(disc(size, 0, 0.03, 0), glowMaterial(color, opacity));
  return m;
}

// ── The ground and everything growing on it ─────────────────────
export interface Cell { x: number; y: number; lit: boolean; built: boolean }
export interface Land { things: THREE.Object3D[]; tick: (t: number) => void }

/** Builds all the tiles at once, merged so the whole world is only a handful of draws. */
export function land(cells: Cell[], tile: number): Land {
  const things: THREE.Object3D[] = [];
  const r = rng(23);
  const bases: THREE.BufferGeometry[] = [], shine: THREE.BufferGeometry[] = [], stone: THREE.BufferGeometry[] = [], pools: THREE.BufferGeometry[] = [], ponds: THREE.BufferGeometry[] = [], mist: THREE.BufferGeometry[] = [], beams: THREE.BufferGeometry[] = [];
  const tops = new Map<Floor, THREE.BufferGeometry[]>();
  const trees: Spot[] = [], ferns: Spot[] = [], crystals: Spot[] = [], lamps: Spot[] = [], seats: Spot[] = [];
  const streets: Array<[number, number]> = [];
  const size = tile * 0.96;
  const spot = (x: number, z: number, s = 1, turn = r() * 6.28): Spot => ({ x, y: 0, z, s, turn });
  let gardens = 0;

  for (const cell of cells) {
    const x = cell.x * tile, z = cell.y * tile;
    if (!cell.lit) {
      // Undiscovered: a dim slab adrift below, with mist over it.
      bases.push(paint(at(box(size, 0.1, size), x, -0.55, z), "#0a2330"));
      shine.push(paint(at(box(size * 0.7, 0.012, 0.02), x, -0.495, z), "#0e4552"), paint(at(box(0.02, 0.012, size * 0.7), x, -0.495, z), "#0e4552"));
      mist.push(disc(tile * 1.7, x + r() - 0.5, -0.3 + r() * 0.1, z + r() - 0.5));
      continue;
    }
    streets.push([x, z]);
    bases.push(paint(at(box(size, 0.42, size), x, -0.22, z), "#15414f"));
    // Rock hanging under the island.
    const rock = new THREE.ConeGeometry(size * 0.55, 1.6 + r() * 1.6, 6);
    rock.rotateX(Math.PI);
    bases.push(paint(at(rock, x, -0.43 - rock.parameters.height / 2, z), "#0d2a38"));
    for (const s of [-1, 1]) {
      shine.push(paint(at(box(size, 0.035, 0.025), x, -0.2, z + s * (size / 2 + 0.005)), "#1cc8e0"));
      shine.push(paint(at(box(0.025, 0.035, size), x + s * (size / 2 + 0.005), -0.2, z), "#1cc8e0"));
    }
    const kind: Floor = cell.built ? "plaza" : gardens++ % 5 === 1 ? "pond" : "garden";
    const plane = new THREE.PlaneGeometry(size, size);
    plane.rotateX(-Math.PI / 2);
    plane.translate(x, 0, z);
    (tops.get(kind) ?? tops.set(kind, []).get(kind)!).push(plane);

    // Lamps at two corners.
    for (const [sx, sz] of [[-1, -1], [1, 1]]) {
      lamps.push(spot(x + sx * 1.68, z + sz * 1.68, 1, 0));
      pools.push(disc(1.8, x + sx * 1.68, 0.02, z + sz * 1.68));
    }

    if (cell.built) {
      // A six-sided dais for the place to stand on, with four light pylons.
      stone.push(paint(at(cyl(1.5, 1.62, 0.18, 6), x, 0.09, z), "#235366"), paint(at(cyl(1.2, 1.3, 0.18, 6), x, 0.27, z), "#2f6c7f"));
      const ring = new THREE.TorusGeometry(1.36, 0.028, 4, 6);
      ring.rotateX(Math.PI / 2);
      shine.push(paint(at(ring, x, 0.19, z), "#5eead4"));
      const inner = new THREE.TorusGeometry(0.95, 0.02, 4, 36);
      inner.rotateX(Math.PI / 2);
      shine.push(paint(at(inner, x, 0.37, z), "#22d3ee"));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const px = x + sx * 1.45, pz = z + sz * 1.45;
        stone.push(paint(at(cyl(0.08, 0.13, 0.7, 6), px, 0.35, pz), "#2f6475"));
        shine.push(paint(at(new THREE.OctahedronGeometry(0.11), px, 0.86, pz), "#a5f3fc"));
        pools.push(disc(1, px, 0.025, pz));
      }
      // A shaft of light that fades away as it rises.
      const beam = new THREE.CylinderGeometry(0.5, 1.15, 5.5, 20, 1, true);
      const up = beam.attributes.position, fade = new Float32Array(up.count * 3);
      for (let i = 0; i < up.count; i++) fade.fill(up.getY(i) > 0 ? 0 : 1, i * 3, i * 3 + 3);
      beam.setAttribute("color", new THREE.BufferAttribute(fade, 3));
      beams.push(at(beam, x, 3.1, z));
      pools.push(disc(4.6, x, 0.37, z));
      for (const [dx, dz] of [[-1.6, 0], [1.6, 0], [0, -1.65]]) ferns.push(spot(x + dx, z + dz, 0.8 + r() * 0.3));
    } else if (kind === "pond") {
      for (const [sx, sz] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) {
        const px = x + sx, pz = z + sz;
        const water = new THREE.CircleGeometry(0.66, 20);
        water.rotateX(-Math.PI / 2);
        ponds.push(at(water, px, 0.035, pz));
        const rim = new THREE.TorusGeometry(0.69, 0.07, 5, 20);
        rim.rotateX(Math.PI / 2);
        stone.push(paint(at(rim, px, 0.04, pz), "#4a8496"));
        for (let i = 0; i < 3; i++) stone.push(paint(at(cyl(0.1, 0.1, 0.012, 8), px + r() - 0.5, 0.045, pz + r() - 0.5), "#2fae84"));
        shine.push(paint(at(ball(0.04, 0), px + r() * 0.6 - 0.3, 0.07, pz + r() * 0.6 - 0.3), "#f9a8d4"));
        crystals.push(spot(px + sx * 0.72, pz + sz * 0.7, 0.55 + r() * 0.3));
      }
    } else {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const px = x + sx * (0.8 + r() * 0.5), pz = z + sz * (0.8 + r() * 0.5), roll = r();
        if (roll < 0.55) { trees.push(spot(px, pz, 0.75 + r() * 0.5)); pools.push(disc(1.5, px, 0.022, pz)); }
        else if (roll < 0.8) { crystals.push(spot(px, pz, 0.7 + r() * 0.6)); pools.push(disc(1.3, px, 0.022, pz)); }
        for (let i = 0; i < 2; i++) ferns.push(spot(x + sx * (0.5 + r() * 1.2), z + sz * (0.5 + r() * 1.2), 0.6 + r() * 0.6));
      }
      if (r() < 0.6) seats.push(spot(x + 0.72, z - 1.1, 1, -Math.PI / 2));
    }
  }

  const add = (geo: THREE.BufferGeometry[], material: THREE.Material, cast = false, receive = false) => {
    if (!geo.length) { material.dispose(); return null; }
    const m = new THREE.Mesh(join(geo), material);
    m.castShadow = cast;
    m.receiveShadow = receive;
    things.push(m);
    return m;
  };
  add(bases, lambert("#04141c"), false, true);
  add(stone, lambert("#07202a"), true, true);
  add(shine, basic());
  for (const [kind, geo] of tops) add(geo, new THREE.MeshLambertMaterial({ map: floor(kind === "pond" ? "garden" : kind, false), emissiveMap: floor(kind === "pond" ? "garden" : kind, true), emissive: "#ffffff", emissiveIntensity: 0.6 }), false, true);
  const water = add(ponds, new THREE.MeshBasicMaterial({ map: waterTex(), transparent: true, opacity: 0.92 }));
  add(pools, glowMaterial("#22d3ee", 0.16));
  add(mist, glowMaterial("#2f6f9f", 0.13));
  const light = add(beams, new THREE.MeshBasicMaterial({ color: "#22d3ee", vertexColors: true, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));

  // Plants: each kind is one shape drawn many times.
  const crown = { value: 0 };
  const sway = (material: THREE.Material) => {
    material.onBeforeCompile = (s) => {
      s.uniforms.wind = crown;
      s.vertexShader = "uniform float wind;\n" + s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n#ifdef USE_INSTANCING\n transformed.x += sin(wind * 1.4 + instanceMatrix[3].x + instanceMatrix[3].z) * max(0.0, position.y - 0.3) * 0.06;\n#endif");
    };
    return material;
  };
  if (trees.length) {
    things.push(instances(join([paint(at(cyl(0.045, 0.11, 0.75, 6), 0, 0.37), "#3c5568"), paint(at(cyl(0.02, 0.035, 0.34, 5).rotateZ(-0.8), 0.13, 0.62), "#3c5568")]), lambert(), trees, true));
    things.push(instances(join([
      paint(at(ball(0.36), 0, 0.98), "#1fa9a0"), paint(at(ball(0.24), 0.28, 0.82, 0.08), "#2a8fb8"), paint(at(ball(0.25), -0.24, 0.86, -0.1), "#16857f"), paint(at(ball(0.21), 0.03, 1.3), "#5eead4"),
    ]), sway(lambert("#0b3b44")), trees, true));
    const fruit = [[0.3, 1.1, 0.2], [-0.33, 0.95, 0.14], [0.05, 1.38, 0.17], [-0.1, 0.9, 0.34], [0.42, 0.85, -0.1]].map(([x, y, z]) => paint(at(ball(0.035, 0), x, y, z), "#c9fbff"));
    things.push(instances(join(fruit), sway(basic()), trees));
  }
  if (ferns.length) things.push(instances(join(
    [0, 1, 2, 3, 4].map((i) => paint(at(new THREE.ConeGeometry(0.055, 0.34, 4).rotateZ(-0.5).rotateY(i * 1.26), Math.cos(i * 1.26) * 0.1, 0.13, -Math.sin(i * 1.26) * 0.1), i % 2 ? "#34c7a0" : "#2a8fb8")),
  ), lambert("#0a3038"), ferns));
  if (crystals.length) {
    const shard = (rad: number, h: number, x: number, z: number, lean: number, color: string) => paint(at(new THREE.OctahedronGeometry(rad).scale(1, h / rad / 2, 1).rotateZ(lean), x, h * 0.4, z), color);
    things.push(instances(join([shard(0.14, 0.95, 0, 0, 0.05, "#7dd3fc"), shard(0.1, 0.6, 0.18, 0.05, -0.35, "#a78bfa"), shard(0.09, 0.48, -0.16, 0.08, 0.4, "#5eead4"), shard(0.07, 0.34, 0.03, 0.2, 0.15, "#c4b5fd")]),
      new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#1b4a66", flatShading: true }), crystals, true));
  }
  if (lamps.length) {
    things.push(instances(join([paint(at(cyl(0.022, 0.038, 0.85, 6), 0, 0.42), "#3e6678"), paint(at(cyl(0.08, 0.1, 0.07, 8), 0, 0.035), "#4c7e90"), paint(at(cyl(0.09, 0.05, 0.04, 6), 0, 0.86), "#4c7e90")]), lambert(), lamps));
    things.push(instances(paint(at(ball(0.08), 0, 0.95), "#d5fbff"), basic(), lamps));
  }
  if (seats.length) things.push(instances(join([
    paint(at(box(0.55, 0.045, 0.18), 0, 0.18), "#4f8fa3"), paint(at(box(0.55, 0.15, 0.03), 0, 0.3, -0.1), "#4f8fa3"),
    paint(at(box(0.04, 0.18, 0.16), -0.22, 0.09), "#2d5666"), paint(at(box(0.04, 0.18, 0.16), 0.22, 0.09), "#2d5666"),
  ]), lambert("#06202a"), seats, true));

  // Lights drifting along the streets, and motes in the air.
  const runners = new Float32Array(Math.min(60, streets.length * 2) * 3);
  const motes = new Float32Array(Math.min(220, streets.length * 12) * 3);
  const homes = Array.from({ length: motes.length / 3 }, () => { const [x, z] = streets[Math.floor(r() * streets.length)]; return [x + r() * tile - tile / 2, 0.2 + r() * 3, z + r() * tile - tile / 2, r() * 6.28]; });
  const points = (data: Float32Array, color: string, s: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ map: dotTex(), color, size: s, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    p.frustumCulled = false;
    things.push(p);
    return g;
  };
  const run = streets.length ? points(runners, "#a5f3fc", 0.34) : null;
  const drift = streets.length ? points(motes, "#99f6e4", 0.14) : null;
  const tick = (t: number) => {
    crown.value = t;
    for (let i = 0; i < runners.length / 3; i++) {
      const [x, z] = streets[(i * 7) % streets.length];
      const k = ((t * 0.28 + i * 0.37) % 1) * tile - tile / 2, along = i % 2;
      runners.set([x + (along ? k : 0.01), 0.05, z + (along ? 0.01 : k)], i * 3);
      // Over a dais the light runs on top of it.
      if (Math.abs(k) < 1.5) runners[i * 3 + 1] = -1;
    }
    homes.forEach(([x, y, z, a], i) => motes.set([x + Math.sin(t * 0.3 + a) * 0.5, y + Math.sin(t * 0.7 + a * 2) * 0.35, z + Math.cos(t * 0.25 + a) * 0.5], i * 3));
    if (run) run.attributes.position.needsUpdate = true;
    if (drift) drift.attributes.position.needsUpdate = true;
    if (water) (water.material as THREE.MeshBasicMaterial).map!.offset.set(Math.sin(t * 0.3) * 0.08, t * 0.03);
    if (light) (light.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(t * 1.3) * 0.03;
  };
  tick(0);
  return { things, tick };
}

// ── Sky and far places ──────────────────────────────────────────
export function sky(): { group: THREE.Group; tick: (t: number) => void } {
  const group = new THREE.Group();
  const r = rng(9);
  const dome = new THREE.SphereGeometry(220, 32, 32);
  const p = dome.attributes.position, colors = new Float32Array(p.count * 3), c = new THREE.Color();
  // Bright at the horizon, deep above and below.
  const stops: Array<[number, string]> = [[-1, "#010308"], [-0.45, "#05121f"], [-0.16, "#0b3044"], [0, "#17687a"], [0.08, "#243a6e"], [0.3, "#0c1236"], [1, "#02030c"]];
  for (let i = 0; i < p.count; i++) {
    const up = p.getY(i) / 220;
    const j = stops.findIndex(([h]) => h >= up);
    const [h0, a] = stops[Math.max(0, j - 1)], [h1, b] = stops[Math.max(0, j)];
    c.set(a).lerp(new THREE.Color(b), h1 === h0 ? 0 : (up - h0) / (h1 - h0));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  dome.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  group.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));

  const stars = new Float32Array(2100);
  for (let i = 0; i < stars.length; i += 3) {
    const a = r() * 6.28, up = Math.asin(r() * 1.7 - 0.7);
    stars.set([Math.cos(a) * Math.cos(up) * 200, Math.sin(up) * 200, Math.sin(a) * Math.cos(up) * 200], i);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(stars, 3));
  group.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: "#d5f3ff", size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.75, fog: false })));

  const planet = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture("planet", 512, 512, (g, rr) => {
    const halo = g.createRadialGradient(256, 256, 100, 256, 256, 250);
    halo.addColorStop(0, "rgba(80,200,255,.45)"); halo.addColorStop(1, "rgba(80,200,255,0)");
    g.fillStyle = halo; g.fillRect(0, 0, 512, 512);
    const ringHalf = (from: number, to: number) => { for (let i = 0; i < 5; i++) { g.strokeStyle = `rgba(150,230,255,${0.65 - i * 0.1})`; g.lineWidth = 6 - i; g.beginPath(); g.ellipse(256, 256, 190 + i * 13, 48 + i * 4, -0.3, from, to); g.stroke(); } };
    ringHalf(Math.PI, Math.PI * 2);
    g.save(); g.beginPath(); g.arc(256, 256, 118, 0, 7); g.clip();
    const body = g.createLinearGradient(170, 150, 350, 370);
    body.addColorStop(0, "#8be9f5"); body.addColorStop(0.45, "#3b5fb8"); body.addColorStop(1, "#0a0f35");
    g.fillStyle = body; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 16; i++) { g.strokeStyle = `rgba(${rr() < 0.5 ? "255,255,255" : "10,10,60"},${rr() * 0.28})`; g.lineWidth = 3 + rr() * 12; g.beginPath(); g.ellipse(256, 140 + i * 16, 190, 40, -0.3, 0, Math.PI); g.stroke(); }
    g.restore();
    ringHalf(0, Math.PI);
  }), fog: false, depthWrite: false }));
  planet.position.set(-170, -13, -88);
  planet.scale.setScalar(50);
  group.add(planet);

  // Northern-light ribbons that slowly ripple.
  const veil = texture("veil", 256, 128, (g, rr) => {
    for (let x = 0; x < 256; x += 2) {
      const a = Math.sin((x / 256) * Math.PI) * (0.25 + rr() * 0.75), top = 10 + Math.sin(x / 21) * 10 + rr() * 16;
      const fade = g.createLinearGradient(0, top, 0, 120);
      fade.addColorStop(0, "rgba(255,255,255,0)"); fade.addColorStop(0.7, `rgba(255,255,255,${a})`); fade.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = fade; g.fillRect(x, top, 2, 120 - top);
    }
  });
  const veils = [["#22d3ee", -2.3, 10], ["#a78bfa", -2.9, 24], ["#34d399", -1.6, 18]].map(([color, angle, y]) => {
    const band = new THREE.CylinderGeometry(160, 160, 40, 32, 1, true, (angle as number) + Math.PI, 0.9);
    const m = new THREE.Mesh(band, new THREE.MeshBasicMaterial({ map: veil, color: color as string, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    m.position.y = y as number;
    group.add(m);
    return m;
  });

  // Other islands far off, each with lit towers.
  const rocks: Spot[] = [], spires: Spot[] = [], lights: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.28 + r() * 0.2, d = 55 + r() * 55, x = Math.cos(a) * d, z = Math.sin(a) * d, y = -14 + r() * 13, s = 0.8 + r() * 1.5;
    rocks.push({ x, y, z, s, turn: r() * 6 });
    for (let j = 0; j < 3; j++) {
      const t: Spot = { x: x + (r() - 0.5) * 3 * s, y, z: z + (r() - 0.5) * 3 * s, s: s * (0.4 + r() * 0.7), turn: r() * 6 };
      spires.push(t);
      lights.push(paint(at(new THREE.OctahedronGeometry(0.22), t.x, t.y + 3.3 * t.s, t.z), "#7de8f7"));
      lights.push(paint(at(box(0.08, 2.2 * t.s, 0.08), t.x, t.y + 1.2 * t.s, t.z + 0.5 * t.s), "#2a93ad"));
    }
  }
  const under = new THREE.ConeGeometry(3.4, 4.5, 6);
  under.rotateX(Math.PI);
  group.add(instances(join([paint(at(under, 0, -2.25), "#0d2a3a"), paint(at(cyl(3.4, 3.4, 0.35, 6), 0, 0.17), "#1c4c60")]), lambert(), rocks));
  group.add(instances(join([paint(at(cyl(0.32, 0.6, 2.4, 6), 0, 1.2), "#183a58"), paint(at(new THREE.ConeGeometry(0.42, 0.9, 6), 0, 2.85), "#27607a")]), lambert("#06182a"), spires));
  group.add(new THREE.Mesh(join(lights), basic()));

  // A grid of light on the deep below.
  const grid = new THREE.GridHelper(440, 88, "#1a7f94", "#0f4d63");
  grid.position.y = -18;
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.22;
  group.add(grid);

  return {
    group,
    tick: (t) => veils.forEach((m, i) => { m.rotation.y = Math.sin(t * 0.07 + i * 2) * 0.12; m.scale.y = 1 + Math.sin(t * 0.4 + i) * 0.15; }),
  };
}
