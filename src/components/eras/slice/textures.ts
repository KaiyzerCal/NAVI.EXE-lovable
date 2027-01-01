// All the art in the slice is drawn here, so every frame stays on one style: thick
// warm outlines, soft two-tone shading and a light from the upper left.
import Phaser from "phaser";

export const TW = 96;
export const TH = 48;
const INK = "#3a2433";

type Ctx = CanvasRenderingContext2D;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const c = tex.getContext();
  c.lineJoin = "round";
  c.lineCap = "round";
  draw(c);
  tex.refresh();
}

function shape(c: Ctx, path: () => void, fill: string | CanvasGradient, line = 3) {
  c.beginPath();
  path();
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = INK;
    c.stroke();
  }
}

function grad(c: Ctx, y0: number, y1: number, top: string, bottom: string) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  return g;
}

const oval = (c: Ctx, x: number, y: number, rx: number, ry: number) => () => c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
const poly = (c: Ctx, pts: [number, number][]) => () => pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));

function box(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  return () => {
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
  };
}

const rand = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DIAMOND: [number, number][] = [[TW / 2, 0], [TW, TH / 2], [TW / 2, TH], [0, TH / 2]];

function tiles(scene: Phaser.Scene) {
  const grass = ["#86cf52", "#7cc64c", "#90d65b"];
  grass.forEach((color, i) =>
    make(scene, `grass${i}`, TW, TH, (c) => {
      shape(c, poly(c, DIAMOND), color, 0);
      c.save();
      c.clip();
      const r = rand(i * 97 + 5);
      for (let n = 0; n < 16; n++) {
        const x = r() * TW, y = r() * TH;
        c.strokeStyle = r() > 0.5 ? "#63ac3c" : "#a8e572";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x - 3, y);
        c.lineTo(x - 1, y - 4);
        c.moveTo(x, y);
        c.lineTo(x + 2, y - 5);
        c.stroke();
      }
      c.restore();
    }),
  );
  make(scene, "path", TW, TH, (c) => {
    shape(c, poly(c, DIAMOND), "#e8c58a", 0);
    c.save();
    c.clip();
    const r = rand(41);
    for (let n = 0; n < 14; n++) shape(c, oval(c, r() * TW, r() * TH, 2 + r() * 3, 1 + r() * 2), r() > 0.5 ? "#d3a86c" : "#f6dcae", 0);
    c.restore();
  });
  // The cliff under the island's two near edges.
  ([["cliffL", false], ["cliffR", true]] as const).forEach(([name, right]) =>
    make(scene, name, TW / 2, TH / 2 + 70, (c) => {
      const w = TW / 2;
      const pts: [number, number][] = right ? [[0, TH / 2], [w, 0], [w, 52], [w / 2, 70], [0, TH / 2 + 58]] : [[0, 0], [w, TH / 2], [w, TH / 2 + 58], [w / 2, 66], [0, 50]];
      shape(c, poly(c, pts), grad(c, 0, TH + 40, right ? "#a8714a" : "#8c5a3c", right ? "#6a4130" : "#523024"), 0);
      c.strokeStyle = "rgba(58,36,51,0.45)";
      c.lineWidth = 2;
      for (let n = 1; n < 3; n++) {
        c.beginPath();
        c.moveTo(4, n * 20 + (right ? 8 : 0));
        c.lineTo(w - 4, n * 20 + (right ? 0 : 10));
        c.stroke();
      }
    }),
  );
}

function scenery(scene: Phaser.Scene) {
  make(scene, "tree", 120, 140, (c) => {
    shape(c, poly(c, [[52, 134], [50, 88], [70, 88], [68, 134]]), grad(c, 88, 134, "#b9774a", "#80492f"));
    const leaf = (x: number, y: number, r: number) => {
      shape(c, oval(c, x, y, r, r * 0.9), grad(c, y - r, y + r, "#8fe06a", "#2f9a58"));
      shape(c, oval(c, x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.18), "rgba(255,255,255,0.35)", 0);
    };
    leaf(36, 74, 28);
    leaf(86, 72, 28);
    leaf(60, 44, 36);
  });
  make(scene, "rock", 70, 50, (c) => {
    shape(c, poly(c, [[6, 42], [16, 16], [38, 6], [60, 20], [66, 42], [36, 47]]), grad(c, 6, 47, "#cfd6e4", "#7d869c"));
    shape(c, poly(c, [[18, 20], [36, 12], [32, 24]]), "rgba(255,255,255,0.5)", 0);
  });
  make(scene, "flower", 30, 26, (c) => {
    ([[8, 14, "#ff7aa8"], [20, 10, "#ffd54a"], [18, 20, "#fff"]] as const).forEach(([x, y, col]) => {
      for (let p = 0; p < 5; p++) shape(c, oval(c, x + Math.cos((p * Math.PI * 2) / 5) * 4, y + Math.sin((p * Math.PI * 2) / 5) * 3, 3, 3), col, 0);
      shape(c, oval(c, x, y, 2, 2), "#e8862e", 0);
    });
  });
  make(scene, "crystal", 70, 90, (c) => {
    const shard = (pts: [number, number][], shine: [number, number][]) => {
      shape(c, poly(c, pts), grad(c, 4, 86, "#c5fbff", "#2aa7d8"));
      shape(c, poly(c, shine), "rgba(255,255,255,0.65)", 0);
    };
    shard([[8, 82], [6, 50], [18, 36], [28, 52], [28, 84]], [[12, 52], [18, 42], [18, 70]]);
    shard([[24, 84], [22, 30], [38, 4], [52, 28], [48, 84]], [[28, 32], [38, 12], [36, 60]]);
    shard([[44, 84], [46, 52], [58, 40], [66, 56], [62, 82]], [[50, 55], [57, 47], [55, 70]]);
  });
  make(scene, "stump", 40, 24, (c) => shape(c, oval(c, 20, 14, 16, 8), "#9aa3b8"));

  // The forge, one drawing per level so an upgrade is plainly visible.
  for (let level = 1; level <= 3; level++) {
    make(scene, `forge${level}`, 200, 230, (c) => {
      const base = 214;
      const wallH = 46 + level * 20;
      const top = base - 40 - wallH;
      const stone = level === 1 ? ["#d9a066", "#a86b3e"] : level === 2 ? ["#e9e2d0", "#b9ad95"] : ["#cfd4ff", "#8b8fd0"];
      const roof = level === 1 ? "#d8a94a" : level === 2 ? "#e0584a" : "#6a4bd8";
      shape(c, poly(c, [[20, base - 40], [100, base], [100, base - wallH], [20, base - 40 - wallH]]), stone[1]);
      shape(c, poly(c, [[180, base - 40], [100, base], [100, base - wallH], [180, base - 40 - wallH]]), stone[0]);
      // Roof
      const peak = top - 30 - level * 8;
      shape(c, poly(c, [[10, base - 36 - wallH], [100, base - wallH + 8], [100, peak]]), roof);
      shape(c, poly(c, [[190, base - 36 - wallH], [100, base - wallH + 8], [100, peak]]), roof);
      shape(c, poly(c, [[100, peak], [190, base - 36 - wallH], [100, base - wallH + 8]]), "rgba(255,255,255,0.22)", 0);
      // Door with the forge fire behind it
      shape(c, poly(c, [[118, base - 9], [150, base - 25], [150, base - 62], [134, base - 72], [118, base - 46]]), grad(c, base - 70, base - 9, "#5a2d25", "#ff9b3d"));
      // Windows
      for (let i = 0; i < level; i++) {
        const y = base - 52 - i * 28;
        shape(c, poly(c, [[44, y], [66, y + 11], [66, y - 7], [44, y - 18]]), "#ffe27a", 2);
      }
      if (level >= 2) {
        shape(c, box(c, 142, peak + 12, 18, 40, 3), "#8c8f9e");
        shape(c, box(c, 138, peak + 6, 26, 10, 3), "#6c6f80");
      }
      if (level >= 3) {
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(100, peak);
        c.lineTo(100, peak - 26);
        c.stroke();
        shape(c, poly(c, [[100, peak - 26], [130, peak - 20], [100, peak - 10]]), "#ffd54a");
        ([[20, base - 40], [180, base - 40]] as const).forEach(([x, y]) => {
          shape(c, box(c, x - 9, y - 40, 18, 40, 4), "#9a9ee0");
          shape(c, oval(c, x, y - 46, 9, 11), "#8ff4ff");
        });
      }
      // Anvil out front
      shape(c, poly(c, [[38, 196], [70, 196], [62, 206], [58, 206], [60, 214], [46, 214], [48, 206], [44, 206]]), "#6c7488");
    });
  }
}

export interface Palette { skin: string; cloth: string; trim: string; hair: string }
export const NAVI_LOOK: Palette = { skin: "#ffe0c2", cloth: "#2fc6d6", trim: "#ffd54a", hair: "#3f6bd8" };

/** Body parts for a big-headed adventurer. Posing the parts is what animates it. */
function hero(scene: Phaser.Scene, p: Palette) {
  make(scene, "head", 96, 92, (c) => {
    shape(c, oval(c, 48, 50, 32, 30), grad(c, 22, 80, "#fff0dc", p.skin));
    // Hair with a swept fringe
    shape(c, () => {
      c.moveTo(12, 54);
      c.bezierCurveTo(0, 6, 60, -10, 82, 22);
      c.lineTo(92, 34);
      c.lineTo(80, 36);
      c.lineTo(82, 56);
      c.lineTo(72, 38);
      c.bezierCurveTo(54, 46, 40, 34, 34, 28);
      c.lineTo(30, 46);
      c.lineTo(22, 40);
      c.lineTo(20, 62);
    }, grad(c, 0, 62, "#6f9bff", p.hair));
    shape(c, oval(c, 36, 18, 12, 5), "rgba(255,255,255,0.35)", 0);
    ([44, 66] as const).forEach((x) => {
      shape(c, oval(c, x, 56, 5.5, 8), "#2b1a2a", 0);
      shape(c, oval(c, x + 1.5, 52, 2.2, 2.8), "#fff", 0);
      shape(c, oval(c, x - 1, 61, 1.2, 1.2), "#9ad8ff", 0);
    });
    shape(c, oval(c, 34, 66, 6, 3), "rgba(255,110,130,0.45)", 0);
    shape(c, oval(c, 74, 66, 5, 3), "rgba(255,110,130,0.45)", 0);
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(57, 66, 4, 0.2, Math.PI - 0.2);
    c.stroke();
  });
  make(scene, "torso", 48, 44, (c) => {
    shape(c, poly(c, [[12, 4], [36, 4], [44, 38], [24, 42], [4, 38]]), grad(c, 4, 42, "#7ff0f5", p.cloth));
    shape(c, poly(c, [[16, 4], [24, 16], [32, 4]]), "#fff", 2);
    shape(c, box(c, 7, 27, 34, 7, 3), p.trim, 2);
  });
  make(scene, "cape", 60, 58, (c) => shape(c, poly(c, [[20, 4], [40, 4], [56, 50], [42, 44], [30, 54], [18, 44], [4, 50]]), grad(c, 4, 54, "#ff7a90", "#c22f62")));
  make(scene, "arm", 18, 32, (c) => {
    shape(c, box(c, 3, 2, 12, 20, 6), p.cloth);
    shape(c, oval(c, 9, 24, 6, 6), p.skin);
  });
  make(scene, "leg", 22, 28, (c) => {
    shape(c, box(c, 5, 2, 11, 16, 4), "#4a5a8c");
    shape(c, box(c, 3, 15, 18, 11, 5), "#9a5b34");
  });
  make(scene, "blade", 26, 66, (c) => {
    shape(c, poly(c, [[13, 2], [21, 14], [18, 44], [8, 44], [5, 14]]), grad(c, 2, 44, "#eaffff", "#63c9ee"));
    shape(c, box(c, 2, 43, 22, 7, 3), p.trim);
    shape(c, box(c, 9, 50, 8, 13, 3), "#7a4a30");
  });
}

export type Critter = "blot" | "moth" | "crab" | "sprout" | "ember";

function critters(scene: Phaser.Scene) {
  const eyes = (c: Ctx, x: number, y: number, gap: number, angry: boolean) => {
    [x - gap, x + gap].forEach((ex, i) => {
      shape(c, oval(c, ex, y, 7, 8), "#fff", 2);
      shape(c, oval(c, ex + 1, y + 1, 3.5, 5), INK, 0);
      shape(c, oval(c, ex + 2, y - 2, 1.5, 1.5), "#fff", 0);
      if (angry) {
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(ex - 8, y - (i ? 8 : 13));
        c.lineTo(ex + 8, y - (i ? 13 : 8));
        c.stroke();
      }
    });
  };
  make(scene, "blot", 100, 90, (c) => {
    shape(c, () => {
      c.moveTo(10, 78);
      c.bezierCurveTo(2, 30, 30, 10, 50, 12);
      c.lineTo(58, 2);
      c.lineTo(62, 16);
      c.bezierCurveTo(90, 24, 98, 56, 90, 78);
      c.bezierCurveTo(70, 90, 30, 90, 10, 78);
    }, grad(c, 10, 84, "#d59bff", "#6b34b8"));
    shape(c, oval(c, 30, 30, 11, 6), "rgba(255,255,255,0.4)", 0);
    eyes(c, 52, 48, 14, true);
    shape(c, poly(c, [[40, 66], [46, 72], [52, 66], [58, 72], [64, 66], [52, 78]]), "#fff", 2);
  });
  make(scene, "moth", 120, 100, (c) => {
    ([[26, 40], [94, 40]] as const).forEach(([x, y]) => {
      shape(c, oval(c, x, y, 24, 30), grad(c, 10, 70, "#ffe27a", "#ef7a3a"));
      shape(c, oval(c, x, y, 9, 11), "#fff3c4", 2);
    });
    shape(c, oval(c, 60, 58, 26, 32), grad(c, 26, 90, "#fff1dc", "#d9a36a"));
    c.strokeStyle = INK;
    c.lineWidth = 3;
    ([[-1], [1]] as const).forEach(([s]) => {
      c.beginPath();
      c.moveTo(60 + s * 8, 28);
      c.quadraticCurveTo(60 + s * 14, 6, 60 + s * 30, 8);
      c.stroke();
      shape(c, oval(c, 60 + s * 30, 8, 5, 5), "#ef7a3a", 2);
    });
    eyes(c, 60, 52, 11, true);
  });
  make(scene, "crab", 120, 90, (c) => {
    c.strokeStyle = INK;
    c.lineWidth = 6;
    ([-1, 1] as const).forEach((s) => {
      [0, 1].forEach((n) => {
        c.beginPath();
        c.moveTo(60 + s * 24, 62 + n * 6);
        c.lineTo(60 + s * 48, 72 + n * 10);
        c.stroke();
      });
      shape(c, () => {
        c.arc(60 + s * 44, 34, 17, s > 0 ? -0.5 : Math.PI + 0.5, s > 0 ? Math.PI * 1.7 : Math.PI * 2.7, false);
        c.lineTo(60 + s * 44, 34);
      }, "#ff6b5e");
    });
    shape(c, oval(c, 60, 58, 36, 26), grad(c, 32, 84, "#ff9a7a", "#c7343e"));
    shape(c, oval(c, 46, 44, 10, 5), "rgba(255,255,255,0.4)", 0);
    eyes(c, 60, 52, 12, true);
  });
  make(scene, "sprout", 90, 96, (c) => {
    shape(c, oval(c, 45, 62, 30, 30), grad(c, 32, 92, "#c9f58a", "#4aa84a"));
    shape(c, () => {
      c.moveTo(45, 34);
      c.quadraticCurveTo(14, 30, 10, 4);
      c.quadraticCurveTo(42, 4, 45, 34);
    }, "#6ed35a");
    shape(c, () => {
      c.moveTo(45, 34);
      c.quadraticCurveTo(72, 34, 82, 12);
      c.quadraticCurveTo(52, 8, 45, 34);
    }, "#8fe06a");
    eyes(c, 45, 60, 12, false);
    shape(c, oval(c, 45, 76, 5, 3), "#b34758", 2);
  });
  make(scene, "ember", 90, 96, (c) => {
    shape(c, () => {
      c.moveTo(45, 4);
      c.bezierCurveTo(52, 22, 82, 32, 78, 62);
      c.bezierCurveTo(74, 96, 16, 96, 12, 62);
      c.bezierCurveTo(10, 44, 24, 36, 24, 22);
      c.bezierCurveTo(34, 30, 40, 22, 45, 4);
    }, grad(c, 4, 92, "#ffe27a", "#f0532f"));
    shape(c, oval(c, 45, 68, 20, 17), "#fff0b8", 0);
    eyes(c, 45, 56, 12, false);
  });
}

export function drawAll(scene: Phaser.Scene, look: Palette = NAVI_LOOK) {
  tiles(scene);
  scenery(scene);
  hero(scene, look);
  critters(scene);
  make(scene, "shadow", 70, 30, (c) => shape(c, oval(c, 35, 15, 30, 11), "rgba(20,30,40,0.28)", 0));
  make(scene, "spark", 16, 16, (c) => shape(c, poly(c, [[8, 0], [10, 6], [16, 8], [10, 10], [8, 16], [6, 10], [0, 8], [6, 6]]), "#fff", 0));
  make(scene, "dust", 24, 24, (c) => shape(c, oval(c, 12, 12, 11, 11), "rgba(255,244,214,0.9)", 0));
  make(scene, "cloud", 220, 90, (c) => {
    c.fillStyle = "rgba(255,255,255,0.75)";
    ([[60, 58, 30], [100, 42, 38], [142, 52, 32], [175, 62, 22], [36, 66, 20]] as const).forEach(([x, y, r]) => {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    });
  });
}
