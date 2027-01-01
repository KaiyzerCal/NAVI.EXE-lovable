import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import NaviActor, { useLooks, WALK_CSS, type Resident } from "./NaviActor";
import { place, type Landmark } from "./OasisWorld";
import * as scenery from "./scenery";

const TILE = 4;

/** A round, soft-edged cut of a picture, so it stands on the ground without a hard square. */
function soften(img: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const side = Math.min(img.width, img.height);
  g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 512, 512);
  g.globalCompositeOperation = "destination-in";
  const fade = g.createRadialGradient(256, 256, 130, 256, 256, 250);
  fade.addColorStop(0, "#000");
  fade.addColorStop(1, "transparent");
  g.fillStyle = fade;
  g.fillRect(0, 0, 512, 512);
  return c;
}

function label(text: string, color: string, height: number) {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  g.font = "40px monospace";
  c.width = Math.ceil(g.measureText(text).width) + 36;
  c.height = 56;
  g.font = "40px monospace";
  g.fillStyle = "rgba(0,0,0,.8)";
  g.beginPath();
  g.roundRect?.(0, 0, c.width, c.height, 28);
  g.fill();
  g.fillStyle = color;
  g.textBaseline = "middle";
  g.fillText(text, 18, 30);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  sprite.scale.set((height * c.width) / c.height, height, 1);
  sprite.renderOrder = 2;
  return sprite;
}

function clear(group: THREE.Object3D) {
  group.traverse((o: any) => {
    o.geometry?.dispose?.();
    if (o.isInstancedMesh) o.dispose();
    // textures the whole world shares are kept for the next rebuild
    for (const map of [o.material?.map, o.material?.emissiveMap]) if (map && !map.userData.shared) map.dispose();
    o.material?.dispose?.();
  });
  group.clear();
}

interface Walker { light: THREE.Object3D; at: THREE.Object3D; el: HTMLDivElement; to: THREE.Vector3 | null; wait: number; near: boolean; speed: number }

/** A free patch of ground in front of one of the places. */
const stroll = (spots: [number, number][]) => {
  const [x, z] = spots[Math.floor(Math.random() * spots.length)];
  return new THREE.Vector3(x * TILE + (Math.random() - 0.5) * 3, 0, z * TILE + 1.5 + Math.random() * 0.5);
};

interface Props {
  landmarks: Landmark[];
  pictures: Record<string, string>;
  navis: Resident[];
  selected: string | null;
  onSelect: (id: string) => void;
  glow: string[];
  numbers: boolean;
  focus: number;
  title: string;
  onFail: () => void;
}

/** The world as a real 3D scene: fly round it, look from any side. Pictures turn to face the camera. */
export default function OasisScene({ landmarks, pictures, navis, selected, onSelect, glow, numbers, focus, title, onFail }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const world = useRef<{ controls: OrbitControls; camera: THREE.PerspectiveCamera; things: THREE.Group; tick: (t: number) => void; shade: (reach: number) => void; ring: THREE.Mesh; walkers: Walker[]; spots: [number, number][]; pulses: THREE.Object3D[]; goal: THREE.Vector3 | null } | null>(null);
  const pick = useRef(onSelect);
  pick.current = onSelect;
  const looks = useLooks(navis);
  const [hosts, setHosts] = useState<{ el: HTMLDivElement; navi: Resident }[]>([]);

  useEffect(() => {
    const el = box.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { onFail(); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    // Nothing that casts a shadow moves, so shadows are drawn once per rebuild.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    el.appendChild(renderer.domElement);
    const overlay = new CSS2DRenderer();
    overlay.domElement.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden";
    el.appendChild(overlay.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#02040c");
    scene.fog = new THREE.Fog("#0d3346", 34, 130);
    scene.add(new THREE.HemisphereLight("#a9dcff", "#14203c", 2.1));
    const moon = new THREE.DirectionalLight("#d6e6ff", 1.9);
    moon.position.set(-7, 16, 9);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.03;
    const heavens = scenery.sky();
    scene.add(moon, heavens.group);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
    // A tall narrow screen needs to stand further back to see the same places.
    const back = (el.clientWidth || 1) < (el.clientHeight || 1) ? 1.3 : 1;
    camera.position.set(12.5 * back, 9.5 * back, 12.5 * back);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.minDistance = 5;
    controls.maxDistance = 60;
    controls.maxPolarAngle = Math.PI * 0.47; // never under the ground
    controls.screenSpacePanning = false;
    controls.target.set(0, 0.6, 0);
    const things = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.68, 1.84, 48), new THREE.MeshBasicMaterial({ color: "#a5f3fc", side: THREE.DoubleSide, transparent: true }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.22;
    ring.visible = false;
    scene.add(things, ring);
    const shade = (reach: number) => {
      const half = (reach + 0.5) * TILE * 1.42;
      Object.assign(moon.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 60 + half });
      moon.position.set(-0.4, 0.8, 0.5).multiplyScalar(half + 10);
      moon.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
    };
    const w = (world.current = { controls, camera, things, ring, shade, tick: (() => {}) as (t: number) => void, walkers: [] as Walker[], spots: [[0, 0]] as [number, number][], pulses: [] as THREE.Object3D[], goal: null as THREE.Vector3 | null });

    const size = () => {
      const width = el.clientWidth || 1, height = el.clientHeight || 1;
      renderer.setSize(width, height);
      overlay.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);

    // A tap selects; a drag only moves the camera.
    let down = { x: 0, y: 0 };
    const press = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; w.goal = null; };
    const release = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
      const r = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(things.children, false).find((h) => h.object.userData.id);
      if (hit) pick.current(hit.object.userData.id);
    };
    renderer.domElement.addEventListener("pointerdown", press);
    renderer.domElement.addEventListener("pointerup", release);

    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let frame = 0, before = performance.now();
    const move = (now: number) => {
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      w.walkers.forEach((n, i) => {
        if (still) return;
        if (!n.to) {
          if (now > n.wait) n.to = stroll(w.spots);
        } else {
          const step = n.to.clone().sub(n.at.position);
          if (step.length() < 0.1) { n.to = null; n.speed = 0; n.wait = now + 3500 + Math.random() * 4000; n.el.dispatchEvent(new Event("arrive")); }
          else {
            const side = step.dot(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0));
            n.el.dataset.left = side < 0 ? "1" : "0";
            // Sets off gently and slows as it gets there.
            n.speed = Math.min(1.1, n.speed + dt * 2, 0.35 + step.length());
            n.at.position.add(step.setLength(Math.min(step.length(), dt * n.speed)));
          }
        }
        n.light.position.copy(n.at.position);
        n.el.dataset.walking = n.to ? "1" : "0";
        // Two who meet stop and say hello.
        const other = w.walkers.find((m, j) => j !== i && m.at.position.distanceTo(n.at.position) < 2);
        if (other && !n.near) {
          n.near = true; n.to = null; n.speed = 0; n.wait = now + 4000; n.el.dataset.walking = "0";
          // They turn to face each other.
          const across = other.at.position.clone().sub(n.at.position).dot(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0));
          n.el.dataset.left = across < 0 ? "1" : "0";
          n.el.dispatchEvent(new CustomEvent("greet", { detail: w.walkers.indexOf(n) < w.walkers.indexOf(other) }));
        }
        else if (!other) n.near = false;
      });
      w.walkers.forEach((n) => {
        const body = n.el.firstElementChild as HTMLElement | null;
        if (body) body.style.transform = `scale(${THREE.MathUtils.clamp(25 / camera.position.distanceTo(n.at.position), 0.7, 2.2)})`;
      });
    };
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const t = still ? 0 : now / 1000;
      move(now);
      if (!still) {
        w.tick(t);
        heavens.tick(t);
        ring.scale.setScalar(1 + Math.sin(t * 2.5) * 0.025);
      }
      w.pulses.forEach((o) => o.scale.setScalar(still ? 1 : 1 + Math.sin(t * 3) * 0.3));
      if (w.goal) {
        const step = w.goal.clone().sub(controls.target).multiplyScalar(0.1);
        controls.target.add(step);
        camera.position.add(step);
        if (step.length() < 0.005) w.goal = null;
      }
      controls.update();
      renderer.render(scene, camera);
      overlay.render(scene, camera);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      controls.dispose();
      clear(things);
      clear(heavens.group);
      moon.shadow.dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      scenery.dropTextures();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      overlay.domElement.remove();
      world.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Rebuild what stands on the ground only when it really changes, so the camera stays put.
  const key = JSON.stringify([landmarks.map((l) => [l.id, pictures[l.picture]]), navis, glow, numbers]);
  useEffect(() => {
    const w = world.current;
    if (!w) return;
    let live = true;
    clear(w.things);
    w.walkers = [];
    w.pulses = [];
    const spots = landmarks.map((l, i) => ({ l, cell: place(i) }));
    const reach = Math.max(1, ...spots.map(({ cell }) => Math.max(Math.abs(cell[0]), Math.abs(cell[1])))) + 1;
    const lit = (x: number, y: number) => !spots.length ? Math.abs(x) <= 1 && Math.abs(y) <= 1
      : spots.some(({ cell }) => Math.abs(cell[0] - x) <= 1 && Math.abs(cell[1] - y) <= 1);
    const cells: scenery.Cell[] = [];
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
      cells.push({ x, y, lit: lit(x, y), built: spots.some(({ cell }) => cell[0] === x && cell[1] === y) });
    }
    const ground = scenery.land(cells, TILE);
    w.things.add(...ground.things);
    w.tick = ground.tick;
    w.shade(reach);
    spots.forEach(({ l, cell }) => {
      const x = cell[0] * TILE, z = cell[1] * TILE;
      // It stands on top of its dais, clear of the ground from every angle.
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ color: "#0e3a46", depthWrite: false, fog: false }));
      sprite.renderOrder = 1;
      sprite.scale.set(3.4, 3.4, 1);
      sprite.center.set(0.5, 0.08);
      sprite.position.set(x, 0.5, z);
      sprite.userData.id = l.id;
      w.things.add(sprite);
      const src = pictures[l.picture];
      if (src) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          if (!live) return;
          const map = new THREE.CanvasTexture(soften(img));
          map.colorSpace = THREE.SRGBColorSpace;
          sprite.material.map = map;
          sprite.material.color.set("#ffffff");
          sprite.material.needsUpdate = true;
        };
        img.src = src;
      }
      if (numbers) {
        const tag = label(String(l.n), "#22d3ee", 0.6);
        tag.position.set(x, 4.05, z);
        w.things.add(tag);
      }
      if (glow.includes(l.id)) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), new THREE.MeshBasicMaterial({ color: "#a5f3fc" }));
        dot.position.set(x + 1.2, 0.4, z + 1.2);
        w.pulses.push(dot);
        w.things.add(dot);
      }
    });
    // They keep to the middle of the world, where the camera opens.
    w.spots = spots.length ? spots.slice(0, 5).map(({ cell }) => cell) : [[0, 0]];
    const made = navis.map((navi, i) => {
      const div = document.createElement("div");
      const at = new CSS2DObject(div);
      at.center.set(0.5, 0.85);
      at.position.set(i * 2.5 - 1, 0, 2.5);
      const light = scenery.groundGlow("#67e8f9", 1.5, 0.5);
      light.position.copy(at.position);
      w.things.add(light);
      w.walkers.push({ light, at, el: div, to: null, wait: performance.now() + i * 900, near: false, speed: 0 });
      w.things.add(at);
      return { el: div, navi };
    });
    setHosts(made);
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const w = world.current;
    if (!w) return;
    const i = landmarks.findIndex((l) => l.id === selected);
    w.ring.visible = i >= 0;
    if (i >= 0) { const [x, z] = place(i); w.ring.position.set(x * TILE, 0.22, z * TILE); }
  }, [selected, key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const w = world.current;
    const i = landmarks.findIndex((l) => l.id === selected);
    if (!focus || !w || i < 0) return;
    const [x, z] = place(i);
    w.goal = new THREE.Vector3(x * TILE, 0, z * TILE);
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div ref={box} aria-label={title} className="relative h-full w-full overflow-hidden rounded [&>canvas]:block" />
      <style>{WALK_CSS}</style>
      {hosts.map((h) => createPortal(<NaviActor name={h.navi.name} look={looks[h.navi.id]} host={h.el} />, h.el, h.navi.id))}
    </>
  );
}
