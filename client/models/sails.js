// Sail artwork for the skins, painted once each on a small canvas. White paint takes the skin's second sail color.
import * as T from 'three';
import { TAU } from '../../shared/math.js';

const N = 256;
let seed = 1;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const dot = (g, x, y, r) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};
const line = (g, points, width) => {
  g.lineWidth = width;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};

const ART = {
  stripes(g) {
    for (let i = 0; i < 4; i++) g.fillRect(20 + i * 62, 0, 28, N);
  },
  bands(g) {
    for (let i = 0; i < 4; i++) g.fillRect(0, 22 + i * 64, N, 30);
  },
  swirl(g) {
    // Candy swirl from the middle
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      const a0 = (k / 6) * TAU;
      for (let i = 0; i <= 40; i++) {
        const r = i * 5.2,
          a = a0 + i * 0.07;
        g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      }
      for (let i = 40; i >= 0; i--) {
        const r = i * 5.2,
          a = a0 + i * 0.07 + 0.5;
        g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      }
      g.fill();
    }
  },
  skull(g) {
    g.lineCap = 'round';
    line(
      g,
      [
        [62, 60],
        [194, 178],
      ],
      17,
    ); // crossed bones
    line(
      g,
      [
        [194, 60],
        [62, 178],
      ],
      17,
    );
    for (const [x, y] of [
      [62, 60],
      [194, 178],
      [194, 60],
      [62, 178],
    ]) {
      dot(g, x - 7, y + 6, 12);
      dot(g, x + 7, y - 6, 12);
    }
    g.fillStyle = '#000';
    dot(g, 128, 128, 66);
    g.fillStyle = '#fff';
    dot(g, 128, 142, 54);
    g.fillRect(98, 78, 60, 44);
    g.fillStyle = '#000';
    dot(g, 107, 140, 15);
    dot(g, 149, 140, 15);
    g.fillRect(124, 106, 8, 14);
    for (let i = 0; i < 3; i++) g.fillRect(109 + i * 17, 76, 5, 20);
  },
  scales(g) {
    g.lineWidth = 7;
    for (let y = 0; y < 10; y++)
      for (let x = -1; x < 7; x++) {
        const cx = x * 44 + (y % 2) * 22 + 22,
          cy = N - y * 30;
        g.beginPath();
        g.arc(cx, cy, 24, 0, Math.PI, true);
        g.stroke();
        if ((x * 7 + y * 5) % 9 < 3) dot(g, cx, cy - 6, 15);
      }
  },
  petals(g) {
    for (let i = 0; i < 9; i++) {
      const x = 30 + (i % 3) * 96 + random() * 20,
        y = 36 + ((i / 3) | 0) * 88 + random() * 20,
        s = 15 + random() * 14;
      for (let k = 0; k < 5; k++) {
        g.save();
        g.translate(x, y);
        g.rotate((k / 5) * TAU + i);
        g.beginPath();
        g.ellipse(0, s * 0.78, s * 0.42, s * 0.72, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    }
    for (let i = 0; i < 26; i++) dot(g, random() * N, random() * N, 3 + random() * 4);
  },
  shards(g) {
    for (let i = 0; i < 16; i++) {
      const x = (i / 16) * N + random() * 10,
        h = 60 + random() * 130,
        up = i % 2;
      g.beginPath();
      g.moveTo(x - 13, up ? N : 0);
      g.lineTo(x + 13, up ? N : 0);
      g.lineTo(x + random() * 14 - 7, up ? N - h : h);
      g.fill();
    }
  },
  drips(g) {
    g.fillRect(0, 186, N, 70);
    for (let i = 0; i < 9; i++) {
      const x = 14 + i * 28.5,
        end = 186 - 30 - random() * 120;
      g.fillRect(x - 8, end, 16, 190 - end);
      dot(g, x, end, 11);
    }
    for (let i = 0; i < 6; i++) dot(g, random() * N, 20 + random() * 60, 5 + random() * 6);
  },
  cracks(g) {
    g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      let x = random() * N,
        y = 0,
        w = 9;
      while (y < N && w > 1.5) {
        const nx = x + (random() - 0.5) * 60,
          ny = y + 14 + random() * 26;
        line(
          g,
          [
            [x, y],
            [nx, ny],
          ],
          w,
        );
        if (random() < 0.5)
          line(
            g,
            [
              [nx, ny],
              [nx + (random() - 0.5) * 80, ny + random() * 30],
            ],
            w * 0.5,
          );
        x = nx;
        y = ny;
        w *= 0.93;
      }
    }
  },
  grid(g) {
    for (let i = 0; i <= 6; i++)
      line(
        g,
        [
          [128 + (i - 3) * 90, 0],
          [128 + (i - 3) * 16, 130],
        ],
        4,
      );
    for (let i = 0; i < 6; i++)
      line(
        g,
        [
          [0, 130 - 130 * 0.72 ** i],
          [N, 130 - 130 * 0.72 ** i],
        ],
        4,
      );
    dot(g, 128, 176, 46);
    g.fillStyle = '#000';
    for (let i = 0; i < 4; i++) g.fillRect(70, 136 + i * 14, 120, 5);
  },
  tatters(g) {
    for (let i = 0; i < 26; i++) {
      const x = random() * N,
        h = 30 + random() * 90;
      g.beginPath();
      g.moveTo(x - 5 - random() * 9, 0);
      g.lineTo(x + 5 + random() * 9, 0);
      g.lineTo(x + random() * 16 - 8, h);
      g.fill();
    }
    for (let i = 0; i < 12; i++) dot(g, random() * N, 70 + random() * 170, 3 + random() * 9);
  },
  rays(g) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(128 + Math.cos(a) * 260, 128 + Math.sin(a) * 260);
      g.lineTo(128 + Math.cos(a + 0.26) * 260, 128 + Math.sin(a + 0.26) * 260);
      g.fill();
    }
    g.fillStyle = '#000';
    dot(g, 128, 128, 50);
    g.fillStyle = '#fff';
    dot(g, 128, 128, 40);
  },
  tentacles(g) {
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1,
        x0 = 128 + side * (12 + i * 6),
        reach = 40 + i * 15;
      for (let s = 0; s < 40; s++) {
        const t = s / 40,
          x = x0 + side * Math.sin(t * 3.4) * reach * t * 1.3,
          y = 150 - t * 140 + Math.sin(t * 5 + i) * 10;
        dot(g, x, y, 10 * (1 - t) + 2);
      }
    }
    g.beginPath();
    g.ellipse(128, 180, 44, 58, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#000';
    for (const x of [108, 148]) {
      g.beginPath();
      g.ellipse(x, 168, 9, 14, x < 128 ? 0.5 : -0.5, 0, TAU);
      g.fill();
    }
  },
  crown(g) {
    g.beginPath();
    for (const [x, y] of [
      [56, 88],
      [200, 88],
      [212, 184],
      [164, 138],
      [128, 200],
      [92, 138],
      [44, 184],
    ])
      g.lineTo(x, y);
    g.fill();
    g.fillRect(56, 62, 144, 18);
    for (const [x, y] of [
      [44, 190],
      [128, 206],
      [212, 190],
    ])
      dot(g, x, y, 11);
    g.fillStyle = '#000';
    for (const x of [88, 128, 168]) dot(g, x, 104, 8);
  },
  compass(g) {
    // A compass rose: a ring, eight points, and a bigger one up to the north
    const point = (a, long, wide) => {
      for (const side of [-1, 1]) {
        g.fillStyle = side > 0 ? '#fff' : '#8a8a8a';
        g.beginPath();
        g.moveTo(128, 122);
        g.lineTo(128 + Math.sin(a + side * 0.785) * wide, 122 + Math.cos(a + side * 0.785) * wide);
        g.lineTo(128 + Math.sin(a) * long, 122 + Math.cos(a) * long);
        g.fill();
      }
    };
    g.lineWidth = 7;
    g.beginPath();
    g.arc(128, 122, 74, 0, TAU);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(128, 122, 62, 0, TAU);
    g.stroke();
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      line(
        g,
        [
          [128 + Math.sin(a) * 62, 122 + Math.cos(a) * 62],
          [128 + Math.sin(a) * 74, 122 + Math.cos(a) * 74],
        ],
        3,
      );
    }
    for (let i = 0; i < 4; i++) point(((i + 0.5) / 4) * TAU, 66, 17);
    for (let i = 0; i < 4; i++) point((i / 4) * TAU, i ? 94 : 116, 26);
    g.fillStyle = '#000';
    dot(g, 128, 122, 9);
  },
  bolts(g) {
    const bolt = (x, y, k) => {
      g.beginPath();
      for (const [dx, dy] of [
        [10, 100],
        [-34, 0],
        [-8, 0],
        [-22, -100],
        [36, 22],
        [8, 22],
        [40, 100],
      ])
        g.lineTo(x + dx * k, y + dy * k);
      g.fill();
    };
    bolt(126, 126, 1.12);
    bolt(42, 168, 0.55);
    bolt(212, 176, 0.6);
    bolt(218, 58, 0.42);
    bolt(38, 58, 0.36);
  },
  phoenix(g) {
    // Two raised wings of feathers, a body, a crest and a long tail
    for (const side of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const a = 0.12 + i * 0.2,
          long = 118 - i * 7;
        g.save();
        g.translate(128 + side * 12, 118 - i * 3);
        g.rotate(-side * a);
        g.beginPath();
        g.ellipse(side * 4, long * 0.55, 9, long * 0.55, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    g.beginPath();
    g.ellipse(128, 118, 17, 44, 0, 0, TAU);
    g.fill();
    dot(g, 128, 172, 15);
    for (const x of [-9, 0, 9])
      line(
        g,
        [
          [128 + x * 0.4, 180],
          [128 + x * 1.6, 212 - Math.abs(x)],
        ],
        5,
      );
    for (const x of [-34, -17, 0, 17, 34]) {
      line(
        g,
        [
          [128 + x * 0.2, 84],
          [128 + x * 0.7, 44],
          [128 + x * 1.5, 22],
        ],
        8,
      );
      dot(g, 128 + x * 1.5, 20, 9);
    }
  },
  galaxy(g) {
    for (let arm = 0; arm < 3; arm++)
      for (let i = 0; i < 80; i++) {
        const t = i / 80,
          a = (arm / 3) * TAU + t * 4.6,
          r = 14 + t * 104;
        for (let k = 0; k < 2; k++)
          dot(
            g,
            128 + Math.cos(a) * r + (random() - 0.5) * 26 * t,
            128 + Math.sin(a) * r * 0.72 + (random() - 0.5) * 26 * t,
            7.5 * (1 - t) + random() * 3,
          );
      }
    dot(g, 128, 128, 24);
    for (let i = 0; i < 16; i++) {
      const x = random() * N,
        y = random() * N,
        s = 5 + random() * 11;
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const r = k % 2 ? s * 0.25 : s,
          a = (k / 8) * TAU;
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      g.fill();
    }
  },
  dragon(g) {
    // A long body winding up the sail, with a ridge of fins, and a horned head at the top
    const at = t => [128 + Math.sin(t * 7.4) * (74 - t * 26), 20 + t * 178];
    for (let i = 0; i <= 120; i++) {
      const t = i / 120,
        [x, y] = at(t),
        [nx, ny] = at(t + 0.01),
        thick = 5 + Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * 15;
      g.fillStyle = '#fff';
      dot(g, x, y, thick);
      if (i % 9) continue;
      const a = Math.atan2(ny - y, nx - x) + Math.PI / 2;
      g.beginPath();
      g.moveTo(x + Math.cos(a - 0.5) * thick, y + Math.sin(a - 0.5) * thick);
      g.lineTo(x + Math.cos(a) * (thick + 17), y + Math.sin(a) * (thick + 17));
      g.lineTo(x + Math.cos(a + 0.5) * thick, y + Math.sin(a + 0.5) * thick);
      g.fill();
    }
    g.fillStyle = '#000';
    for (let i = 6; i < 108; i += 6) dot(g, ...at(i / 120), 3.4);
    const [hx, hy] = at(1);
    g.fillStyle = '#fff';
    g.beginPath();
    for (const [x, y] of [
      [-26, -8],
      [-20, 20],
      [-40, 50],
      [-6, 26],
      [16, 52],
      [16, 22],
      [52, 8],
      [58, -8],
      [30, -10],
      [50, -22],
      [10, -24],
    ])
      g.lineTo(hx + x, hy + y);
    g.fill();
    g.fillStyle = '#000';
    dot(g, hx + 12, hy + 8, 5);
  },
};

const made = {};
/** A texture where bright means the second sail color. The bottom of the canvas is the top of the sail. */
export function sailArt(name) {
  if (made[name]) return made[name];
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, N, N);
  g.fillStyle = g.strokeStyle = '#fff';
  seed = 77;
  ART[name](g);
  const t = new T.CanvasTexture(c);
  t.flipY = false;
  t.anisotropy = 2;
  return (made[name] = t);
}
