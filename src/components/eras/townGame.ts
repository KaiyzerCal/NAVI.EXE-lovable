import Phaser from "phaser";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ageOf, Building, GRID, hallLevel, onLand, residents, size, Town } from "@/lib/town";
import { findPath, Spot } from "@/lib/walk";
import { BuildingArt, iso, TH, TW } from "./TownArt";
import { drawCritter, drawPerson, FRAMES, Pose, SIZE } from "./sprites";
import { drawPlant, Plant, PLANT } from "./scenery";

/** The island, run by a 2D game engine: camera, walking, building and raids. */

export interface TownState { town: Town; partners: string[]; placing: boolean; selected: number | null; raiding: boolean }
export interface TownHooks {
  tile: (x: number, y: number) => void;
  building: (b: Building) => void;
  talk: (who: string | null) => void;
  /** Where the Navi is on screen, so the app can draw whatever skin it wears there. */
  navi: (x: number, y: number, scale: number, facing: number) => void;
  ready: () => void;
}

const GRASS = [[0x5b8c4a, 0x639650], [0x5fa052, 0x68ab59], [0x5aa86a, 0x62b473], [0x3f8f84, 0x47998d], [0x54508f, 0x5c589c]];
const SHIRTS = ["#f43f5e", "#38bdf8", "#fbbf24", "#a78bfa", "#34d399", "#fb923c"];
const HAIR = ["#5a3420", "#1f2937", "#d97706", "#b91c1c", "#f1c453", "#6d28d9"];
const ART = { x: -64, y: -130, w: 128, h: 170 };
/** Buildings are drawn a little larger than their tile, so the town feels full. */
const BIG = 1.18 / 3;
/** Rings of wild shore around the land you can build on. */
const WILD = 3;
const HERO = { hair: "#5a3420", shirt: "#2e86de" };

const artKey = (b: Building, age: number) => `b-${b.kind}-${b.level}-${age}-${b.ready ? 1 : 0}-${b.broken ? 1 : 0}`;

interface Actor {
  sprite: Phaser.GameObjects.Sprite;
  at: Spot;
  path: Spot[];
  who: string | null;
  tween?: Phaser.Tweens.Tween;
}

export class TownScene extends Phaser.Scene {
  private state: TownState;
  private hooks: TownHooks;
  private ground!: Phaser.GameObjects.Graphics;
  private marks!: Phaser.GameObjects.Graphics;
  private plants: Phaser.GameObjects.Image[] = [];
  private glow!: Phaser.GameObjects.Ellipse;
  private buildings = new Map<number, Phaser.GameObjects.Image>();
  private seen = new Map<number, string>();
  private hero!: Actor;
  private others: Actor[] = [];
  private rogues: Phaser.GameObjects.Sprite[] = [];
  private navi = { x: 0, y: 0 };
  private following = true;
  private pinch = 0;
  private dragged = false;
  private loaded = false;
  private land = "";

  constructor(state: TownState, hooks: TownHooks) {
    super("town");
    this.state = state;
    this.hooks = hooks;
  }

  private hall() { return hallLevel(this.state.town); }

  private free = (x: number, y: number) => {
    if (!onLand(this.hall(), x, y)) return false;
    return !this.state.town.built.some((b) => b.kind !== "road" && x >= b.x && y >= b.y && x < b.x + size(b.kind) && y < b.y + size(b.kind));
  };

  /** Draws every pose of a sprite onto one texture and names its animations. */
  private sheet(key: string, draw: (c: CanvasRenderingContext2D, pose: Pose, i: number) => void) {
    if (this.textures.exists(key)) return key;
    const poses = Object.keys(FRAMES) as Pose[];
    const most = Math.max(...Object.values(FRAMES));
    const tex = this.textures.createCanvas(key, SIZE.w * most, SIZE.h * poses.length)!;
    const c = tex.getContext();
    poses.forEach((pose, row) => {
      for (let i = 0; i < FRAMES[pose]; i++) {
        c.save();
        c.translate(i * SIZE.w, row * SIZE.h);
        c.beginPath();
        c.rect(0, 0, SIZE.w, SIZE.h);
        c.clip();
        draw(c, pose, i);
        c.restore();
        tex.add(`${pose}${i}`, 0, i * SIZE.w, row * SIZE.h, SIZE.w, SIZE.h);
      }
      this.anims.create({
        key: `${key}-${pose}`,
        frames: Array.from({ length: FRAMES[pose] }, (_, i) => ({ key, frame: `${pose}${i}` })),
        frameRate: { idle: 2, walk: 12, swing: 12, hurt: 6 }[pose],
        repeat: pose === "swing" || pose === "hurt" ? 0 : -1,
      });
    });
    tex.refresh();
    return key;
  }

  private actor(key: string, at: Spot, who: string | null, scale: number): Actor {
    const p = iso(...at);
    const sprite = this.add.sprite(p.sx, p.sy, key, "idle0").setOrigin(0.5, 104 / SIZE.h).setScale(scale).setDepth(p.sy);
    sprite.play(`${key}-idle`);
    return { sprite, at, path: [], who };
  }

  /** One tile at a time along the path, turning to face the way it goes. */
  private step(a: Actor, speed: number) {
    if (a.tween?.isPlaying()) return;
    const next = a.path.shift();
    const key = a.sprite.texture.key;
    if (!next) {
      if (a.sprite.anims.currentAnim?.key === `${key}-walk`) a.sprite.play(`${key}-idle`);
      return;
    }
    const p = iso(...next);
    a.sprite.setFlipX(p.sx < a.sprite.x);
    a.sprite.play(`${key}-walk`, true);
    a.at = next;
    a.tween = this.tweens.add({ targets: a.sprite, x: p.sx, y: p.sy, duration: speed, onComplete: () => { a.tween = undefined; this.step(a, speed); } });
  }

  private walk(a: Actor, to: Spot, speed: number) {
    a.path = findPath(a.at, to, this.free);
    this.step(a, speed);
  }

  private swing(a: Actor) {
    const key = a.sprite.texture.key;
    a.sprite.play(`${key}-swing`);
    a.sprite.once("animationcomplete", () => a.sprite.play(`${key}-idle`));
  }

  create() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff).fillCircle(6, 6, 6);
    g.generateTexture("dot", 12, 12);
    g.destroy();
    this.sheet("hero", (c, pose, i) => drawPerson(c, pose, i, HERO.hair, HERO.shirt));

    // The sea keeps moving under everything.
    for (let i = 0; i < 90; i++) {
      const wave = this.add.text(((i * 271) % 1800) - 900, ((i * 137) % 1100) - 220, "~", { fontSize: "26px", color: "#e0f7ff" }).setAlpha(0.45).setDepth(-3000);
      this.tweens.add({ targets: wave, x: wave.x + 18, alpha: 0.15, duration: 1800 + (i % 5) * 300, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
    this.ground = this.add.graphics().setDepth(-2000);
    this.marks = this.add.graphics().setDepth(-1000);

    for (const kind of ["oak", "pine", "bloom", "bush", "rock", "crystal"] as Plant[]) {
      if (this.textures.exists(kind)) continue;
      const tex = this.textures.createCanvas(kind, PLANT.w, PLANT.h)!;
      drawPlant(tex.getContext(), kind);
      tex.refresh();
    }
    this.glow = this.add.ellipse(0, 0, 30, 14, 0x67e8f9, 0.35).setStrokeStyle(2, 0x67e8f9, 0.9);
    this.tweens.add({ targets: this.glow, scale: 1.25, alpha: 0.5, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    const start = this.nearest([GRID / 2 + 1, GRID / 2 + 1]);
    this.hero = this.actor("hero", start, "you", 0.62);
    const heroAt = iso(...start);
    this.navi = { x: heroAt.sx - 30, y: heroAt.sy };

    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(this.scale.width / 250, 1.35, 2.2));
    cam.centerOn(heroAt.sx, heroAt.sy - 30);

    this.input.addPointer(1);
    this.input.on("pointerdown", () => { this.dragged = false; });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      const a = this.input.pointer1, b = this.input.pointer2;
      if (a.isDown && b.isDown) {
        const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
        if (this.pinch) this.zoomBy(d / this.pinch);
        this.pinch = d;
        this.dragged = true;
        return;
      }
      this.pinch = 0;
      if (!p.isDown || (!this.dragged && p.getDistance() < 10)) return;
      this.dragged = true;
      this.following = false;
      cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
      cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => { this.pinch = 0; if (!this.dragged) this.tap(p); });
    this.input.on("wheel", (_p: unknown, _o: unknown, _dx: number, dy: number) => this.zoomBy(dy > 0 ? 0.9 : 1.1));

    this.time.addEvent({ delay: 1500, loop: true, callback: () => this.wander() });
    this.loaded = true;
    this.apply(this.state, true);
    this.hooks.ready();
  }

  zoomBy(f: number) {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(cam.zoom * f, 0.6, 3));
  }

  private nearest(spot: Spot): Spot {
    for (let r = 0; r < GRID; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dy = -r; dy <= r; dy++)
          if (this.free(spot[0] + dx, spot[1] + dy)) return [spot[0] + dx, spot[1] + dy];
    return spot;
  }

  private tileAt(wx: number, wy: number): Spot {
    const a = wx / TW, b = wy / TH;
    return [Math.round((a + b) / 2), Math.round((b - a) / 2)];
  }

  private tap(p: Phaser.Input.Pointer) {
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    this.following = true;
    const [x, y] = this.tileAt(w.x, w.y);
    if (this.state.placing) { this.hooks.tile(x, y); return; }

    const who = this.others.find((o) => Math.abs(o.sprite.x - w.x) < 14 && w.y > o.sprite.y - 40 && w.y < o.sprite.y + 6);
    if (who) { this.hooks.talk(who.who); return; }
    // The nearest building in front whose picture is under the finger.
    const hit = [...this.state.town.built]
      .filter((b) => b.kind !== "road")
      .sort((a, b) => b.x + b.y - (a.x + a.y))
      .find((b) => {
        const img = this.buildings.get(b.id)!;
        const wide = size(b.kind) * TW * 0.8;
        return Math.abs(w.x - img.x) < wide && w.y < img.y + TH && w.y > img.y - (size(b.kind) > 1 ? 100 : 55);
      });
    if (hit) {
      this.hooks.building(hit);
      this.walk(this.hero, this.nearest([hit.x + size(hit.kind), hit.y + size(hit.kind) - 1]), 170);
      return;
    }
    if (this.free(x, y)) {
      this.walk(this.hero, [x, y], 170);
      const at = iso(x, y);
      const ring = this.add.ellipse(at.sx, at.sy, TW, TH).setStrokeStyle(2, 0xfde047).setDepth(-900);
      this.tweens.add({ targets: ring, scale: 1.8, alpha: 0, duration: 500, onComplete: () => ring.destroy() });
    }
  }

  private drawGround() {
    const hall = this.hall();
    const age = ageOf(hall);
    const taken = this.state.town.built.map((q) => `${q.kind}${q.x},${q.y}`).join();
    const land = `${hall}-${taken}`;
    if (land === this.land) return;
    this.land = land;
    const g = this.ground.clear();
    this.plants.forEach((p) => p.destroy());
    this.plants = [];

    const tiles: Spot[] = [];
    for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) if (onLand(hall, x, y)) tiles.push([x, y]);
    const lo = tiles[0][0];
    const n = Math.round(Math.sqrt(tiles.length));
    const from = lo - WILD, to = lo + n + WILD;
    // The same tile always grows the same thing.
    const roll = (x: number, y: number) => Math.abs(Math.floor(Math.sin(x * 91.7 + y * 47.3) * 43758.5)) % 100;
    const corner = (x: number, y: number) => { const p = iso(x, y); return new Phaser.Math.Vector2(p.sx, p.sy - TH); };
    const [north, west, south, east] = [corner(from, from), corner(from, to), corner(to, to), corner(to, from)];
    const down = (p: Phaser.Math.Vector2, by: number) => new Phaser.Math.Vector2(p.x, p.y + by);

    // Foam on the water, then a cliff in two layers of earth.
    g.lineStyle(14, 0xe0f7ff, 0.28).strokePoints([down(north, -14), down(west, 58), down(south, 74), down(east, 58)], true, true);
    for (const [a, b, top, deep] of [[west, south, 0xb5733f, 0x7a4a2c], [south, east, 0x96592f, 0x633b22]] as const) {
      for (const [color, from2, to2] of [[top, 0, 24], [deep, 24, 54]] as const) {
        const face = [down(a, from2), down(b, from2), down(b, to2), down(a, to2)];
        g.fillStyle(color).fillPoints(face, true).lineStyle(2.5, 0x3a2416).strokePoints(face, true, true);
      }
    }

    const shade = (hex: number, by: number) => Phaser.Display.Color.ValueToColor(hex).lighten(by).color;
    const path = new Set(this.state.town.built.filter((q) => q.kind === "road").map((q) => `${q.x},${q.y}`));
    for (let x = from; x < to; x++) for (let y = from; y < to; y++) {
      const p = iso(x, y);
      const mine = onLand(hall, x, y);
      const rim = x === from || y === from || x === to - 1 || y === to - 1;
      const r = roll(x, y);
      const base = rim ? 0xe8d29a : mine ? GRASS[age][(x + y) % 2] : shade(GRASS[age][0], -9);
      g.fillStyle(shade(base, (r % 7) - 3)).fillPoints([{ x: p.sx - TW, y: p.sy }, { x: p.sx, y: p.sy + TH }, { x: p.sx + TW, y: p.sy }, { x: p.sx, y: p.sy - TH }] as Phaser.Math.Vector2[], true);
      if (path.has(`${x},${y}`)) continue;
      // Blades, flowers and pebbles.
      for (let i = 0; i < 3; i++) {
        const dx = p.sx + ((r * (i + 3) * 7) % 36) - 18, dy = p.sy + ((r * (i + 5) * 3) % 14) - 7;
        g.fillStyle(rim ? 0xc9b077 : shade(base, i === 1 ? 12 : -10)).fillTriangle(dx - 3, dy + 2, dx, dy - 5, dx + 3, dy + 2);
      }
      if (mine && r % 9 === 0 && this.free(x, y)) g.fillStyle(r % 2 ? 0xff8ac0 : 0xffffff).fillCircle(p.sx + 6, p.sy, 2.4).fillCircle(p.sx - 7, p.sy + 4, 1.8).fillStyle(0xffd23f).fillCircle(p.sx + 6, p.sy, 1);

      // Forest on the wild shore; only a few small things where you build.
      let plant: Plant | null = null;
      if (!mine && !rim) plant = r < 26 ? "oak" : r < 46 ? "pine" : r < 54 ? "bloom" : r < 66 ? "bush" : r < 72 ? "rock" : r < 74 ? "crystal" : null;
      else if (rim) plant = r < 7 ? "rock" : null;
      else if (this.free(x, y)) plant = r > 95 ? "bush" : r > 92 ? "rock" : null;
      if (!plant) continue;
      // The near edges stay low so they never hide your town.
      const near = x + y > lo * 2 + n * 1.5;
      if (near && !mine && (plant === "oak" || plant === "pine" || plant === "bloom")) plant = "bush";
      const img = this.add.image(p.sx, p.sy + 4, plant).setOrigin(0.5, 118 / PLANT.h).setScale((mine ? 0.34 : 0.6) * (0.85 + (r % 30) / 100)).setDepth(p.sy);
      this.plants.push(img);
      if (plant === "oak" || plant === "pine" || plant === "bloom") this.tweens.add({ targets: img, angle: { from: -1.4, to: 1.4 }, duration: 1900 + r * 12, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
  }

  private drawMarks() {
    const g = this.marks.clear();
    const hall = this.hall();
    const diamond = (x: number, y: number) => { const p = iso(x, y); return [{ x: p.sx - TW + 4, y: p.sy }, { x: p.sx, y: p.sy + TH - 2 }, { x: p.sx + TW - 4, y: p.sy }, { x: p.sx, y: p.sy - TH + 2 }] as Phaser.Math.Vector2[]; };
    if (this.state.placing) {
      g.lineStyle(1.5, 0xfef08a, 0.85);
      for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) if (onLand(hall, x, y) && this.free(x, y)) g.strokePoints(diamond(x, y), true, true);
    }
    const chosen = this.state.town.built.find((b) => b.id === this.state.selected);
    if (chosen) {
      g.lineStyle(3, 0xfde047);
      for (let i = 0; i < size(chosen.kind); i++) for (let j = 0; j < size(chosen.kind); j++) g.strokePoints(diamond(chosen.x + i, chosen.y + j), true, true);
    }
  }

  /** Buildings are the app's own drawings, turned into textures the first time each is needed. */
  private art(b: Building, age: number, done: (key: string) => void) {
    const key = artKey(b, age);
    if (this.textures.exists(key)) return done(key);
    const svg = renderToStaticMarkup(
      createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: ART.w * 3, height: ART.h * 3, viewBox: `${ART.x} ${ART.y} ${ART.w} ${ART.h}` }, createElement(BuildingArt, { b, age })),
    );
    const img = new Image();
    img.onload = () => {
      if (!this.sys.isActive()) return;
      if (!this.textures.exists(key)) this.textures.addImage(key, img);
      done(key);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  private burst(x: number, y: number, tint: number, count = 18) {
    const p = this.add.particles(x, y, "dot", { speed: { min: 30, max: 120 }, angle: { min: 180, max: 360 }, gravityY: 240, lifespan: 700, scale: { start: 0.7, end: 0 }, tint, emitting: false }).setDepth(5000);
    p.explode(count);
    this.time.delayedCall(900, () => p.destroy());
  }

  private placeBuildings(first: boolean) {
    const age = ageOf(this.hall());
    const ids = new Set(this.state.town.built.map((b) => b.id));
    for (const [id, img] of this.buildings) {
      if (ids.has(id)) continue;
      this.burst(img.x, img.y, 0xb9c2cc);
      img.destroy();
      this.buildings.delete(id);
      this.seen.delete(id);
    }
    for (const b of this.state.town.built) {
      // The hall covers four tiles; its picture stands on their middle.
      const p = iso(b.x + (size(b.kind) - 1) / 2, b.y + (size(b.kind) - 1) / 2);
      let img = this.buildings.get(b.id);
      if (!img) {
        img = this.add.image(p.sx, p.sy, "dot").setOrigin(-ART.x / ART.w, -ART.y / ART.h).setAlpha(0);
        this.buildings.set(b.id, img);
      }
      img.setPosition(p.sx, p.sy).setDepth(b.kind === "road" ? -1500 : p.sy + (size(b.kind) - 1) * TH);
      const key = artKey(b, age);
      const before = this.seen.get(b.id);
      if (before === key) continue;
      this.seen.set(b.id, key);
      const target = img;
      this.art(b, age, (ready) => {
        if (!target.active || this.seen.get(b.id) !== ready) return;
        target.setTexture(ready).setAlpha(1).setScale(BIG);
        if (first) return;
        // New or levelled up: your character hammers, dust flies, it drops into place.
        this.tweens.add({ targets: target, scaleY: { from: 0.05, to: BIG }, duration: 550, ease: "Back.out" });
        if (b.kind === "road") return;
        this.burst(p.sx, p.sy, 0xfde68a, 26);
        this.cameras.main.shake(160, 0.004);
        this.walk(this.hero, this.nearest([b.x + size(b.kind), b.y + size(b.kind) - 1]), 90);
        this.time.delayedCall(700, () => this.swing(this.hero));
      });
    }
  }

  private people() {
    const want = [...this.state.partners.slice(0, 4), ...Array<string | null>(Math.min(8, 2 + residents(this.state.town))).fill(null)];
    const now = this.others.map((o) => o.who);
    if (want.join() === now.join()) return;
    this.others.forEach((o) => { o.tween?.stop(); o.sprite.destroy(); });
    const spots: Spot[] = [];
    for (let x = 0; x < GRID; x++) for (let y = 0; y < GRID; y++) if (this.free(x, y)) spots.push([x, y]);
    this.others = want.map((who, i) => {
      const at = spots[(i * 47 + 11) % Math.max(1, spots.length)] ?? [GRID / 2, GRID / 2];
      const key = who
        ? this.sheet(`pal-${i % SHIRTS.length}`, (c, pose, f) => drawCritter(c, pose, f, SHIRTS[i % SHIRTS.length], false))
        : this.sheet(`folk-${i % SHIRTS.length}`, (c, pose, f) => drawPerson(c, pose, f, HAIR[i % HAIR.length], SHIRTS[i % SHIRTS.length]));
      return this.actor(key, at, who, who ? 0.4 : 0.46);
    });
  }

  private wander() {
    for (const o of this.others) {
      if (o.tween || Math.random() < 0.55) continue;
      this.walk(o, [o.at[0] + Phaser.Math.Between(-2, 2), o.at[1] + Phaser.Math.Between(-2, 2)], 420);
    }
  }

  private raid(on: boolean) {
    if (!on) {
      this.rogues.forEach((r) => { this.burst(r.x, r.y - 16, 0xd946ef, 14); r.destroy(); });
      this.rogues = [];
      return;
    }
    if (this.rogues.length) return;
    this.following = true;
    const key = this.sheet("rogue", (c, pose, i) => drawCritter(c, pose, i, "#a855f7", true));
    // The fight is at the hall, so you are called back to it.
    const hall = this.state.town.built.find((b) => b.kind === "hall")!;
    const post = this.nearest([hall.x + 2, hall.y + 2]);
    const home = iso(...post);
    this.hero.tween?.stop();
    this.hero.tween = undefined;
    this.hero.path = [];
    this.hero.at = post;
    this.hero.sprite.setPosition(home.sx, home.sy).play("hero-idle");
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1;
      const r = this.add.sprite(home.sx + side * (190 + i * 16), home.sy - 90 + i * 28, key, "idle0").setOrigin(0.5, 104 / SIZE.h).setScale(0.52).setFlipX(side > 0);
      r.play(`${key}-walk`);
      this.tweens.add({ targets: r, x: home.sx + side * (34 + i * 7), y: home.sy - 18 + (i % 3) * 16, duration: 1500 + i * 90, onUpdate: () => r.setDepth(r.y), onComplete: () => { if (r.active) r.play(`${key}-hurt`); } });
      this.rogues.push(r);
    }
    for (let i = 0; i < 4; i++) {
      this.time.delayedCall(700 + i * 420, () => {
        if (!this.rogues.length) return;
        this.hero.sprite.setFlipX(i % 2 === 0);
        this.swing(this.hero);
        const r = this.rogues[(i * 3) % this.rogues.length];
        r.setTintFill(0xffffff);
        this.time.delayedCall(90, () => r.active && r.clearTint());
        this.burst(r.x, r.y - 20, 0xffffff, 8);
        this.cameras.main.shake(120, 0.006);
      });
    }
  }

  apply(state: TownState, first = false) {
    const raiding = this.state.raiding;
    this.state = state;
    if (!this.loaded) return;
    this.drawGround();
    this.drawMarks();
    this.placeBuildings(first);
    this.people();
    if (state.raiding !== raiding) this.raid(state.raiding);
  }

  update(_t: number, dt: number) {
    const hero = this.hero.sprite;
    hero.setDepth(hero.y);
    for (const o of this.others) o.sprite.setDepth(o.sprite.y);
    // The Navi floats a step behind you.
    const behind = hero.x + (hero.flipX ? 26 : -26);
    const k = Math.min(1, dt / 220);
    this.navi.x += (behind - this.navi.x) * k;
    this.navi.y += (hero.y - this.navi.y) * k;
    this.glow.setPosition(this.navi.x, this.navi.y).setDepth(this.navi.y - 1);
    const cam = this.cameras.main;
    if (this.following) {
      cam.scrollX += (hero.x - cam.width / 2 - cam.scrollX) * Math.min(1, dt / 350);
      cam.scrollY += (hero.y - 30 - cam.height / 2 - cam.scrollY) * Math.min(1, dt / 350);
    }
    const view = cam.worldView;
    this.hooks.navi((this.navi.x - view.x) * cam.zoom, (this.navi.y - view.y) * cam.zoom, cam.zoom, hero.flipX ? -1 : 1);
  }
}

export function startTownGame(parent: HTMLElement, scene: TownScene) {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    transparent: true,
    scale: { mode: Phaser.Scale.RESIZE, width: parent.clientWidth || 320, height: parent.clientHeight || 420 },
    audio: { noAudio: true },
    banner: false,
    scene,
  });
}
