import Phaser from "phaser";
import { Battle, canUse, current, endTurn, key, moveTo, MP, AP, paths, reachable, think, Tile, Unit, use } from "@/lib/tactics";
import { drawAll, TH, TW } from "./textures";

export const SIZE = 11;
const FORGE: Tile = { x: 2, y: 2 };
export const FORGE_COST = [0, 60, 120];

/** What the screen around the game needs to know. */
export interface Hud {
  crystals: number;
  forge: number;
  /** Set while the Navi stands at the forge. */
  atForge: boolean;
  battle: Battle | null;
  ability: string | null;
  note: string;
  busy: boolean;
}
export type Sound = "gain" | "hit" | "build" | "win" | "lose";

const TREES: Tile[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 10, y: 1 }, { x: 0, y: 6 }, { x: 1, y: 9 }, { x: 10, y: 8 }, { x: 6, y: 10 }];
const ROCKS: Tile[] = [{ x: 7, y: 3 }, { x: 3, y: 7 }, { x: 8, y: 7 }];
const FLOWERS: Tile[] = [{ x: 5, y: 2 }, { x: 2, y: 5 }, { x: 9, y: 5 }, { x: 4, y: 9 }, { x: 8, y: 1 }, { x: 7, y: 9 }];
const CRYSTALS: Tile[] = [{ x: 8, y: 2 }, { x: 2, y: 8 }, { x: 9, y: 9 }];
const PATH = new Set(["3,3", "4,4", "5,5", "6,5", "7,5", "5,6", "5,7", "5,8", "3,2", "4,3"]);
const SOLID = new Set(
  [...TREES, ...ROCKS, ...CRYSTALS, FORGE, { x: FORGE.x + 1, y: FORGE.y }, { x: FORGE.x, y: FORGE.y + 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 1 }].map(key),
);

export const iso = (t: Tile) => ({ x: (t.x - t.y) * (TW / 2), y: (t.x + t.y) * (TH / 2) });
const depth = (y: number) => 10 + y;

interface Actor {
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Container;
  pose: (t: number, walking: boolean) => void;
  tile: Tile;
  walking: boolean;
  phase: number;
  bar?: Phaser.GameObjects.Graphics;
}

export default class IslandScene extends Phaser.Scene {
  private hud: Hud = { crystals: 40, forge: 1, atForge: false, battle: null, ability: null, note: "Tap anywhere to walk.", busy: false };
  private navi!: Actor;
  private forge!: Phaser.GameObjects.Image;
  private wild: Actor | null = null;
  private actors = new Map<string, Actor>();
  private marks!: Phaser.GameObjects.Graphics;
  private crystalSprites = new Map<string, Phaser.GameObjects.Image>();
  private walkTween: Phaser.Tweens.TweenChain | null = null;
  private home: Tile = { x: 5, y: 5 };
  /** Trees and crystals, which turn see-through in battle so nobody hides behind them. */
  private tall: Phaser.GameObjects.Image[] = [];

  constructor(private onHud: (h: Hud) => void, private play: (s: Sound) => void) {
    super("island");
  }

  create() {
    drawAll(this);
    this.buildSky();
    this.buildIsland();
    this.marks = this.add.graphics().setDepth(5);
    this.navi = this.makeHero(this.home);
    this.spawnWild();
    const cam = this.cameras.main;
    const mid = iso({ x: (SIZE - 1) / 2, y: (SIZE - 1) / 2 });
    cam.centerOn(mid.x, mid.y);
    cam.startFollow(this.navi.root, true, 0.08, 0.08, 0, 40);
    this.fit();
    this.scale.on("resize", this.fit, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.fit, this));
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      const w = cam.getWorldPoint(p.x, p.y);
      const a = w.x / (TW / 2), b = w.y / (TH / 2);
      this.tap({ x: Math.round((a + b) / 2), y: Math.round((b - a) / 2) }, w);
    });
    this.tell();
  }

  private fit() {
    this.cameras.main.setZoom(Phaser.Math.Clamp(this.scale.width / 620, 0.62, 1.15));
  }

  private tell(patch: Partial<Hud> = {}) {
    this.hud = { ...this.hud, ...patch };
    this.onHud(this.hud);
  }

  // ---- The island ----
  private buildSky() {
    for (let i = 0; i < 6; i++) {
      const c = this.add.image(-700 + i * 260, -140 + ((i * 173) % 620), "cloud").setScrollFactor(0.35).setDepth(0).setAlpha(0.8);
      this.tweens.add({ targets: c, x: c.x + 160, duration: 14000 + i * 1700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
  }

  private buildIsland() {
    for (let s = 0; s <= (SIZE - 1) * 2; s++) {
      for (let x = 0; x < SIZE; x++) {
        const y = s - x;
        if (y < 0 || y >= SIZE) continue;
        const p = iso({ x, y });
        if (y === SIZE - 1) this.add.image(p.x - TW / 4, p.y + TH / 4 + 35, "cliffL").setDepth(1);
        if (x === SIZE - 1) this.add.image(p.x + TW / 4, p.y + TH / 4 + 35, "cliffR").setDepth(1);
        this.add.image(p.x, p.y, PATH.has(key({ x, y })) ? "path" : `grass${(x * 7 + y * 3) % 3}`).setDepth(2);
      }
    }
    const put = (t: Tile, tex: string, origin = 0.93) => {
      const p = iso(t);
      return this.add.image(p.x, p.y + 6, tex).setOrigin(0.5, origin).setDepth(depth(p.y));
    };
    TREES.forEach((t, i) => {
      const tree = put(t, "tree", 0.95);
      this.tall.push(tree);
      this.tweens.add({ targets: tree, angle: 1.6, duration: 1900 + i * 160, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    });
    ROCKS.forEach((t) => put(t, "rock", 0.8));
    FLOWERS.forEach((t) => put(t, "flower", 0.7).setDepth(3));
    CRYSTALS.forEach((t) => {
      const c = put(t, "crystal");
      this.crystalSprites.set(key(t), c);
      this.tall.push(c);
      this.time.addEvent({ delay: 900, loop: true, callback: () => c.alpha === 1 && this.burst(c.x + Phaser.Math.Between(-18, 18), c.y - Phaser.Math.Between(20, 70), 1, 0x9ff4ff) });
    });
    const f = iso({ x: 1.5, y: 1.5 });
    this.forge = this.add.image(f.x, f.y + 34, "forge1").setOrigin(0.5, 0.93).setDepth(depth(f.y + 30));
    this.time.addEvent({ delay: 420, loop: true, callback: () => this.smoke() });
  }

  private smoke() {
    if (this.hud.forge < 2) return;
    const puff = this.add.image(this.forge.x + 50, this.forge.y - this.forge.height + 40, "dust").setDepth(2000).setAlpha(0.7).setScale(0.6);
    this.tweens.add({ targets: puff, y: puff.y - 70, x: puff.x + 24, scale: 1.7, alpha: 0, duration: 1700, onComplete: () => puff.destroy() });
  }

  private burst(x: number, y: number, n: number, tint: number) {
    for (let i = 0; i < n; i++) {
      const s = this.add.image(x, y, "spark").setTint(tint).setDepth(4000).setScale(Phaser.Math.FloatBetween(0.5, 1.3));
      this.tweens.add({
        targets: s, x: x + Phaser.Math.Between(-55, 55), y: y + Phaser.Math.Between(-70, 25), alpha: 0, angle: 180,
        duration: Phaser.Math.Between(420, 800), ease: "Cubic.out", onComplete: () => s.destroy(),
      });
    }
  }

  private float(x: number, y: number, text: string, color: string) {
    const t = this.add
      .text(x, y, text, { fontFamily: "Verdana, sans-serif", fontSize: "28px", fontStyle: "bold", color, stroke: "#3a2433", strokeThickness: 6 })
      .setOrigin(0.5).setDepth(5000).setScale(0.4);
    this.tweens.add({ targets: t, scale: 1.15, duration: 180, ease: "Back.out" });
    this.tweens.add({ targets: t, y: y - 60, alpha: 0, delay: 500, duration: 600, onComplete: () => t.destroy() });
  }

  // ---- Characters ----
  private actor(tile: Tile, parts: Phaser.GameObjects.GameObject[], pose: Actor["pose"]): Actor {
    const p = iso(tile);
    const body = this.add.container(0, 0, parts);
    const root = this.add.container(p.x, p.y, [this.add.image(0, 2, "shadow"), body]).setDepth(depth(p.y));
    return { root, body, pose, tile: { ...tile }, walking: false, phase: Math.random() * 6 };
  }

  private makeHero(tile: Tile): Actor {
    const img = (x: number, y: number, k: string, ox = 0.5, oy = 0.5) => this.add.image(x, y, k).setOrigin(ox, oy);
    const cape = img(0, -44, "cape", 0.5, 0.05);
    const backArm = img(-15, -40, "arm", 0.5, 0.1);
    const legL = img(-8, -22, "leg", 0.5, 0.05);
    const legR = img(8, -22, "leg", 0.5, 0.05);
    const torso = img(0, -30, "torso");
    const blade = img(20, -24, "blade", 0.5, 0.85).setAngle(35);
    const arm = img(15, -40, "arm", 0.5, 0.1);
    const head = img(0, -46, "head", 0.5, 0.85);
    return this.actor(tile, [cape, backArm, legL, legR, torso, blade, arm, head], (t, walking) => {
      const swing = walking ? Math.sin(t * 13) : 0;
      const breath = Math.sin(t * 2.6);
      legL.angle = swing * 32;
      legR.angle = -swing * 32;
      arm.angle = -swing * 30 - 8 - breath * 3;
      backArm.angle = swing * 30 + 8 + breath * 3;
      cape.scaleX = 1 + (walking ? 0.16 : 0.04) * Math.sin(t * (walking ? 12 : 2));
      const lift = walking ? -Math.abs(Math.cos(t * 13)) * 5 : breath * 1.2;
      torso.y = -30 + lift * 0.6;
      head.y = -46 + lift;
      head.angle = walking ? swing * 2 : breath * 1.2;
      blade.y = -24 + lift * 0.6;
    });
  }

  private makeCritter(tile: Tile, tex: string, scale = 1): Actor {
    const s = this.add.image(0, 8, tex).setOrigin(0.5, 1).setScale(scale);
    return this.actor(tile, [s], (t, walking) => {
      const squash = Math.sin(t * (walking ? 12 : 3)) * (walking ? 0.09 : 0.045);
      s.setScale(scale * (1 - squash), scale * (1 + squash));
      s.y = 8 - (walking ? Math.abs(Math.sin(t * 12)) * 10 : tex === "moth" ? 16 + Math.sin(t * 4) * 7 : 0);
    });
  }

  private face(a: Actor, dx: number) {
    if (dx) a.body.scaleX = dx > 0 ? 1 : -1;
  }

  private walk(a: Actor, path: Tile[], done: () => void) {
    if (!path.length) return done();
    a.walking = true;
    let from = iso(a.tile);
    this.walkTween = this.tweens.chain({
      tweens: path.map((t) => {
        const to = iso(t);
        const dx = to.x - from.x;
        from = to;
        return {
          targets: a.root, x: to.x, y: to.y, duration: 190,
          onStart: () => this.face(a, dx),
          onUpdate: () => a.root.setDepth(depth(a.root.y)),
          onComplete: () => { a.tile = { ...t }; if (a === this.navi) this.footfall(a); },
        };
      }),
      onComplete: () => { a.walking = false; done(); },
    }) as Phaser.Tweens.TweenChain;
  }

  private footfall(a: Actor) {
    const d = this.add.image(a.root.x, a.root.y + 4, "dust").setDepth(a.root.depth - 1).setScale(0.35).setAlpha(0.7);
    this.tweens.add({ targets: d, scale: 0.9, alpha: 0, duration: 380, onComplete: () => d.destroy() });
  }

  update(time: number) {
    const t = time / 1000;
    [this.navi, this.wild, ...this.actors.values()].forEach((a) => a?.pose(t + a.phase, a.walking));
    const b = this.hud.battle;
    b?.units.forEach((u) => {
      const a = u.id === "navi" ? this.navi : this.actors.get(u.id);
      if (a?.bar) a.bar.setPosition(a.root.x, a.root.y);
    });
  }

  // ---- Exploring ----
  private walkable = (t: Tile) => t.x >= 0 && t.y >= 0 && t.x < SIZE && t.y < SIZE && !SOLID.has(key(t));

  private tap(tile: Tile, world: { x: number; y: number }) {
    if (this.hud.battle) return this.battleTap(tile);
    // Tall things are tapped on their picture, not their footprint.
    if (this.forge.getBounds().contains(world.x, world.y)) return this.goBeside({ x: 2, y: 2 }, () => this.tell({ atForge: true, note: "The forge." }));
    const crystal = [...this.crystalSprites.entries()].find(([, s]) => s.getBounds().contains(world.x, world.y));
    if (crystal) {
      const [x, y] = crystal[0].split(",").map(Number);
      return this.goBeside({ x, y }, () => this.harvest(crystal[1]));
    }
    if (this.wild && Phaser.Math.Distance.Between(world.x, world.y, this.wild.root.x, this.wild.root.y - 30) < 55) {
      return this.goBeside(this.wild.tile, () => this.startBattle());
    }
    if (this.walkable(tile)) this.goTo(tile, () => {});
  }

  private route(to: Tile) {
    if (key(to) === key(this.navi.tile)) return [] as Tile[];
    return paths(this.navi.tile, SIZE * 3, this.walkable).get(key(to));
  }

  private goTo(to: Tile, done: () => void) {
    const path = this.route(to);
    if (!path) return;
    // Finish the step in hand so the Navi never stops between tiles.
    this.walkTween?.stop();
    const p = iso(this.navi.tile);
    this.navi.root.setPosition(p.x, p.y);
    this.navi.walking = false;
    this.tell({ atForge: false });
    this.walk(this.navi, path, done);
  }

  private goBeside(thing: Tile, done: () => void) {
    const spots: Tile[] = [];
    for (let r = 1; r <= 2 && !spots.length; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const t = { x: thing.x + dx, y: thing.y + dy };
          if (Math.abs(dx) + Math.abs(dy) === r && this.walkable(t) && this.route(t)) spots.push(t);
        }
      }
    }
    spots.sort((a, b) => this.route(a)!.length - this.route(b)!.length);
    if (spots[0]) this.goTo(spots[0], () => { this.face(this.navi, iso(thing).x - this.navi.root.x); done(); });
  }

  private harvest(s: Phaser.GameObjects.Image) {
    if (s.alpha < 1) return this.tell({ note: "Still growing back." });
    this.swing(this.navi, () => {
      this.burst(s.x, s.y - 40, 16, 0x9ff4ff);
      this.float(s.x, s.y - 80, "+20", "#9ff4ff");
      this.play("gain");
      s.setAlpha(0.25).setScale(0.5);
      this.time.delayedCall(20000, () => this.tweens.add({ targets: s, alpha: 1, scale: 1, duration: 500, ease: "Back.out" }));
      this.tell({ crystals: this.hud.crystals + 20, note: "Crystals gathered." });
    });
  }

  upgradeForge() {
    const cost = FORGE_COST[this.hud.forge];
    if (!cost || this.hud.crystals < cost || this.hud.busy) return;
    this.tell({ busy: true, crystals: this.hud.crystals - cost, note: "Building…" });
    this.play("build");
    this.tweens.add({ targets: this.forge, scaleY: 0.9, scaleX: 1.06, duration: 150, yoyo: true, repeat: 5 });
    let hits = 0;
    this.time.addEvent({
      delay: 90, repeat: 17,
      callback: () => {
        const d = this.add.image(this.forge.x + Phaser.Math.Between(-90, 90), this.forge.y - Phaser.Math.Between(0, 50), "dust").setDepth(3000);
        this.tweens.add({ targets: d, scale: 2.4, alpha: 0, y: d.y - 40, duration: 700, onComplete: () => d.destroy() });
        if (hits++ % 5 === 0) this.play("hit");
      },
    });
    this.time.delayedCall(1700, () => {
      const level = this.hud.forge + 1;
      this.cameras.main.flash(260, 255, 244, 200);
      this.forge.setTexture(`forge${level}`).setOrigin(0.5, 0.93).setScale(0.6);
      this.tweens.add({ targets: this.forge, scale: 1, duration: 520, ease: "Back.out" });
      this.burst(this.forge.x, this.forge.y - 120, 36, 0xffe27a);
      this.float(this.forge.x, this.forge.y - 190, `Forge level ${level}!`, "#ffe27a");
      this.play("win");
      this.tell({ forge: level, busy: false, note: "Your forge grew. Your team now hits harder." });
    });
  }

  // ---- Battle ----
  private spawnWild() {
    this.wild = this.makeCritter({ x: 8, y: 5 }, "blot");
    this.wild.root.setScale(0.2);
    this.tweens.add({ targets: this.wild.root, scale: 1, duration: 400, ease: "Back.out" });
    const mark = this.add.text(0, -110, "!", { fontFamily: "Verdana", fontSize: "34px", fontStyle: "bold", color: "#ffd54a", stroke: "#3a2433", strokeThickness: 7 }).setOrigin(0.5);
    this.wild.root.add(mark);
    this.tweens.add({ targets: mark, y: -122, duration: 450, yoyo: true, repeat: -1 });
  }

  private startBattle() {
    if (!this.wild || this.hud.battle) return;
    this.tell({ busy: true, note: "A rogue program!" });
    this.play("hit");
    const cam = this.cameras.main;
    cam.flash(120, 255, 255, 255);
    this.time.delayedCall(160, () => cam.flash(120, 255, 255, 255));
    this.time.delayedCall(420, () => {
      this.wild!.root.destroy();
      this.wild = null;
      const power = this.hud.forge - 1;
      const u = (id: string, name: string, side: Unit["side"], at: Tile, hp: number, atk: number, abilities: Unit["abilities"]): Unit =>
        ({ id, name, side, x: at.x, y: at.y, hp, maxHp: hp, atk, ap: AP, mp: MP, abilities });
      const bite = { id: "bite", name: "Bite", ap: 3, min: 1, max: 1, power: 1 };
      const units = [
        u("navi", "Your Navi", "mine", { x: 3, y: 6 }, 90 + power * 20, 16 + power * 4, [
          { id: "slash", name: "Data Slash", ap: 3, min: 1, max: 1, power: 1.3 },
          { id: "bolt", name: "Signal Bolt", ap: 4, min: 2, max: 5, power: 1.1 },
        ]),
        u("blot", "Blot", "foe", { x: 7, y: 6 }, 55, 12, [bite]),
        u("sprout", "Sprig", "mine", { x: 3, y: 5 }, 60, 11 + power * 2, [
          { id: "mend", name: "Mend", ap: 3, min: 0, max: 4, power: 1.5, heal: true },
          { id: "seed", name: "Seed Shot", ap: 3, min: 2, max: 4, power: 0.9 },
        ]),
        u("moth", "Plugmoth", "foe", { x: 8, y: 4 }, 42, 11, [{ id: "zap", name: "Zap", ap: 4, min: 1, max: 4, power: 0.9 }]),
        u("ember", "Cinder", "mine", { x: 4, y: 8 }, 55, 14 + power * 3, [
          { id: "flare", name: "Flare", ap: 3, min: 1, max: 3, power: 1 },
        ]),
        u("crab", "Bitcrab", "foe", { x: 7, y: 8 }, 65, 11, [bite]),
      ];
      const blocked = [...SOLID];
      const start = this.navi.tile;
      this.home = { ...start };
      units.forEach((unit) => {
        const a = unit.id === "navi" ? this.navi : this.makeCritter(unit, unit.id, 0.86);
        if (unit.id !== "navi") this.actors.set(unit.id, a);
        const p = iso(unit);
        a.tile = { x: unit.x, y: unit.y };
        a.root.setPosition(p.x, p.y).setDepth(depth(p.y));
        this.face(a, unit.side === "mine" ? 1 : -1);
        a.bar = this.add.graphics().setDepth(3500);
      });
      cam.stopFollow();
      this.fade(0.3);
      const mid = iso({ x: 5.5, y: 6 });
      cam.pan(mid.x, mid.y - 20, 450, "Sine.easeInOut");
      this.tell({ battle: { units, turn: 0, blocked, size: SIZE, over: null }, ability: null, busy: false, note: "Your turn. Blue tiles: move. Pick an attack, then a red target." });
      this.refresh();
    });
  }

  private fade(alpha: number) {
    // A harvested crystal keeps its own faded look.
    this.tall.filter((t) => t.scale === 1).forEach((t) => this.tweens.add({ targets: t, alpha, duration: 300 }));
  }

  private actorOf(id: string) {
    return id === "navi" ? this.navi : this.actors.get(id)!;
  }

  private diamond(t: Tile, fill: number, alpha: number) {
    const p = iso(t);
    const pts = [
      new Phaser.Math.Vector2(p.x, p.y - TH / 2 + 2), new Phaser.Math.Vector2(p.x + TW / 2 - 4, p.y),
      new Phaser.Math.Vector2(p.x, p.y + TH / 2 - 2), new Phaser.Math.Vector2(p.x - TW / 2 + 4, p.y),
    ];
    this.marks.fillStyle(fill, alpha).fillPoints(pts, true);
    this.marks.lineStyle(2, 0xffffff, 0.75).strokePoints(pts, true);
  }

  /** Redraws the highlighted tiles and the health bars. */
  private refresh() {
    this.marks.clear();
    const b = this.hud.battle;
    if (!b) return;
    const me = current(b);
    if (!b.over && me.side === "mine" && !this.hud.busy) {
      const ability = me.abilities.find((a) => a.id === this.hud.ability);
      if (ability) {
        for (let x = 0; x < SIZE; x++) {
          for (let y = 0; y < SIZE; y++) {
            const d = Math.abs(x - me.x) + Math.abs(y - me.y);
            if (d >= ability.min && d <= ability.max && !b.blocked.includes(key({ x, y }))) {
              const ok = canUse(b, ability.id, { x, y });
              this.diamond({ x, y }, ability.heal ? 0x4ade80 : 0xff4d5e, ok ? 0.75 : 0.22);
            }
          }
        }
      } else {
        for (const path of reachable(b).values()) this.diamond(path[path.length - 1], 0x38a5ff, 0.38);
      }
    }
    this.diamond(me, me.side === "mine" ? 0xffd54a : 0xff4d5e, 0.5);
    b.units.forEach((u) => {
      const a = this.actorOf(u.id);
      if (!a?.bar) return;
      const y = u.id === "navi" ? -116 : -100;
      a.bar.clear().setPosition(a.root.x, a.root.y);
      if (u.hp <= 0) return;
      a.bar.fillStyle(0x3a2433).fillRoundedRect(-30, y, 60, 11, 5);
      a.bar.fillStyle(u.side === "mine" ? 0x5ee36a : 0xff5c6c).fillRoundedRect(-28, y + 2, Math.max(4, 56 * (u.hp / u.maxHp)), 7, 3);
    });
  }

  selectAbility(id: string) {
    this.tell({ ability: this.hud.ability === id ? null : id });
    this.refresh();
  }

  passTurn() {
    const b = this.hud.battle;
    if (!b || this.hud.busy || current(b).side !== "mine") return;
    this.advance(endTurn(b));
  }

  private advance(b: Battle) {
    const mine = current(b).side === "mine";
    this.tell({ battle: b, ability: null, busy: !mine, note: mine ? `${current(b).name}'s turn.` : `${current(b).name} is thinking…` });
    this.refresh();
    if (!mine) this.time.delayedCall(450, () => this.enemyStep());
  }

  private enemyStep() {
    const b = this.hud.battle;
    if (!b || b.over || current(b).side !== "foe") return;
    const order = think(b);
    if (order.type === "end") return this.advance(endTurn(b));
    if (order.type === "move") {
      return this.march(b, order.to, () => this.time.delayedCall(220, () => this.enemyStep()));
    }
    this.strike(b, order.ability, order.at, () => this.time.delayedCall(350, () => this.enemyStep()));
  }

  private march(b: Battle, to: Tile, done: () => void) {
    const path = reachable(b).get(key(to));
    if (!path) return done();
    const a = this.actorOf(current(b).id);
    this.tell({ busy: true });
    this.marks.clear();
    this.walk(a, path, () => {
      this.tell({ battle: moveTo(b, to), busy: current(b).side === "foe" });
      this.refresh();
      done();
    });
  }

  private swing(a: Actor, then: () => void) {
    const dir = a.body.scaleX;
    this.tweens.chain({
      targets: a.body,
      tweens: [
        { x: -12 * dir, angle: -10 * dir, duration: 130 },
        { x: 30 * dir, angle: 16 * dir, duration: 90, onComplete: then },
        { x: 0, angle: 0, duration: 220 },
      ],
    });
  }

  private strike(b: Battle, abilityId: string, at: Tile, done: () => void) {
    const me = current(b);
    const a = this.actorOf(me.id);
    const result = use(b, abilityId, at, Math.random());
    if (!result.hit) return done();
    const hit = result.hit;
    const target = this.actorOf(hit.unit);
    this.tell({ busy: true, ability: null, note: `${me.name}: ${me.abilities.find((x) => x.id === abilityId)!.name}` });
    this.marks.clear();
    this.face(a, target.root.x - a.root.x);
    const land = () => {
      this.play(hit.heal ? "gain" : "hit");
      const y = target.root.y - 50;
      this.burst(target.root.x, y, 18, hit.heal ? 0x8dffa0 : 0xffb347);
      this.float(target.root.x, y - 30, `${hit.heal ? "+" : "-"}${hit.amount}`, hit.heal ? "#8dffa0" : "#ff6b6b");
      if (!hit.heal) {
        this.cameras.main.shake(160, 0.008);
        this.tweens.add({ targets: target.body, alpha: 0.2, duration: 70, yoyo: true, repeat: 3 });
        this.tweens.add({ targets: target.root, x: target.root.x + (target.root.x >= a.root.x ? 10 : -10), duration: 80, yoyo: true });
      }
      if (hit.down) this.tweens.add({ targets: target.root, alpha: 0, scaleX: 1.4, scaleY: 0.1, delay: 300, duration: 350, onComplete: () => target.bar?.clear() });
      this.time.delayedCall(hit.down ? 800 : 500, () => {
        this.tell({ battle: result.battle, busy: me.side === "foe" });
        this.refresh();
        if (result.battle.over) return this.finishBattle(result.battle.over);
        done();
      });
    };
    const melee = Math.abs(me.x - at.x) + Math.abs(me.y - at.y) <= 1 && !hit.heal;
    this.swing(a, () => {
      if (melee) return land();
      const orb = this.add.image(a.root.x, a.root.y - 55, "dust").setTint(hit.heal ? 0x8dffa0 : 0x7fe9ff).setDepth(3800);
      const trail = this.time.addEvent({ delay: 35, loop: true, callback: () => this.burst(orb.x, orb.y, 1, hit.heal ? 0x8dffa0 : 0x7fe9ff) });
      this.tweens.add({ targets: orb, x: target.root.x, y: target.root.y - 50, duration: 340, ease: "Sine.in", onComplete: () => { trail.remove(); orb.destroy(); land(); } });
    });
  }

  private battleTap(tile: Tile) {
    const b = this.hud.battle!;
    if (this.hud.busy || b.over || current(b).side !== "mine") return;
    if (this.hud.ability) {
      if (canUse(b, this.hud.ability, tile)) return this.strike(b, this.hud.ability, tile, () => { this.tell({ busy: false }); this.refresh(); });
      this.tell({ ability: null });
      return this.refresh();
    }
    if (reachable(b).has(key(tile))) this.march(b, tile, () => { this.tell({ busy: false }); this.refresh(); });
  }

  private finishBattle(outcome: "won" | "lost") {
    this.marks.clear();
    this.play(outcome === "won" ? "win" : "lose");
    const won = outcome === "won";
    this.float(this.cameras.main.midPoint.x, this.cameras.main.midPoint.y - 80, won ? "VICTORY!" : "Retreat…", won ? "#ffd54a" : "#cfd6e4");
    if (won) for (let i = 0; i < 5; i++) this.time.delayedCall(i * 160, () => this.burst(this.navi.root.x + Phaser.Math.Between(-150, 150), this.navi.root.y - Phaser.Math.Between(20, 160), 14, 0xffe27a));
    this.tell({ busy: true, note: won ? "The programs calm down. +60 crystals." : "No harm done. Upgrade the forge and try again.", crystals: this.hud.crystals + (won ? 60 : 0) });
    this.time.delayedCall(1900, () => this.leaveBattle());
  }

  private leaveBattle() {
    this.actors.forEach((a) => { a.bar?.destroy(); a.root.destroy(); });
    this.actors.clear();
    this.navi.bar?.destroy();
    this.navi.bar = undefined;
    this.fade(1);
    const p = iso(this.home);
    this.navi.tile = { ...this.home };
    this.navi.root.setPosition(p.x, p.y).setAlpha(1).setScale(1).setDepth(depth(p.y));
    this.marks.clear();
    this.cameras.main.startFollow(this.navi.root, true, 0.08, 0.08, 0, 40);
    this.tell({ battle: null, ability: null, busy: false });
    this.time.delayedCall(15000, () => { if (!this.wild && !this.hud.battle) this.spawnWild(); });
  }
}
