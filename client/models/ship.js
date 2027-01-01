// Builds the model of any ship from its entry in shared/ships.js, so guns sit exactly where shots come from.
import * as T from 'three';
import { TAU, lerp } from '../../shared/math.js';
import { SHIPS } from '../../shared/ships.js';
import { Build, C, PAINT, slot } from './build.js';
import { barrel, hull } from './hull.js';
import {
  BRASS,
  CREAM,
  DARK,
  DECK,
  EMBER,
  FLAG,
  GHOST,
  HULL,
  IRON,
  LAMP,
  RED_LAMP,
  ROPE,
  STEEL,
  TAR,
  TRIM,
  WHITE,
  WOOD,
} from './palette.js';

const made = {},
  SIDES = [-1, 1];

/** Whether that is quick, because it was built before. */
export const isBuilt = kind => kind in made;

/** { geo, turret, ty, tz }: turret is a second model that turns on its own, at that spot. */
export function shipModel(kind) {
  if (made[kind]) return made[kind];
  const S = SHIPS[kind],
    look = S.look,
    tier = S.tier,
    b = new Build(),
    L = S.len,
    B = S.wid,
    H = (kind === 'rowboat' ? 1.5 : 2 + tier * 0.45) * (look.slim ? 0.88 : 1) * (look.gallery ? 1.3 : 1),
    m = { kind, S, look, tier, b, L, B, H, turret: null, ty: 0, tz: 0 };
  Object.assign(m, hull(b, { L, B, H, D: 1 + tier * 0.4 }, { slim: look.slim }));
  m.glow = look.ghost ? GHOST : LAMP;
  if (look.cabin) cabin(m);
  else benches(m);
  for (const g of S.guns) GUNS[g.at](m, g);
  if (look.beak) beak(m, look.beak);
  if (look.iron) ironPlates(m);
  if (look.spikes) spikes(m, look.spikes);
  if (look.dragon) dragon(m);
  if (look.crates) crates(m);
  if (S.role === 'mine') minePile(m);
  if (S.role === 'skiff') hangingBoats(m);
  if (S.ability === 'harpoon') harpoon(m);
  rig(m);
  return (made[kind] = { geo: b.done(), turret: m.turret && m.turret.done(), ty: m.ty, tz: m.tz });
}

/* ---------- Hull details ---------- */

function cabin({ b, look, tier, L, B, wide, deck, glow }) {
  const h = [0, 1.25, 2.5, 3.5][look.cabin] * (tier > 2 ? 1.1 : 1),
    w = wide(0.12) * B * 1.5,
    l = L * 0.4,
    y = deck(0.12),
    floors = look.gallery ? look.gallery : 1,
    panes = Math.max(2, Math.round(w / 1.35));
  b.box(w, h, l, HULL, { at: [0, y + h / 2, -L * 0.75] }).box(w * 1.12, 0.26, l * 1.1, DARK, {
    at: [0, y + h + 0.1, -L * 0.75],
  });
  for (const s of SIDES) {
    b.rod([s * w * 0.54, y + h + 0.75, -L * 0.95], [s * w * 0.54, y + h + 0.75, -L * 0.56], 0.08, TRIM);
    for (const q of [0.66, 0.84]) b.box(0.12, 0.6, 0.7, glow, { at: [(s * w) / 2, y + h * 0.6, -L * q] });
  }
  for (let i = 0; i < panes; i++)
    for (let f = 0; f < floors; f++)
      b.box(0.6, 0.7, 0.12, glow, {
        at: [(i - (panes - 1) / 2) * 1.2, y + 0.75 + f * 1.35 - (look.gallery ? 0.6 : 0), -L * 1.1 - 0.12],
      });
  b.rod([0, y + h, -L * 0.98], [0, y + h + 1.3, -L * 0.98], 0.05, IRON)
    .ball(0.32, glow, { at: [0, y + h + 1.55, -L * 0.98] })
    .cone(0.36, 0.3, 8, BRASS, { at: [0, y + h + 1.95, -L * 0.98] })
    .add(new T.TorusGeometry(0.66, 0.08, 8, 18), DARK, { at: [0, y + 0.95, -L * 0.45] }); // wheel
}

function benches({ b, tier, L, B, H, top, glow }) {
  b.box(B * 1.4, 0.16, 0.7, DARK, { at: [0, H * 0.8, -L * 0.35] });
  if (!tier) b.box(B * 1.5, 0.16, 0.7, DARK, { at: [0, H * 0.8, L * 0.32] });
  b.ball(0.24, glow, { at: [0, top(0) + 0.6, -L * 0.93] }).rod(
    [0, top(0) - 0.2, -L * 0.93],
    [0, top(0) + 0.45, -L * 0.93],
    0.05,
    IRON,
  );
}

/* ---------- Guns ---------- */

const bore = (m, g) => 0.24 * Math.sqrt(g.size) + 0.06 * m.tier,
  spread = (i, n) => (n > 1 ? i / (n - 1) - 0.5 : 0);

const GUNS = {
  side(m, g) {
    const { b, L, B, H, wide, top } = m,
      r = bore(m, g),
      fire = g.kind === 'fire',
      big = g.size > 2,
      ports = H > 2.8 && !big, // below deck, behind gun ports
      len = (1.2 + g.range / 90) * (big ? 1.7 : 1);
    for (let i = 0; i < g.n; i++)
      for (const s of SIDES) {
        const z = spread(i, g.n) * L * 1.15,
          t = (z / L + 1) / 2,
          w = wide(t) * B,
          y = ports ? top(t) * 0.56 : top(t) + (big ? 0.45 : 0.15);
        barrel(b, s * (w - (H > 2.8 ? -0.05 : 0.5)), y, z, s, 0.03, 0, len, r, { fire });
        if (ports) b.box(0.14, r * 3.6, r * 3.9, TAR, { at: [s * w * 1.05, y, z] });
        else b.box(1.1, r * 1.6, r * 2.6, DARK, { at: [s * (w - 0.7), y - r * 1.3, z] });
      }
  },
  bow(m, g) {
    const { b, L, B, look, top } = m,
      r = bore(m, g),
      y = top(0.93) + 0.35,
      z = L * 0.5,
      len = Math.min(L * 1.05, 2.2 + g.range / 34) * (g.kind === 'fire' ? 0.6 : 1);
    if (look.dragon) return; // the dragon's mouth is the gun
    if (g.burst) barrel(b, 0, y, z, 0, 0.04, 1, L * 0.62, r * 3, { flare: 2 });
    else
      for (let i = 0; i < g.n; i++) {
        const ring = g.n > 3,
          a = (i / g.n) * TAU,
          x = ring ? Math.cos(a) * r * 2.1 : spread(i, g.n) * B * 0.95;
        barrel(b, x, y + (ring ? Math.sin(a) * r * 2.1 + 0.3 : 0), z, 0, 0.03, 1, len, r * 1.05);
      }
    b.cyl(0.7, 0.95, 1, 12, DARK, { at: [0, y - 0.7, z + 0.2] });
  },
  stern(m, g) {
    if (g.kind !== 'ball') return;
    const { b, L, B, top } = m;
    for (let i = 0; i < g.n; i++)
      barrel(b, spread(i, g.n) * B * 0.95, top(0) + 0.3, -L * 0.86, 0, 0.03, -1, 1.6 + g.range / 70, bore(m, g));
  },
  top(m, g) {
    if (g.kind === 'skiff') return;
    const { b, L, B, look, tier, deck } = m,
      q = (m.turret = new Build());
    m.tz = L * 0.1;
    m.ty = deck(0.55);
    b.cyl(B * 0.62, B * 0.72, 0.7, 20, DARK, { at: [0, m.ty + 0.35, m.tz] }).cyl(B * 0.64, B * 0.64, 0.14, 20, BRASS, {
      at: [0, m.ty + 0.72, m.tz],
    });
    q.ball(B * 0.44, look.iron ? STEEL : IRON, { at: [0, 0.35, 0], scale: [1, 0.75, 1] }).box(
      B * 0.95,
      0.5,
      B * 0.3,
      DARK,
      { at: [0, 0.35, 0] },
    );
    const n = g.alt ? Math.max(2, g.n + 1) : g.n,
      shell = g.kind === 'shell';
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      if (shell) barrel(q, k * B * 0.42, 0.7, 0, 0, 0.62, 0.78, 2.6 + tier * 0.2, n > 1 ? 0.45 : 0.7);
      else barrel(q, k * 0.62, 0.75, B * 0.1, 0, 0.05, 1, 3 + tier * 0.35, 0.2 + tier * 0.035);
    }
    m.ty += 0.8;
  },
};

/* ---------- Extras that tell the ships apart ---------- */

function beak({ b, L }, k) {
  const rot = [Math.PI / 2, 0, 0];
  b.cone(0.62 * k, 4 * k, 14, STEEL, { at: [0, 0.6, L * 1.05 + 1.5 * k], rot }).cyl(0.75 * k, 0.75 * k, 0.4, 14, IRON, {
    at: [0, 0.6, L * 1.05 - 0.2],
    rot,
  });
}

function ironPlates({ b, L, B, H, wide }) {
  const PALE = C('#626b75');
  for (const s of SIDES)
    for (let i = 0; i < 7; i++) {
      const t = 0.14 + i * 0.115,
        w = wide(t) * B * 1.085;
      b.box(0.16, H * 0.46, L * 0.2, i % 2 ? STEEL : PALE, {
        at: [s * w, H * 0.5, (t * 2 - 1) * L],
        rot: [0, s * (t > 0.6 ? -(t - 0.6) * 1.5 : 0), 0],
      });
      for (const q of [-0.07, 0.07]) b.ball(0.11, BRASS, { at: [s * (w + 0.1), H * 0.62, (t * 2 - 1 + q) * L] });
    }
}

function spikes({ b, L, B, H, wide, deck }, k) {
  for (const s of SIDES)
    for (let i = 0; i < 6; i++) {
      const t = 0.12 + i * 0.135;
      b.cone(0.36 * k, 1.9 * k, 10, STEEL, {
        at: [s * (wide(t) * B + 0.8 * k), H * 0.42, (t * 2 - 1) * L],
        rot: [0, 0, (-s * Math.PI) / 2],
      });
    }
  if (k <= 1) return;
  // The Iron Turtle's shell
  const y = deck(0.45);
  b.add(new T.SphereGeometry(1, 28, 10, 0, TAU, 0, Math.PI / 2), C('#4c6249'), {
    at: [0, y, -L * 0.12],
    scale: [B * 0.9, 2.9, L * 0.66],
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU,
      r = i % 2 ? 0.35 : 0.68,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    b.cone(0.5, 2.2, 10, STEEL, {
      at: [B * x, y + 2.9 * Math.sqrt(1 - r * r) + 0.4, -L * 0.12 + L * 0.6 * z],
      rot: [z * 0.9, 0, -x * 0.9],
    });
  }
}

function dragon({ b, kind, look, tier, L, H, top }) {
  const k = 0.9 * look.dragon * (1 + tier * 0.1),
    y = top(1) + 0.6,
    z = L * 1.36,
    SKIN = C(kind === 'leviathan' ? '#3f8f5f' : '#b5371f');
  b.rod([0, H * 0.85, L * 0.92], [0, y - 0.1 * k, L * 1.27], 1.05 * k, SKIN, 0.9 * k, 16)
    .ball(0.92 * k, SKIN, { at: [0, y - 0.1 * k, L * 1.27] })
    .rod([0, y - 0.1 * k, L * 1.27], [0, y + 0.9 * k, z], 0.9 * k, SKIN, 0.74 * k, 16)
    .ball(0.95 * k, SKIN, { at: [0, y + 1.1 * k, z + 0.2 * k], scale: [0.9, 0.85, 1.15] })
    .ball(0.62 * k, SKIN, { at: [0, y + 0.95 * k, z + 1.35 * k], scale: [0.95, 0.6, 1.5] })
    .ball(0.5 * k, SKIN, { at: [0, y + 0.25 * k, z + 1.05 * k], scale: [0.95, 0.42, 1.6] })
    .ball(0.42 * k, EMBER, { at: [0, y + 0.58 * k, z + 1.6 * k], scale: [1, 0.6, 1.4] });
  for (const s of SIDES)
    b.cone(0.2 * k, 1.4 * k, 9, CREAM, { at: [s * 0.55 * k, y + 1.9 * k, z - 0.5 * k], rot: [-0.9, 0, -s * 0.35] })
      .ball(0.17 * k, LAMP, { at: [s * 0.62 * k, y + 1.35 * k, z + 0.8 * k] })
      .cone(0.09 * k, 0.4 * k, 7, WHITE, { at: [s * 0.35 * k, y + 0.62 * k, z + 2 * k], rot: [Math.PI, 0, 0] });
}

function crates({ b, L, deck }) {
  for (let i = 0; i < 5; i++)
    b.box(1.3, 1.1, 1.3, C(i % 2 ? '#b98246' : '#93622f'), {
      at: [((i % 2) - 0.5) * 1.8, deck(0.6) + 0.55 + (i > 3 ? 1.1 : 0), L * 0.1 + (i >> 1) * 1.5 + 0.6],
      rot: [0, i * 0.4, 0],
    });
}

function minePile({ b, tier, L, deck }) {
  for (let i = 0; i < 3 + tier; i++) {
    const x = ((i % 3) - 1) * 1.15,
      y = deck(0.05) + 0.7 + (i > 2 ? 0.95 : 0),
      z = -L * 0.86;
    b.ball(0.55, IRON, { at: [x, y, z] }).ball(0.16, RED_LAMP, { at: [x, y + 0.55, z] });
  }
}

function hangingBoats({ b, tier, L, B, wide, top }) {
  const w = wide(0.5) * B,
    y = top(0.5);
  for (const s of SIDES)
    for (let i = 0; i < tier; i++) {
      const z = (i - (tier - 1) / 2) * L * 0.42 - L * 0.02,
        x = s * (w + 0.55);
      b.ball(0.75, FLAG, { at: [x, y + 0.3, z], scale: [0.72, 0.6, 2.1] }).box(0.75, 0.1, 2.3, DECK, {
        at: [x, y + 0.68, z],
      });
      for (const q of SIDES) b.rod([s * w, y, z + q], [x, y + 1.6, z + q], 0.07, IRON);
    }
}

function harpoon({ b, L, top }) {
  const y = top(0.9) + 0.7;
  b.cyl(0.3, 0.5, 1, 10, DARK, { at: [0, y - 0.5, L * 0.72] })
    .rod([0, y, L * 0.5], [0, y + 0.2, L * 1.05], 0.16, BRASS)
    .rod([0, y + 0.1, L * 0.6], [0, y + 0.3, L * 1.25], 0.07, STEEL)
    .cone(0.26, 0.9, 4, STEEL, { at: [0, y + 0.33, L * 1.3], rot: [Math.PI / 2, 0, 0] });
}

/* ---------- Masts and sails ---------- */

// For each rig and tier (legends use the last one), the masts from bow to stern: place along the ship, share of the height, sail type.
const RIGS = {
  gaff: [
    [[0.1, 1, 'gaff']],
    [
      [0.3, 1, 'gaff'],
      [-0.3, 0.92, 'gaff'],
    ],
    [
      [0.42, 0.9, 'gaff'],
      [-0.28, 1, 'gaff'],
    ],
  ],
  square1: [
    [[0.06, 1, 'sq2']],
    [[0.02, 1, 'sq2']],
    [
      [0.32, 0.88, 'sq2'],
      [-0.2, 1, 'sq2'],
    ],
  ],
  square: [
    [
      [0.16, 1, 'sq2'],
      [-0.3, 0.8, 'lateen'],
    ],
    [
      [0.32, 0.92, 'sq2'],
      [-0.02, 1, 'sq3'],
      [-0.36, 0.8, 'lateen'],
    ],
    [
      [0.4, 0.88, 'sq3'],
      [0.04, 1, 'sq3'],
      [-0.32, 0.8, 'sq2'],
    ],
  ],
  lateen: [
    [[0.12, 1, 'lateen']],
    [
      [0.22, 1, 'lateen'],
      [-0.22, 0.86, 'lateen'],
    ],
    [
      [0.32, 0.95, 'lateen'],
      [-0.02, 1, 'lateen'],
      [-0.34, 0.78, 'lateen'],
    ],
  ],
};

/**
 * Cloth between points given by at(u, v), with u across and v up. The paint's red and green hold u and v for skin
 * artwork, and blue is 1 where the plain sail has a stripe.
 */
function sail(b, at, nu, nv, stripe) {
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const on = stripe((i + 0.5) / nu, (j + 0.5) / nv) ? 1 : 0,
        corner = (u, v) => [at(u / nu, v / nv), slot(PAINT.SAIL, u / nu, v / nv, on)],
        [a, c, d, e] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
      for (const [p, col] of [a, c, d, a, d, e]) b.corner(...p, col);
    }
}

function rig(m) {
  const { b, kind, S, look, tier, L, B, wide, top, deck } = m,
    tall = [6.4, 11.8, 14, 16.8, 18.6][tier] * (look.big || 1) * (look.iron ? 0.82 : 1) * (S.big ? 1.1 : 1),
    bowGun = S.guns.some(g => g.at === 'bow');
  let masts = tier ? RIGS[look.rig || 'gaff'][Math.min(tier, 3) - 1] : [[0.05, 1, 'lug']];
  if (m.turret)
    masts = masts.map(([z, h, type]) => [z > -0.05 ? Math.max(0.5, z + 0.12) : z - 0.12, h * 0.92, type]).slice(-2);
  if (bowGun || look.dragon) masts = masts.map(([z, h, type]) => [Math.min(z, 0.3) - 0.04, h, type]);
  let front = null;
  for (const [place, share, type] of masts) {
    const h = tall * share,
      z = place * L,
      t = (place + 1) / 2,
      y0 = deck(t);
    b.cyl(0.12, 0.22 + h * 0.008, h, 10, DARK, { at: [0, y0 + h / 2, z] });
    if (!front || z > front[2]) front = [0, y0 + h * 0.86, z];
    if (type.startsWith('sq')) squareSails(m, +type[2], h, y0, z);
    else foreAftSail(m, type, h, y0, z, masts.length);
    for (const s of SIDES)
      for (const q of [-0.16, 0, 0.12])
        b.rod([s * wide(t) * B, top(t), z + q * L], [0, y0 + h * 0.88, z], 0.04, ROPE, 0.04, 4);
    pennant(b, y0 + h - 0.55, z, tier ? 2.6 : 1.4);
  }
  if (tier && !look.dragon && !look.beak && !bowGun && kind !== 'rowboat') jib(m, front);
}

function squareSails({ b, tier, B }, n, h, y0, z) {
  const w = B * (n === 3 ? 2.4 : 2.25),
    tall = (h * 0.72) / n;
  for (let i = 0; i < n; i++) {
    const foot = w * (1 - i * 0.2),
      head = w * (1 - (i + 1) * 0.2),
      lo = y0 + h * 0.17 + i * tall,
      hi = lo + tall * 0.93;
    b.cyl(0.1, 0.1, head * 1.12, 8, DARK, { at: [0, hi + 0.05, z + 0.22], rot: [0, 0, Math.PI / 2] });
    sail(
      b,
      (u, v) => [
        (u - 0.5) * lerp(foot, head, v),
        lerp(lo, hi, v) + Math.sin(u * Math.PI) * 0.4 * (1 - v),
        z + 0.3 + Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.85 + 0.35) * tall * 0.38,
      ],
      12,
      8,
      u => (i === n - 1 && n > 1) || (i === 0 && (Math.abs(u - 0.25) < 0.09 || Math.abs(u - 0.75) < 0.09)),
    );
  }
  if (tier > 1) b.cyl(0.66, 0.46, 0.6, 14, WOOD, { at: [0, y0 + h * 0.9, z] }); // crow's nest
}

function foreAftSail({ b, look, L }, type, h, y0, z, masts) {
  const lateen = type === 'lateen',
    back = L * (lateen ? 0.6 : type === 'lug' ? 0.7 : masts > 1 ? 0.62 : 0.95),
    lo = y0 + h * 0.16 + (look.cabin && z - back < -L * 0.4 ? 1.1 * look.cabin : 0),
    peak = lateen ? 0.98 : 0.86,
    head = lateen ? 0.05 : 0.55;
  b.rod([0.25, lo, z], [0.25, lo, z - back * 1.04], 0.09, DARK);
  if (!lateen) b.rod([0.1, y0 + h * peak, z], [0.15, y0 + h * (peak + 0.09), z - back * head * 1.04], 0.08, DARK);
  sail(
    b,
    (u, v) => [
      Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.8 + 0.4) * 1.45 + 0.12,
      lerp(lo + 0.1, y0 + h * peak, v) + u * v * (lateen ? 0 : h * 0.08),
      z - 0.15 - u * lerp(back, back * head, v),
    ],
    9,
    12,
    (u, v) => (v > 0.16 && v < 0.34) || (v > 0.5 && v < 0.66),
  );
}

function pennant(b, y, z, len) {
  const at = k => [Math.sin(k * 4.5) * 0.28 * k, 0.5 * (1 - k), z - len * k];
  for (let i = 0; i < 5; i++) {
    const [ax, ah, az] = at(i / 5),
      [cx, ch, cz] = at((i + 1) / 5);
    b.quad([ax, y + ah, az], [cx, y + ch, cz], [cx, y - ch, cz], [ax, y - ah, az], FLAG);
  }
}

/** The three-cornered sail in front, on a pole over the bow. */
function jib({ b, L, top }, front) {
  const tip = [0, top(1) + 1.1, L * 1.56];
  b.rod([0, top(0.9) + 0.1, L * 0.86], tip, 0.17, DARK, 0.08).rod(tip, front, 0.045, ROPE, 0.045, 4);
  sail(
    b,
    (u, v) => {
      const k = u * (1 - v);
      return [
        Math.sin(u * Math.PI) * (1 - v),
        lerp(lerp(tip[1] + 0.3, front[1], v), tip[1] + 0.9, k),
        lerp(lerp(tip[2], front[2], v), front[2] + L * 0.14, k),
      ];
    },
    7,
    9,
    (_, v) => v < 0.2,
  );
}
