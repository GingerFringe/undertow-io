// The shape of the water and how it moves.
import { smooth } from '../math.js';
import { WORLD } from '../rules.js';

export const WAVES = [
  [0.046, 0.019, 0.85, 0.8],
  [-0.028, 0.055, 1.1, 0.5],
  [0.085, -0.047, 1.45, 0.28],
  [-0.11, -0.078, 1.85, 0.14],
];
export const BOWL = 50;
export const THROAT = 62;

/** Height of the water: a wide gentle bowl with a steep throat. The water shader uses the same formula. */
export function height(x, z, t, surge) {
  const r2 = x * x + z * z,
    r = Math.sqrt(r2),
    w = 46 + 9 * surge,
    calm = 0.2 + 0.8 * smooth(60, 230, r);
  let y = -BOWL * (1 - smooth(0, WORLD.bowl, r)) - (THROAT + 14 * surge) / (1 + r2 / (w * w));
  for (let i = 0; i < 4; i++) {
    const a = WAVES[i];
    y += calm * a[3] * Math.sin(a[0] * x + a[1] * z + a[2] * t);
  }
  return y;
}

/** How fast the water circles at a distance from the middle. */
export const swirl = (r, surge) =>
  (r > WORLD.bowl ? 3.6 * Math.max(0.25, 1 - (r - WORLD.bowl) / 90) : 15 * Math.pow(130 / Math.max(r, 30), 0.95)) *
  (1 + 0.25 * surge);

/** How hard the water pulls inward. Mild until about r = 170, then it climbs very fast. */
export const suck = (r, surge) => {
  r = Math.max(r, 40);
  const edge = r > WORLD.bowl ? Math.max(0.1, 1 - (r - WORLD.bowl) / 70) : 1;
  return (2.6 * Math.pow(200 / r, 0.9) * edge + 22 * Math.pow(119 / r, 4.2)) * (1 + 0.4 * surge);
};

// Powers are slow and every ship, shot and barrel asks for the current, so the two curves are looked up from a table.
const STEP = 2,
  N = 420,
  SWIRL = Float64Array.from({ length: N + 2 }, (_, i) => swirl(i * STEP, 0)),
  SUCK = Float64Array.from({ length: N + 2 }, (_, i) => suck(i * STEP, 0));

/** The current at a point: sideways (tx, tz) and inward (rx, rz). Writes into "out". */
export function current(x, z, surge, out) {
  const r = Math.sqrt(x * x + z * z) || 1,
    at = Math.min(r / STEP, N),
    i = at | 0,
    f = at - i,
    round = (SWIRL[i] + (SWIRL[i + 1] - SWIRL[i]) * f) * (1 + 0.25 * surge),
    inward = (SUCK[i] + (SUCK[i + 1] - SUCK[i]) * f) * (1 + 0.4 * surge);
  out.tx = (-z / r) * round;
  out.tz = (x / r) * round;
  out.rx = (-x / r) * inward;
  out.rz = (-z / r) * inward;
  out.r = r;
  out.inward = inward;
  return out;
}
