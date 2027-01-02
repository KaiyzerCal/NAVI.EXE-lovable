import Phaser from "phaser";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FLOOR, Run, VIEW, Zone } from "@/lib/wilds";
import { drawPerson, FRAMES, Pose, SIZE } from "./sprites";
import { Critter } from "./Toon";

/** Draws an adventure run. The rules live in lib/wilds.ts; this only shows what they say. */

export const H = 240;
/** Drawn at twice the size so it stays sharp on a phone. */
const Z = 2;
const INK = 0x2b1a12;
const ART = { x: -34, y: -58, w: 68, h: 64 };
const color = (c: string) => Phaser.Display.Color.HexStringToColor(c).color;

export class WildScene extends Phaser.Scene {
  private zone: Zone;
  private latest: Run;
  private seen: Run | null = null;
  private hero!: Phaser.GameObjects.Sprite;
  private mobs = new Map<number, { body: Phaser.GameObjects.Image; bar: Phaser.GameObjects.Graphics; label?: Phaser.GameObjects.Text }>();
  private drops: Phaser.GameObjects.Image[] = [];
  private pops = new Set<string>();
  private loaded = false;
  private clock = 0;

  constructor(zone: Zone, first: Run) {
    super("wild");
    this.zone = zone;
    this.latest = first;
  }

  preload() {
    const svg = (key: string, node: React.ReactElement) => {
      const markup = renderToStaticMarkup(createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: ART.w * 4, height: ART.h * 4, viewBox: `${ART.x} ${ART.y} ${ART.w} ${ART.h}` }, node));
      this.load.image(key, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);
    };
    for (const m of this.latest.mobs) {
      for (const hurt of [false, true]) {
        const key = `${m.beast}-${m.boss ? "boss" : "mob"}-${hurt ? "hurt" : "ok"}`;
        if (!this.textures.exists(key)) svg(key, createElement(Critter, { beast: m.beast, hurt, boss: m.boss }));
      }
    }
  }

  create() {
    const z = this.zone;
    const dot = this.make.graphics({ x: 0, y: 0 }, false);
    dot.fillStyle(0xffffff).fillCircle(6, 6, 6);
    dot.generateTexture("dot", 12, 12);
    dot.clear().fillStyle(0x67e8f9).lineStyle(2, INK).fillPoints([{ x: 9, y: 1 }, { x: 17, y: 11 }, { x: 9, y: 21 }, { x: 1, y: 11 }] as Phaser.Math.Vector2[], true).strokePoints([{ x: 9, y: 1 }, { x: 17, y: 11 }, { x: 9, y: 21 }, { x: 1, y: 11 }] as Phaser.Math.Vector2[], true, true);
    dot.generateTexture("gem", 18, 22);
    dot.destroy();

    // Sky stays put; clouds and hills drift past slower than the ground.
    const sky = this.add.graphics().setScrollFactor(0).setDepth(-50);
    sky.fillGradientStyle(color(z.sky[0]), color(z.sky[0]), color(z.sky[1]), color(z.sky[1]), 1).fillRect(-VIEW, -H, VIEW * 3, H * 3);
    for (let i = 0; i < 12; i++) {
      const x = i * 130 + 30, y = 34 + (i % 3) * 16;
      const cloud = [this.add.ellipse(x, y, 60, 22, 0xffffff, 0.8), this.add.ellipse(x + 14, y - 7, 36, 22, 0xffffff, 0.8)];
      cloud.forEach((c) => c.setScrollFactor(0.15, 1).setDepth(-40));
    }
    [0.35, 0.6].forEach((depth, k) => {
      const g = this.add.graphics().setScrollFactor(depth, 1).setDepth(-30 + k);
      g.fillStyle(color(z.hills[k]));
      for (let i = 0; i < Math.ceil((z.width * depth + VIEW) / 150); i++) {
        const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(i * 150 - 90, FLOOR), new Phaser.Math.Vector2(i * 150, 60 + k * 60 + (i % 3) * 14), new Phaser.Math.Vector2(i * 150 + 90, FLOOR));
        g.fillPoints(curve.getPoints(16), true);
      }
    });

    const land = this.add.graphics().setDepth(-10);
    land.fillStyle(color(z.ground[1])).fillRect(0, FLOOR, z.width, H - FLOOR);
    land.fillStyle(color(z.ground[0])).fillRect(0, FLOOR, z.width, 9);
    land.lineStyle(1.5, INK).strokeRect(0, FLOOR, z.width, 9);
    for (let i = 0; i < Math.floor(z.width / 46); i++) {
      const x = i * 46 + 20;
      land.fillStyle(color(z.ground[0])).fillTriangle(x - 5, FLOOR, x - 2, FLOOR - 7, x + 1, FLOOR).fillTriangle(x - 1, FLOOR, x + 3, FLOOR - 10, x + 6, FLOOR);
      if (i % 3 === 0) land.fillStyle([0xff7ab6, 0xffffff, 0xffd23f][(i / 3) % 3]).fillCircle(x + 14, FLOOR - 3, 3);
      land.fillStyle(INK, 0.18).fillCircle(x + 6, FLOOR + 18 + (i % 4) * 4, 2.5);
    }
    for (const p of z.platforms) {
      land.fillStyle(color(z.ground[1])).fillRoundedRect(p.x, p.y, p.w, 15, { tl: 0, tr: 0, bl: 12, br: 12 }).lineStyle(1.8, INK).strokeRoundedRect(p.x, p.y, p.w, 15, { tl: 0, tr: 0, bl: 12, br: 12 });
      land.fillStyle(color(z.ground[0])).fillRoundedRect(p.x - 3, p.y - 2, p.w + 6, 7, 3).strokeRoundedRect(p.x - 3, p.y - 2, p.w + 6, 7, 3);
    }

    // Your character, with a drawing for every pose.
    const poses = Object.keys(FRAMES) as Pose[];
    if (!this.textures.exists("runner")) {
      const tex = this.textures.createCanvas("runner", SIZE.w * 6, SIZE.h * poses.length)!;
      const c = tex.getContext();
      poses.forEach((pose, row) => {
        for (let i = 0; i < FRAMES[pose]; i++) {
          c.save();
          c.translate(i * SIZE.w, row * SIZE.h);
          c.beginPath();
          c.rect(0, 0, SIZE.w, SIZE.h);
          c.clip();
          drawPerson(c, pose, i, "#5a3420", "#2e86de");
          c.restore();
          tex.add(`${pose}${i}`, 0, i * SIZE.w, row * SIZE.h, SIZE.w, SIZE.h);
        }
      });
      tex.refresh();
    }
    this.hero = this.add.sprite(0, FLOOR, "runner", "idle0").setOrigin(0.5, 104 / SIZE.h).setScale(0.55).setDepth(10);

    const cam = this.cameras.main;
    cam.setZoom(Z);
    this.loaded = true;
    this.draw(this.latest);
  }

  private burstAt(x: number, y: number, tint: number, count: number, speed = 110) {
    const p = this.add.particles(x, y, "dot", { speed: { min: speed / 3, max: speed }, lifespan: 420, scale: { start: 0.45, end: 0 }, tint, emitting: false }).setDepth(20);
    p.explode(count);
    this.time.delayedCall(600, () => p.destroy());
  }

  draw(run: Run) {
    this.latest = run;
    if (!this.loaded) return;
    const before = this.seen;
    this.seen = run;
    const cam = Math.max(0, Math.min(this.zone.width - VIEW, run.x - VIEW / 2));
    this.cameras.main.centerOn(cam + VIEW / 2, H / 2);

    const pose: Pose = run.over ? "hurt" : run.swing > 0.1 ? "swing" : run.safe > 0.8 && run.hp < run.maxHp ? "hurt" : run.vx !== 0 || !run.grounded ? "walk" : "idle";
    const frame = pose === "swing" ? Math.min(3, Math.floor(((0.35 - run.swing) / 0.25) * 4)) : !run.grounded && pose === "walk" ? 1 : Math.floor(this.clock / { idle: 500, walk: 80, swing: 60, hurt: 120 }[pose]) % FRAMES[pose];
    this.hero.setFrame(`${pose}${frame}`).setPosition(run.x, run.y).setFlipX(run.face < 0);
    this.hero.setAlpha(run.safe > 0 && Math.floor(run.safe * 10) % 2 ? 0.4 : 1);

    for (const m of run.mobs) {
      let view = this.mobs.get(m.id);
      const key = `${m.beast}-${m.boss ? "boss" : "mob"}-${m.hurt > 0 ? "hurt" : "ok"}`;
      if (!view) {
        view = {
          body: this.add.image(m.x, m.y, key).setOrigin(-ART.x / ART.w, -ART.y / ART.h).setDepth(5),
          bar: this.add.graphics().setDepth(15),
          label: m.boss ? this.add.text(m.x, m.y - 92, m.name, { fontSize: "11px", fontStyle: "bold", color: "#ffffff", stroke: "#2b1a12", strokeThickness: 3, resolution: Z * 2 }).setOrigin(0.5).setDepth(15) : undefined,
        };
        this.mobs.set(m.id, view);
      }
      const dead = m.dead > 0;
      view.body.setVisible(!dead);
      view.label?.setVisible(!dead).setPosition(m.x, m.y - 92);
      view.bar.clear();
      if (dead) continue;
      // Hopping: stretched in the air, squashed on landing.
      const hop = Math.abs(Math.sin(this.clock / 170 + m.id * 1.7));
      const grow = (m.boss ? 2.3 : 1) / 4;
      view.body.setTexture(key).setPosition(m.x, m.y - hop * (m.boss ? 5 : 7)).setScale(grow * (1.12 - hop * 0.16), grow * (0.86 + hop * 0.2)).setFlipX(m.dir > 0);
      if (m.hp < m.max || m.boss) {
        const y = m.y - (m.boss ? 84 : 40);
        view.bar.fillStyle(INK).fillRoundedRect(m.x - 20, y, 40, 5, 2).fillStyle(0xf43f5e).fillRect(m.x - 19, y + 1, 38 * (m.hp / m.max), 3);
      }
    }

    this.drops.forEach((d) => d.destroy());
    this.drops = run.drops.map((d) => this.add.image(d.x, d.y - 12 + Math.sin(this.clock / 200 + d.x) * 2, "gem").setScale(0.8).setDepth(8));

    for (const p of run.pops) {
      // Each damage number is shown once and floats away on its own.
      const id = `${p.text}-${Math.round(p.x)}-${Math.round((p.y + (0.9 - p.t) * 30) / 4)}`;
      if (this.pops.has(id)) continue;
      this.pops.add(id);
      const text = this.add.text(p.x, p.y, p.text, { fontSize: "14px", fontStyle: "bold", color: p.bad ? "#ff5d73" : "#ffe45e", stroke: "#2b1a12", strokeThickness: 3, resolution: Z * 2 }).setOrigin(0.5).setDepth(30);
      this.tweens.add({ targets: text, y: p.y - 26, alpha: { from: 1, to: 0 }, scale: { from: 1.6, to: 1 }, duration: 750, ease: "Quad.out", onComplete: () => { text.destroy(); this.pops.delete(id); } });
    }

    if (!before) return;
    for (const m of run.mobs) {
      const was = before.mobs[m.id];
      if (m.hp < was.hp) this.burstAt(m.x, m.y - 18, 0xffffff, 8);
      if (m.dead > 0 && was.dead === 0) {
        this.burstAt(m.x, m.y - 18, 0x67e8f9, m.boss ? 60 : 22, m.boss ? 240 : 140);
        this.cameras.main.shake(m.boss ? 450 : 110, m.boss ? 0.02 : 0.006);
      }
    }
    if (run.hp < before.hp) { this.cameras.main.shake(180, 0.014); this.cameras.main.flash(120, 255, 60, 80); }
    if (run.crystals > before.crystals) this.burstAt(run.x, run.y - 30, 0xffe45e, 10);
    if (run.grounded && !before.grounded) this.burstAt(run.x, run.y - 2, 0xd6c3a1, 7, 60);
    if (run.zap > before.zap && run.mp < before.mp) {
      const healed = run.hp > before.hp;
      const beam = healed
        ? this.add.circle(run.x, run.y - 24, 26, 0x4ade80, 0.5).setDepth(20)
        : this.add.rectangle(run.x + run.face * 110, run.y - 22, 210, 14, 0xc084fc, 0.9).setStrokeStyle(2, 0xffffff).setDepth(20);
      this.tweens.add({ targets: beam, alpha: 0, scaleY: healed ? 1.8 : 0.2, duration: 320, onComplete: () => beam.destroy() });
    }
    if (run.burst > 0 && before.burst === 0) {
      const ring = this.add.circle(run.x, run.y - 20, 18).setStrokeStyle(5, 0x67e8f9).setDepth(20);
      this.tweens.add({ targets: ring, scale: 6.4, alpha: 0, duration: 400, onComplete: () => ring.destroy() });
      this.cameras.main.shake(160, 0.008);
    }
  }

  update(time: number) {
    this.clock = time;
  }
}

export function startWildGame(parent: HTMLElement, scene: WildScene) {
  return new Phaser.Game({ type: Phaser.AUTO, parent, transparent: true, scale: { mode: Phaser.Scale.FIT, width: VIEW * Z, height: H * Z }, audio: { noAudio: true }, banner: false, scene });
}
