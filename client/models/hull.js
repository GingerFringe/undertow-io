// The wooden body every ship shares, and cannon barrels.
import { lerp } from '../../shared/math.js';
import { PAINT, slot } from './build.js';
import { BRASS, DARK, EMBER, FLAG, HULL, IRON, TAR, TRIM } from './palette.js';

// Half of a cross-section, from the rail down to the keel: share of the width, share of the height (or depth below 0).
const SECTION = [
    [1, 1],
    [1.045, 0.86],
    [1.06, 0.68],
    [1.04, 0.42],
    [0.98, 0.18],
    [0.9, 0],
    [0.74, -0.42],
    [0.42, -0.8],
    [0, -1],
  ],
  SHIP_PAINT = [DARK, HULL, FLAG, HULL, HULL, TAR, TAR, TAR],
  BANDS = SECTION.length - 1;

/**
 * Adds a hull to a build. size: { L, B, H, D } half length, half beam, height and depth. wood: one color for everything,
 * for wrecks and boats. Returns functions of t (0 stern, 1 bow): wide, top and deck.
 */
export function hull(b, { L, B, H, D }, { slim = false, steps = 24, wood = null } = {}) {
  const wide = t =>
      t < 0.5
        ? lerp(slim ? 0.5 : 0.74, 1, Math.sin(t * Math.PI))
        : Math.pow(Math.max(0, 1 - Math.pow((t - 0.5) / 0.5, 2.3)), 0.8),
    top = t =>
      H * (1 + 0.42 * Math.pow(Math.max(0, 0.42 - t) / 0.42, 1.6) + 0.36 * Math.pow(Math.max(0, t - 0.55) / 0.45, 2)),
    deck = t => top(t) - Math.min(0.9, H * 0.36),
    lean = (t, y) => {
      if (t > 0.72) return L * 0.26 * ((t - 0.72) / 0.28) ** 2 * (y / H);
      return t < 0.12 ? -L * 0.1 * (1 - t / 0.12) * Math.max(0, y / H) : 0;
    },
    paint = wood ? [DARK, wood, wood, wood, wood, TAR, TAR, TAR] : SHIP_PAINT,
    planks = k => (wood ? wood.clone().multiplyScalar(1.5 * k) : slot(PAINT.DECK, k)),
    ribs = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps,
        w = wide(t) * B,
        y = top(t),
        points = SECTION.map(([a, c]) => {
          const py = c > 0 ? y * c : D * c;
          return [a * w, py, lerp(-L, L, t) + lean(t, py)];
        });
      return { points, inner: points[0][0] * 0.88, y, z: points[0][2], deck: deck(t) };
    });
  const face = (side, col, ...q) => b.quad(...(side < 0 ? q.reverse() : q), col),
    at = (p, side) => [p[0] * side, p[1], p[2]];
  for (let i = 0; i < steps; i++) {
    const r = ribs[i],
      n = ribs[i + 1];
    for (const s of [-1, 1]) {
      for (let j = 0; j < BANDS; j++)
        face(s, paint[j], at(r.points[j], s), at(r.points[j + 1], s), at(n.points[j + 1], s), at(n.points[j], s));
      const in0 = r.inner * s,
        in1 = n.inner * s,
        out0 = r.points[0][0] * s * 1.05,
        out1 = n.points[0][0] * s * 1.05;
      face(s, paint[3], [in0, r.y, r.z], [in1, n.y, n.z], [in1, n.deck, n.z], [in0, r.deck, r.z]);
      face(
        -s,
        wood ? DARK : TRIM,
        [out0, r.y + 0.08, r.z],
        [out1, n.y + 0.08, n.z],
        [in1, n.y + 0.08, n.z],
        [in0, r.y + 0.08, r.z],
      );
    }
    b.quad(
      [-r.inner, r.deck, r.z],
      [-n.inner, n.deck, n.z],
      [n.inner, n.deck, n.z],
      [r.inner, r.deck, r.z],
      planks(i % 2 ? 0.9 : 1),
    );
  }
  const stern = ribs[0].points;
  for (let j = 0; j < BANDS; j++)
    b.quad(at(stern[j], -1), at(stern[j], 1), at(stern[j + 1], 1), at(stern[j + 1], -1), paint[j]);
  return { wide, top, deck };
}

/** A cannon barrel from its mount, pointing along (dx, dy, dz). */
export function barrel(b, x, y, z, dx, dy, dz, len, r, { fire = false, flare = 1.12 } = {}) {
  const at = k => [x + dx * len * k, y + dy * len * k, z + dz * len * k];
  if (fire) {
    b.rod(at(-0.1), at(0.8), r * 0.9, BRASS, r * 0.7, 10)
      .rod(at(0.78), at(1), r * 0.8, BRASS, r * 1.35, 10)
      .ball(r * 0.85, EMBER, { at: at(0.98) });
    return;
  }
  b.rod(at(-0.12), at(0.12), r * 1.25, IRON, r * 1.18, 10)
    .rod(at(0.1), at(0.9), r * 1.08, IRON, r * 0.82, 10)
    .rod(at(0.88), at(1), r * 1.12, IRON, r * flare, 10)
    .ball(r * 0.45, IRON, { at: at(-0.18) });
  if (len > 4) b.rod(at(0.4), at(0.46), r * 1.15, BRASS, r * 1.15, 10);
}
