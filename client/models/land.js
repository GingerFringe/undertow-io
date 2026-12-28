// Harbor islands and the rocks that stick out of the whirlpool.
import * as T from 'three';
import { TAU, lerp, wrap } from '../../shared/math.js';
import { Build, C } from './build.js';
import { CREAM, DARK, FLAG, LAMP, PLANK } from './palette.js';

// Rings from the seabed to the hilltop: share of the island's radius, height, and the color up to the next ring.
const RINGS = [
    [1.14, -5, '#a98250'],
    [1.05, -0.4, '#e9cd93'],
    [0.98, 1.2, '#f0d9a2'],
    [0.88, 2.4, '#93bb57'],
    [0.74, 4.4, '#6fa548'],
    [0.58, 8, '#5a9442'],
    [0.4, 13, '#7f8a62'],
    [0.2, 17, '#8b8a72'],
  ],
  AROUND = 44,
  // Houses: x, z, size, roof. Local +x faces the harbor.
  HOUSES = [
    [20, -11, 5, '#d5553a'],
    [22, 10, 6, '#3f7f9c'],
    [14, -19, 5, '#d5553a'],
    [13, 2, 7, '#d99a3a'],
    [15, 19, 5, '#7a5aa8'],
    [8, 12, 5.5, '#3f7f9c'],
  ];

const randomFrom = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** { geo, light }: light is where the lighthouse lamp is, on the map. */
export function islandModel(port) {
  const random = randomFrom(port.i * 91 + 7),
    b = new Build(),
    front = port.a + Math.PI, // toward the harbor
    cos = Math.cos(front),
    sin = Math.sin(front),
    place = (x, z) => [cos * x - sin * z, sin * x + cos * z],
    put = (w, h, d, col, x, y, z) => {
      const [px, pz] = place(x, z);
      b.box(w, h, d, col, { at: [px, y, pz], rot: [0, -front, 0] });
    };
  hills(b, port, random);
  jetty(b, place, put, random);
  HOUSES.forEach((h, i) => house(b, h, i, place, put, front));
  const light = lighthouse(b, place(4, -15));
  for (let i = 0; i < 16; i++) palm(b, port, front, random);
  return { geo: b.done(0.8), light: [port.ix + light[0], light[1], port.iz + light[2]] };
}

function hills(b, port, random) {
  const bumps = Array.from({ length: 6 }, () => [random() * 9, 0.02 + random() * 0.05]);
  const rows = RINGS.map(([share, y], i) =>
    Array.from({ length: AROUND }, (_, j) => {
      const a = (j / AROUND) * TAU,
        low = 0.5 + 0.5 * Math.cos(a - port.a - Math.PI), // the harbor side slopes gently
        r = port.ir * share * bumps.reduce((s, [phase, size], k) => s + Math.sin(a * (k + 2) + phase) * size, 1),
        hill = i > 3 ? Math.sin(a * 5 + i * 2) * 0.5 + random() * 0.5 : 0;
      return [Math.cos(a) * r, y * (i > 3 ? lerp(1.12, 0.32, low) : 1) + hill, Math.sin(a) * r];
    }),
  );
  for (let i = 0; i < RINGS.length - 1; i++)
    for (let j = 0; j < AROUND; j++) {
      const k = (j + 1) % AROUND;
      b.quad(
        rows[i][j],
        rows[i + 1][j],
        rows[i + 1][k],
        rows[i][k],
        C(RINGS[i][2]).multiplyScalar(0.95 + random() * 0.1),
      );
    }
  const last = rows.at(-1),
    peak = last.reduce((s, q) => s + q[1], 0) / AROUND;
  for (let j = 0; j < AROUND; j++) b.tri(last[j], [0, peak + 1.2, 0], last[(j + 1) % AROUND], C(RINGS.at(-1)[2]));
}

function jetty(b, place, put, random) {
  for (let x = 28; x < 50; x += 2.1) put(1.9, 0.45, 6, PLANK.clone().multiplyScalar(0.9 + random() * 0.15), x, 2.7, 0);
  for (const s of [-1, 1]) {
    for (let x = 30; x < 52; x += 6) {
      const [px, pz] = place(x, s * 2.8);
      b.cyl(0.42, 0.42, 9, 12, DARK, { at: [px, 0, pz] });
    }
    const [px, pz] = place(49, s * 2.8);
    b.ball(0.42, LAMP, { at: [px, 5.2, pz] });
    put(0.2, 9, 0.2, DARK, 26, 6, s * 5);
    put(0.15, 3, 3.6, FLAG, 26, 9, s * 6.9);
  }
}

function house(b, [x, z, s, roof], i, place, put, front) {
  const y = 3.4 + Math.max(0, 22 - x) * 0.45,
    [px, pz] = place(x, z);
  put(s, s * 0.95, s * 1.1, C(i % 2 ? '#f7ead0' : '#ecd0a8'), x, y + s * 0.35, z);
  put(s * 1.04, s * 0.12, s * 1.14, DARK, x, y + s * 0.84, z);
  b.cone(s * 0.96, s * 0.82, 4, C(roof), { at: [px, y + s * 1.28, pz], rot: [0, -front + Math.PI / 4, 0] });
  put(s * 0.16, s * 0.6, s * 0.16, C('#8d6a58'), x - s * 0.2, y + s * 1.35, z + s * 0.2);
  for (const o of [-0.25, 0.25]) put(0.15, 1.1, 0.8, LAMP, x + s / 2, y + s * 0.42, z + o * s);
}

function lighthouse(b, [x, z]) {
  const y = 8.5;
  for (let i = 0; i < 5; i++)
    b.cyl(2.5 - i * 0.24, 2.74 - i * 0.24, 4.4, 22, i % 2 ? FLAG : CREAM, { at: [x, y + i * 4.4, z] });
  b.cyl(2.3, 2, 0.5, 22, DARK, { at: [x, y + 20.4, z] })
    .cyl(1.1, 1.1, 2.2, 14, LAMP, { at: [x, y + 21.8, z] })
    .cone(1.9, 1.8, 18, C('#b8412c'), { at: [x, y + 23.8, z] });
  return [x, y + 21.8, z];
}

function palm(b, port, front, random) {
  const a = front + (random() - 0.5) * 5.4,
    r = port.ir * (0.72 + random() * 0.2);
  if (Math.abs(wrap(a - front)) < 0.5) return; // keep the harbor clear
  const cos = Math.cos(a),
    sin = Math.sin(a),
    tall = 6 + random() * 4,
    lean = random() * 4.8;
  let top = [cos * r, 2, sin * r];
  for (let s = 1; s <= 6; s++) {
    const k = s / 6,
      next = [cos * (r + lean * k * k), 2 + tall * k, sin * (r + lean * k * k)];
    b.rod(top, next, 0.44 - s * 0.03, C('#94714b'), 0.4 - s * 0.03, 7);
    top = next;
  }
  for (let f = 0; f < 8; f++) {
    const g = (f / 8) * TAU + random(),
      len = 4 + random(),
      dx = Math.cos(g),
      dz = Math.sin(g),
      leaf = C(f % 2 ? '#3f8a3c' : '#5aa345'),
      at = (k, side) => {
        const w = Math.sin(k * 2.7 + 0.25) * 0.8 * side;
        return [
          top[0] + dx * len * k - dz * w,
          top[1] + Math.sin(k * 2.5) * 0.9 - k * k * 2.6 - Math.abs(side) * 0.3,
          top[2] + dz * len * k + dx * w,
        ];
      };
    for (let k = 0; k < 5; k++)
      for (const s of [-1, 1]) b.quad(at(k / 5, 0), at((k + 1) / 5, 0), at((k + 1) / 5, s), at(k / 5, s), leaf);
  }
  for (let c = 0; c < 3; c++)
    b.ball(0.3, C('#5b3d24'), {
      at: [top[0] + Math.cos(c * 2.1) * 0.4, top[1] - 0.25, top[2] + Math.sin(c * 2.1) * 0.4],
    });
}

export function rockModel(rock) {
  const b = new Build();
  for (let k = 0; k < 4; k++) {
    const size = k ? 0.5 : 1,
      a = rock.seed * 2.1 + k * 2.2,
      g = new T.IcosahedronGeometry(1, 3),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        n =
          1 +
          0.17 * Math.sin(x * 4.1 + rock.seed * 3) * Math.cos(z * 3.6 + y * 2.4 + k) +
          0.05 * Math.sin(y * 13 + x * 5 + rock.seed);
      p.setXYZ(i, x * n, y * n, z * n);
    }
    b.add(g, C(k % 2 ? '#857b6f' : '#726a64'), {
      at: k ? [Math.cos(a) * rock.r * 0.65, -1, Math.sin(a) * rock.r * 0.65] : [0, 2, 0],
      scale: [rock.r * 0.8 * size, rock.r * (k ? 0.75 : 1.65), rock.r * 0.8 * size],
      rot: [0.1 * k, a, 0.12],
    });
  }
  return b.done(0.7);
}
