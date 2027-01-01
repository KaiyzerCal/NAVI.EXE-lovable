import Phaser from "phaser";
import type { Kind } from "@/lib/monsters";

/** Spell effects drawn over the battle board: the blow travels, lands, and shakes the ground. */

const TINT: Record<Kind, number> = { flame: 0xff7a1a, flow: 0x38bdf8, growth: 0x4ade80, signal: 0xfde047, static: 0xc084fc, data: 0xfb7185, plain: 0xffffff };

export class BattleFx extends Phaser.Scene {
  constructor() {
    super("fx");
  }

  create() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff).fillCircle(8, 8, 8);
    g.generateTexture("spark", 16, 16);
    g.destroy();
  }

  /** Points are fractions of the board, so the screen size does not matter. */
  strike(from: { x: number; y: number }, to: { x: number; y: number }, kind: Kind) {
    if (!this.textures?.exists("spark")) return;
    const { width, height } = this.scale;
    const a = { x: from.x * width, y: from.y * height };
    const b = { x: to.x * width, y: to.y * height };
    const tint = TINT[kind];
    const size = width / 360;
    const burst = (count: number, speed: number) => {
      const p = this.add.particles(b.x, b.y, "spark", { speed: { min: speed / 3, max: speed }, lifespan: 500, gravityY: kind === "growth" ? -120 : 160, scale: { start: 0.75 * size, end: 0 }, tint, emitting: false });
      p.explode(count);
      this.time.delayedCall(700, () => p.destroy());
    };
    const land = () => {
      burst(34, 190 * size);
      const ring = this.add.circle(b.x, b.y, 10 * size).setStrokeStyle(4, tint);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
      this.cameras.main.shake(160, 0.008);
    };
    if (Math.hypot(a.x - b.x, a.y - b.y) < 4) return land();
    const bolt = this.add.image(a.x, a.y, "spark").setTint(tint).setScale(1.3 * size);
    const trail = this.add.particles(0, 0, "spark", { follow: bolt, lifespan: 220, scale: { start: 0.7 * size, end: 0 }, tint, frequency: 18 });
    this.tweens.add({
      targets: bolt, x: b.x, y: b.y, duration: 240, ease: "Quad.in",
      onComplete: () => { bolt.destroy(); trail.stop(); this.time.delayedCall(260, () => trail.destroy()); land(); },
    });
  }
}

export function startBattleFx(parent: HTMLElement, scene: BattleFx) {
  return new Phaser.Game({ type: Phaser.AUTO, parent, transparent: true, scale: { mode: Phaser.Scale.RESIZE, width: parent.clientWidth || 320, height: parent.clientHeight || 300 }, audio: { noAudio: true }, input: { mouse: false, touch: false }, banner: false, scene });
}
