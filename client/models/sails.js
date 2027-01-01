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

/** The bottom of the canvas is the top of the sail. This turns it around for pictures that have an up and a down. */
const upright = g => {
  g.translate(0, N);
  g.scale(1, -1);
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
  laurel(g) {
    // A trophy in a wreath, drawn upright
    upright(g);
    for (const side of [-1, 1]) {
      const at = t => {
        const a = 0.42 + t * 2.15;
        return [128 + side * Math.sin(a) * 96, 130 + Math.cos(a) * 96, side * (Math.PI - a) - side * Math.PI];
      };
      g.lineWidth = 5;
      g.beginPath();
      for (let t = 0; t <= 1; t += 0.1) g.lineTo(...at(t).slice(0, 2));
      g.stroke();
      for (let i = 0; i < 7; i++)
        for (const out of [-1, 1]) {
          const [x, y, turn] = at(0.03 + i * 0.145);
          g.save();
          g.translate(x, y);
          g.rotate(turn + out * 0.72);
          g.beginPath();
          g.moveTo(0, 2);
          g.quadraticCurveTo(13, -16, 0, -37);
          g.quadraticCurveTo(-13, -16, 0, 2);
          g.fill();
          g.restore();
        }
    }
    g.fillStyle = '#fff';
    g.beginPath(); // the cup
    g.moveTo(88, 78);
    g.lineTo(168, 78);
    g.bezierCurveTo(168, 122, 154, 146, 136, 152);
    g.lineTo(136, 172);
    g.lineTo(158, 182);
    g.lineTo(158, 194);
    g.lineTo(98, 194);
    g.lineTo(98, 182);
    g.lineTo(120, 172);
    g.lineTo(120, 152);
    g.bezierCurveTo(102, 146, 88, 122, 88, 78);
    g.fill();
    g.lineWidth = 7;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(128 + side * 38, 90);
      g.bezierCurveTo(128 + side * 66, 86, 128 + side * 62, 126, 128 + side * 30, 130);
      g.stroke();
    }
    g.fillStyle = '#000';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU,
        r = i % 2 ? 8 : 20;
      g.lineTo(128 + Math.sin(a) * r, 112 - Math.cos(a) * r);
    }
    g.fill();
    g.fillRect(92, 84, 72, 4);
  },
  tiger(g) {
    // Its face, drawn upright. Everything dark is a stripe.
    upright(g);
    g.fillRect(0, 0, N, N);
    g.fillStyle = '#000';
    const stripe = (x, y, x2, y2, bend, wide) => {
      const [nx, ny] = [-(y2 - y), x2 - x].map(n => n / Math.hypot(x2 - x, y2 - y)),
        [mx, my] = [(x + x2) / 2 + nx * bend, (y + y2) / 2 + ny * bend];
      g.beginPath();
      g.moveTo(x - nx * wide, y - ny * wide);
      g.quadraticCurveTo(mx - nx * wide * 0.7, my - ny * wide * 0.7, x2, y2);
      g.quadraticCurveTo(mx + nx * wide * 0.7, my + ny * wide * 0.7, x + nx * wide, y + ny * wide);
      g.fill();
    };
    for (const side of [-1, 1]) {
      const X = x => 128 + side * x;
      stripe(X(128), 20, X(40), 46, side * 10, 13);
      stripe(X(128), 62, X(66), 76, side * 8, 12);
      stripe(X(128), 142, X(76), 132, side * -6, 11);
      stripe(X(128), 180, X(66), 164, side * -10, 12);
      stripe(X(128), 222, X(54), 194, side * -14, 13);
      stripe(X(36), 0, X(16), 46, side * -4, 11);
      stripe(X(0), 66, X(26), 52, side * -5, 7);
      stripe(X(0), 88, X(20), 76, side * -4, 6);
      g.fillStyle = '#000'; // the eye
      g.beginPath();
      g.moveTo(X(22), 120);
      g.quadraticCurveTo(X(44), 84, X(78), 92);
      g.quadraticCurveTo(X(66), 126, X(22), 120);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(X(32), 116);
      g.quadraticCurveTo(X(48), 94, X(70), 97);
      g.quadraticCurveTo(X(60), 119, X(32), 116);
      g.fill();
      g.fillStyle = '#000';
      g.beginPath();
      g.ellipse(X(51), 107, 4.5, 11, 0, 0, TAU);
      g.fill();
      g.lineWidth = 6; // the mouth
      g.strokeStyle = '#000';
      g.beginPath();
      g.moveTo(128, 176);
      g.quadraticCurveTo(X(4), 200, X(34), 196);
      g.stroke();
      for (const [x, y] of [
        [20, 180],
        [32, 174],
        [34, 186],
      ])
        dot(g, X(x), y, 2.6);
    }
    g.beginPath(); // the nose
    g.moveTo(104, 148);
    g.quadraticCurveTo(128, 140, 152, 148);
    g.quadraticCurveTo(146, 168, 128, 176);
    g.quadraticCurveTo(110, 168, 104, 148);
    g.fill();
  },
  checks(g) {
    // The flag at the finish, in the wind
    const S = 32,
      up = (x, y) => y + Math.sin(x / 34) * 9;
    for (let i = 0; i < 8; i++)
      for (let k = -1; k < 9; k++) {
        if ((i + k) & 1) continue;
        const fold = Math.cos((i * S + S / 2) / 34),
          shade = Math.round(222 + fold * 33);
        g.fillStyle = `rgb(${shade} ${shade} ${shade})`;
        g.beginPath();
        for (let x = 0; x <= S; x += 8) g.lineTo(i * S + x, up(i * S + x, k * S));
        for (let x = S; x >= 0; x -= 8) g.lineTo(i * S + x, up(i * S + x, (k + 1) * S));
        g.fill();
      }
  },
  seeds(g) {
    // Melon seeds in loose rows
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 5; x++) {
        g.save();
        g.translate(28 + x * 52 + (y % 2) * 26 + random() * 8, 26 + y * 52 + random() * 8);
        g.rotate((random() - 0.5) * 0.7);
        g.beginPath();
        g.moveTo(0, 15);
        g.bezierCurveTo(13, 2, 9, -12, 0, -12);
        g.bezierCurveTo(-9, -12, -13, 2, 0, 15);
        g.fill();
        g.restore();
      }
  },
  jaws(g) {
    // A wide open mouth, drawn upright
    upright(g);
    g.fillStyle = '#6e6e6e';
    g.fillRect(0, 0, N, N);
    g.fillStyle = '#c9c9c9';
    g.beginPath();
    g.ellipse(128, 214, 120, 96, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#000';
    g.beginPath();
    g.moveTo(22, 128);
    g.quadraticCurveTo(128, 22, 234, 128);
    g.quadraticCurveTo(128, 262, 22, 128);
    g.fill();
    g.fillStyle = '#fff';
    for (const [top, bend, size] of [
      [true, -106, 34],
      [false, 134, 30],
    ])
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.5) / 9,
          x = 22 + t * 212,
          y = 128 + 2 * t * (1 - t) * bend,
          w = 12,
          h = size * (0.55 + 0.9 * t * (1 - t) * 2);
        g.beginPath();
        g.moveTo(x - w, y + (top ? -3 : 3) + Math.abs(t - 0.5) * (top ? 12 : -12) * Math.sign(0.5 - t) * -1);
        g.lineTo(x + w, y + (top ? -3 : 3) + Math.abs(t - 0.5) * (top ? 12 : -12) * Math.sign(0.5 - t));
        g.lineTo(x, y + (top ? h : -h));
        g.fill();
      }
    g.fillStyle = '#000';
    for (const x of [58, 198]) dot(g, x, 48, 12);
    g.fillStyle = '#fff';
    for (const x of [62, 202]) dot(g, x, 44, 4);
  },
  wave(g) {
    // One big curling wave, drawn upright, in three shades
    upright(g);
    g.fillStyle = '#4a4a4a';
    dot(g, 190, 62, 26);
    const body = (shade, dy) => {
      g.fillStyle = shade;
      g.beginPath();
      g.moveTo(-10, 150 + dy);
      g.bezierCurveTo(10, 60 + dy, 90, 20 + dy, 158, 58 + dy);
      g.bezierCurveTo(196, 82 + dy, 190, 128 + dy, 158, 126 + dy);
      g.bezierCurveTo(176, 104 + dy, 150, 84 + dy, 126, 96 + dy);
      g.bezierCurveTo(88, 116 + dy, 104, 190 + dy, 266, 196 + dy);
      g.lineTo(266, 270);
      g.lineTo(-10, 270);
      g.fill();
    };
    body('#fff', 0);
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = i % 2 ? '#7a7a7a' : '#1a1a1a';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(6 + i * 20, 176 + i * 12);
      g.bezierCurveTo(20 + i * 18, 110 + i * 8, 56 + i * 12, 82 + i * 9, 92 + i * 4, 84 + i * 12);
      g.stroke();
    }
    // Foam along the crest, like small claws
    g.fillStyle = '#000';
    for (let i = 0; i < 11; i++) {
      const t = i / 10,
        a = -2.5 + t * 3.7;
      dot(g, 128 + Math.cos(a) * 56 + 4, 92 + Math.sin(a) * 44, 11 - Math.abs(t - 0.5) * 6);
    }
    g.strokeStyle = '#000';
    for (const y of [214, 236])
      for (let x = -20; x < N; x += 44) {
        g.lineWidth = 6;
        g.beginPath();
        g.arc(x + (y % 4) * 11, y + 14, 22, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
      }
  },
  pixels(g) {
    // A skull from an old arcade game, and two rows of little invaders
    upright(g);
    const draw = (rows, x, y, s) =>
      rows.forEach((row, j) =>
        [...row].forEach((c, i) => c === '#' && g.fillRect(x + i * s, y + j * s, s + 0.5, s + 0.5)),
      );
    draw(
      [
        '..#######..',
        '.#########.',
        '###########',
        '#...###...#',
        '#...###...#',
        '#...###...#',
        '#####.#####',
        '.###...###.',
        '..#######..',
        '..#.#.#.#..',
        '..#.#.#.#..',
      ],
      62,
      74,
      12,
    );
    const invader = ['..#..#..', '.######.', '##.##.##', '########', '#.#..#.#', '..#..#..'];
    for (let i = 0; i < 4; i++) {
      draw(invader, 18 + i * 58, 20, 5.5);
      draw(invader, 18 + i * 58, 220, 5.5);
    }
  },
  gears(g) {
    const gear = (x, y, r, teeth, turn, shade) => {
      g.fillStyle = shade;
      g.beginPath();
      for (let i = 0; i < teeth * 4; i++) {
        const a = turn + ((i + 0.5) / (teeth * 4)) * TAU,
          q = i % 4 < 2 ? r : r * 0.8;
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.fill();
      g.fillStyle = '#000';
      for (let i = 0; i < 5; i++) {
        const a = turn + (i / 5) * TAU;
        dot(g, x + Math.cos(a) * r * 0.46, y + Math.sin(a) * r * 0.46, r * 0.17);
      }
      dot(g, x, y, r * 0.15);
    };
    gear(98, 106, 76, 14, 0, '#fff');
    gear(196, 188, 52, 10, 0.2, '#b8b8b8');
    gear(212, 62, 36, 8, 0.1, '#8c8c8c');
    gear(56, 218, 40, 8, 0.3, '#b8b8b8');
  },
  web(g) {
    // A web from the middle, and its owner hanging in it
    const spokes = 12,
      at = (i, r) => [128 + Math.cos((i / spokes) * TAU) * r, 136 + Math.sin((i / spokes) * TAU) * r];
    for (let i = 0; i < spokes; i++) line(g, [[128, 136], at(i, 190)], 3);
    for (let r = 26, k = 0; r < 190; r += 20 + k * 3, k++) {
      g.lineWidth = 3.4;
      g.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const [x, y] = at(i, r),
          [mx, my] = at(i - 0.5, r * 0.84);
        if (i) g.quadraticCurveTo(mx, my, x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = '#000';
    dot(g, 128, 130, 46);
    g.fillStyle = '#fff';
    g.lineCap = 'round';
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const up = (i - 1.5) * 24;
        line(
          g,
          [
            [128 + side * 10, 138 + up * 0.25],
            [128 + side * 42, 138 + up * 0.9 + 10],
            [128 + side * 56, 138 + up * 1.7 - 12],
          ],
          6,
        );
      }
    g.beginPath();
    g.ellipse(128, 118, 21, 27, 0, 0, TAU);
    g.fill();
    dot(g, 128, 154, 13);
    g.fillStyle = '#000'; // the hourglass
    g.beginPath();
    g.moveTo(118, 104);
    g.lineTo(138, 104);
    g.lineTo(118, 132);
    g.lineTo(138, 132);
    g.fill();
  },
  lava(g) {
    // Big dark plates of crust with thin bright cracks, and a few pools of glow
    const spots = [];
    for (let y = -1; y < 5; y++)
      for (let x = -1; x < 5; x++) spots.push([x * 66 + random() * 52, y * 66 + random() * 52]);
    const picture = g.getImageData(0, 0, N, N);
    for (let i = 0; i < N * N; i++) {
      const px = i % N,
        py = (i / N) | 0,
        x = px + Math.sin(py * 0.09) * 7 + Math.sin(py * 0.31 + px * 0.05) * 2.5,
        y = py + Math.sin(px * 0.08 + 1) * 7 + Math.sin(px * 0.27) * 2.5;
      let a = 1e9,
        b = 1e9;
      for (const [sx, sy] of spots) {
        const d = Math.hypot(x - sx, y - sy);
        if (d < a) {
          b = a;
          a = d;
        } else if (d < b) b = d;
      }
      const wide = 3 + 5 * Math.max(0, Math.sin(px * 0.021 + 0.6) * Math.sin(py * 0.024 + 0.4)),
        edge = b - a,
        v = edge < wide ? 255 : 120 * Math.exp((wide - edge) / 5) + 26 * Math.exp((wide - edge) / 22);
      picture.data.fill(v, i * 4, i * 4 + 3);
    }
    g.putImageData(picture, 0, 0);
  },
  aurora(g) {
    // Curtains of light over dark pines, drawn upright
    upright(g);
    for (let i = 0; i < 46; i++) dot(g, random() * N, random() * 150, 0.8 + random() * 1.8);
    for (const [y, tall, shade, shift] of [
      [92, 84, 150, 0],
      [134, 96, 235, 2.1],
      [176, 70, 120, 4.4],
    ])
      for (let x = 0; x < N; x += 2) {
        const foot = y + Math.sin(x * 0.026 + shift) * 20 + Math.sin(x * 0.061 + shift) * 7,
          high = tall * (0.65 + 0.35 * Math.sin(x * 0.19 + shift * 3) * Math.sin(x * 0.047)),
          fade = g.createLinearGradient(0, foot - high, 0, foot);
        fade.addColorStop(0, `rgba(${shade},${shade},${shade},0)`);
        fade.addColorStop(0.85, `rgba(${shade},${shade},${shade},.95)`);
        fade.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
        g.fillStyle = fade;
        g.fillRect(x, foot - high, 2.2, high);
      }
    g.fillStyle = '#000';
    for (let x = -6; x < N; x += 19) {
      const h = 34 + random() * 34;
      g.beginPath();
      g.moveTo(x - 4, N);
      g.lineTo(x + 11, N - h);
      g.lineTo(x + 26, N);
      g.fill();
    }
  },
  planets(g) {
    upright(g);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = random() < 0.3 ? '#fff' : '#8a8a8a';
      dot(g, random() * N, random() * N, 0.8 + random() * 2);
    }
    // The big one with a ring
    const ball = (x, y, r, light, dark) => {
      const f = g.createRadialGradient(x - r * 0.45, y - r * 0.45, r * 0.1, x, y, r * 1.05);
      f.addColorStop(0, light);
      f.addColorStop(1, dark);
      g.fillStyle = f;
      dot(g, x, y, r);
    };
    const ring = (from, to) => {
      g.save();
      g.translate(122, 134);
      g.rotate(-0.35);
      g.scale(1, 0.3);
      for (const [r, w, c] of [
        [88, 9, '#fff'],
        [101, 5, '#9c9c9c'],
      ]) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, r, from, to);
        g.stroke();
      }
      g.restore();
    };
    ring(Math.PI, TAU);
    ball(122, 134, 56, '#ffffff', '#3c3c3c');
    ring(0, Math.PI);
    ball(206, 52, 21, '#dddddd', '#222222');
    ball(44, 214, 15, '#bbbbbb', '#1c1c1c');
    // A comet
    const tail = g.createLinearGradient(40, 40, 104, 62);
    tail.addColorStop(0, '#fff');
    tail.addColorStop(1, '#0000');
    g.fillStyle = tail;
    g.beginPath();
    g.moveTo(38, 34);
    g.lineTo(108, 64);
    g.lineTo(36, 46);
    g.fill();
    g.fillStyle = '#fff';
    dot(g, 38, 40, 8);
  },
  gems(g) {
    // A cluster of crystals, growing up from below
    upright(g);
    const crystal = (x, y, w, h, lean) => {
      g.save();
      g.translate(x, y);
      g.rotate(lean);
      const face = (shade, ...points) => {
        g.fillStyle = shade;
        g.beginPath();
        for (const [px, py] of points) g.lineTo(px * w, -py * h);
        g.fill();
      };
      face('#9a9a9a', [-1, 0], [-1, 0.72], [-0.25, 0.78], [-0.25, 0]);
      face('#e8e8e8', [-0.25, 0], [-0.25, 0.78], [0.5, 0.74], [0.5, 0]);
      face('#5a5a5a', [0.5, 0], [0.5, 0.74], [1, 0.68], [1, 0]);
      face('#fff', [-1, 0.72], [0, 1], [-0.25, 0.78]);
      face('#c4c4c4', [-0.25, 0.78], [0, 1], [0.5, 0.74]);
      face('#7c7c7c', [0.5, 0.74], [0, 1], [1, 0.68]);
      g.restore();
    };
    crystal(64, 214, 18, 104, -0.5);
    crystal(194, 214, 18, 110, 0.5);
    crystal(92, 218, 22, 146, -0.22);
    crystal(166, 218, 22, 138, 0.24);
    crystal(128, 222, 28, 184, 0);
    crystal(44, 226, 13, 62, -0.8);
    crystal(214, 226, 13, 62, 0.8);
    g.fillStyle = '#fff';
    for (const [x, y, r] of [
      [46, 70, 15],
      [212, 58, 18],
      [196, 22, 9],
      [72, 26, 10],
    ]) {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU,
          q = i % 2 ? r * 0.24 : r;
        g.lineTo(x + Math.sin(a) * q, y + Math.cos(a) * q);
      }
      g.fill();
    }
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
