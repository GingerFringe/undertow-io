// The kraken: its hunting arms, the ones that wave around the hole, its eye, and what it does to ships it catches.
import { TAU, clamp, lerp, rnd, smooth, wrap } from '../../shared/math.js';
import { KRAKEN } from '../../shared/sim/kraken.js';
import { Tentacle } from '../models/tentacle.js';
import { DUST, GORE, INK, SPRAY } from './particles.js';

const FLAT = Math.PI / 2,
  LENGTH = 54,
  GRAB = 4.2, // seconds the death scene lasts
  GRABBERS = 5;

// How an arm holds itself in each state: lean from upright, bend along its length, curl of the tip, how far it is under water.
const POSES = {
  rise: { lean: -0.1, bend: 0.5, curl: 3.4, drop: 0, rate: 4 },
  idle: { lean: -0.35, bend: 1.5, curl: 1.9, drop: 4, rate: 4 },
  windup: { lean: -0.62, bend: 0.35, curl: 0.5, drop: 0, rate: 5 },
  strike: { lean: 1.42, bend: 0.2, curl: 0, drop: 5, rate: 17 },
  sink: { lean: 0.1, bend: 0.9, curl: 2.6, drop: 62, rate: 3 },
  cut: { lean: 0.5, bend: 1.5, curl: 1, drop: 46, rate: 1.6 },
};

export class KrakenView {
  constructor(view) {
    this.view = view;
    this.pool = [];
    this.arms = new Map(); // arm id -> { tentacle, pose }
    this.eye = 0;
    this.grabs = [];
    this.wavers = Array.from({ length: 4 }, (_, i) => ({ arm: new Tentacle(view.scene), a: (i / 4) * TAU, up: 0 }));
  }

  reset() {
    for (const o of this.arms.values()) this.putBack(o.tentacle);
    for (const g of this.grabs) g.arms.forEach(a => this.putBack(a));
    this.arms.clear();
    this.grabs = [];
    this.eye = 0;
    for (const w of this.wavers) w.up = 0;
  }

  take() {
    const t = this.pool.pop() || new Tentacle(this.view.scene);
    t.flash(0);
    t.show(true);
    return t;
  }
  putBack(t) {
    t.show(false);
    this.pool.push(t);
  }

  update(dt) {
    const K = this.view.sim.kraken,
      up = K.state !== 'sleep';
    this.eye += clamp((up ? 1 : K.greed > 0.75 ? 0.35 : 0) - this.eye, -dt * 0.5, dt * 0.35);
    this.view.water.uniforms.uEye.value = this.eye;
    this.moveArms(K, dt);
    this.moveWavers(K.state === 'awake', dt);
    this.moveGrabs(dt);
    this.view.marks.warn(
      K.arms.filter(a => a.s === 'windup'),
      KRAKEN.reach,
      KRAKEN.wide,
      KRAKEN.windup,
    );
  }

  /* ---------- Hunting arms ---------- */

  moveArms(K, dt) {
    const { view } = this,
      seen = new Set();
    for (const a of K.arms) {
      seen.add(a.id);
      let o = this.arms.get(a.id);
      if (!o) {
        o = { tentacle: this.take(), pose: { ...POSES.rise, drop: 60 }, h: a.h, wet: 0 };
        this.arms.set(a.id, o);
      }
      const shown = view.inView(a.x, a.z, 60, 520);
      o.tentacle.show(!!shown);
      if (shown) this.shape(a, o, dt);
    }
    for (const [id, o] of this.arms)
      if (!seen.has(id)) {
        this.arms.delete(id);
        this.putBack(o.tentacle);
      }
  }

  shape(a, o, dt) {
    const { view } = this,
      { sim, t } = view,
      striking = a.s === 'slam' || (a.s === 'windup' && a.t > KRAKEN.windup - 0.22),
      want = POSES[striking ? 'strike' : a.s],
      p = o.pose,
      k = 1 - Math.exp(-dt * want.rate);
    for (const q of ['lean', 'bend', 'curl', 'drop']) p[q] += (want[q] - p[q]) * k;
    o.h = wrap(o.h + wrap(a.h - o.h) * Math.min(1, dt * 8));
    const loose = striking ? 0.15 : 1,
      id = a.id;
    o.tentacle.bend({
      x: a.x,
      y: sim.height(a.x, a.z) - 5 - p.drop,
      z: a.z,
      h: o.h,
      length: LENGTH,
      radius: 3.5,
      angle: u => p.lean + p.bend * u + p.curl * u ** 5 + Math.sin(t * 1.9 + u * 5 + id) * 0.16 * u * loose,
      sway: u => Math.sin(t * 1.5 + u * 4 + id * 2) * 4.5 * u * u * loose,
      floor: striking && a.t < 5 ? (x, z) => sim.height(x, z) : null,
    });
    o.tentacle.flash(Math.max(0, 1 - (sim.t - (a.sore ?? -9)) * 6));
    if ((o.wet -= dt) < 0 && view.near(a.x, a.z, 260)) {
      o.wet = 0.12;
      view.water.dab(a.x + rnd(-3, 3), a.z + rnd(-3, 3), 9, 0.55, 1.6, 5);
    }
  }

  /* ---------- Huge arms around the hole, only for show ---------- */

  moveWavers(awake, dt) {
    const { view } = this,
      { sim, t } = view,
      shown = view.inView(0, 0, 90, 620);
    for (const [i, w] of this.wavers.entries()) {
      w.up += clamp((awake ? 1 : 0) - w.up, -dt * 0.4, dt * 0.45);
      const on = w.up > 0 && !!shown;
      w.arm.show(on);
      if (!on) continue;
      const a = w.a + t * 0.11,
        r = 44,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      w.arm.bend({
        x,
        y: sim.height(x, z) - 95 * (1 - smooth(0, 1, w.up)) - 8,
        z,
        h: Math.atan2(x, z) + 0.6, // out from the hole, a little with the current
        length: 92,
        radius: 6.5,
        angle: u =>
          0.1 +
          Math.sin(t * 0.8 + i * 1.7) * 0.22 +
          u * (1.1 + Math.sin(t * 0.6 + i) * 0.5) +
          2.4 * u ** 4 * Math.sin(t * 0.9 + i * 2.2),
        sway: u => Math.sin(t * 0.9 + u * 3 + i * 2) * 14 * u * u,
      });
    }
  }

  /* ---------- The death scene ---------- */

  /** Five arms come up around a ship, fold over it, crush it and pull it down. */
  grab(s) {
    if (this.grabs.length >= 3) return;
    this.grabs.push({ s, t: 0, arms: Array.from({ length: GRABBERS }, () => this.take()), crack: 0.9 });
    if (this.view.near(s.x, s.z)) this.view.effects.spray(s.x, s.z, 2.4);
  }

  /** How a grabbed ship moves: { y, pitch, roll } on top of where it was. */
  static haul(t, len) {
    const squeeze = smooth(1.05, 1.5, t) * (1 - smooth(2.7, 3.2, t)),
      down = Math.max(0, t - 2.35);
    return {
      y: smooth(0.7, 1.6, t) * 3.2 - down * down * 17,
      pitch: -smooth(2.2, 3.4, t) * 0.75 + Math.sin(t * 31) * 0.035 * squeeze,
      roll: Math.sin(t * 5.2) * 0.2 * squeeze + Math.sin(t * 37) * 0.03 * squeeze,
      gone: t > GRAB || down * down * 17 > len * 2.4 + 16,
    };
  }

  moveGrabs(dt) {
    const { view } = this;
    for (const g of this.grabs) {
      const { s } = g,
        { sim } = view;
      g.t += dt;
      const haul = KrakenView.haul(g.t, s.len),
        fold = smooth(0.55, 1.25, g.t),
        rise = smooth(0, 0.8, g.t),
        loop = s.wid + 2.6, // radius of the loop over the deck
        y = sim.height(s.x, s.z),
        fx = Math.sin(s.h),
        fz = Math.cos(s.h);
      g.arms.forEach((arm, i) => {
        const side = i % 2 ? 1 : -1,
          along = ((i + 0.5) / GRABBERS - 0.5) * s.len * 1.7,
          out = side * loop * lerp(1.7, 1, fold),
          tight = lerp(1, 0.86, smooth(1.05, 1.5, g.t));
        arm.bend({
          x: s.x + fx * along + fz * out,
          y: y - 16 - 34 * (1 - rise) + Math.min(0, haul.y),
          z: s.z + fz * along - fx * out,
          h: s.h + (side > 0 ? -1 : 1) * FLAT + (i - 2) * 0.12,
          length: 17 + loop * 4.9,
          radius: 1.5 + s.wid * 0.16,
          angle: u => {
            const v = Math.max(0, u - 17 / (17 + loop * 4.9));
            return -0.12 * (1 - fold) + (v * (17 + loop * 4.9) * lerp(0.16, 1, fold)) / (loop * tight);
          },
          sway: u => Math.sin(g.t * 6 + u * 6 + i) * 0.8 * u,
        });
      });
      this.crush(g, y);
    }
    if (this.grabs.some(g => g.t > GRAB)) {
      for (const g of this.grabs) if (g.t > GRAB) g.arms.forEach(a => this.putBack(a));
      this.grabs = this.grabs.filter(g => g.t <= GRAB);
    }
  }

  crush(g, y) {
    const { s } = g,
      { effects, particles, water } = this.view;
    if (!this.view.near(s.x, s.z)) return;
    while (g.crack < 2.9 && g.t > g.crack) {
      g.crack += rnd(0.12, 0.3);
      const x = s.x + rnd(-1, 1) * s.wid,
        z = s.z + rnd(-1, 1) * s.wid;
      particles.chips(x, y + 4, z, 6);
      particles.puff(x, y + 3, z, { vy: 4, life: 1, from: 2, to: 6, color: DUST, a: 0.5 });
      this.view.sound('crack', x, z);
      if (s === this.view.focus) this.view.rig.jolt(0.5);
    }
    if (g.t < 2.4) return;
    const a = Math.random() * TAU,
      r = rnd(0, s.len);
    water.dab(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, 7, 0.7, 2.2, 4);
    if (Math.random() < 0.5)
      particles.puff(s.x + Math.cos(a) * r, y + 0.5, s.z + Math.sin(a) * r, {
        vy: rnd(3, 8),
        g: 9,
        life: 1.3,
        from: 2,
        to: 7,
        color: Math.random() < 0.6 ? INK : SPRAY,
        a: 0.6,
      });
    if (!g.gulp && g.t > 3.2) {
      g.gulp = true;
      effects.spray(s.x, s.z, 3.4);
    }
  }

  /** A burst where an arm was cut. */
  spill(x, z) {
    const { particles, sim } = this.view,
      y = sim.height(x, z);
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU,
        v = rnd(3, 16);
      particles.puff(x, y + rnd(4, 22), z, {
        vx: Math.cos(a) * v,
        vz: Math.sin(a) * v,
        vy: rnd(2, 16),
        g: 22,
        life: rnd(0.8, 1.7),
        from: 2.4,
        to: 5,
        color: i % 3 ? GORE : INK,
        a: 0.8,
      });
    }
  }
}
