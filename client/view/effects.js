// What you see when something happens: flashes, smoke, splashes, gold.
import { TAU, clamp, rnd } from '../../shared/math.js';
import { DUCK, RELIC } from '../../shared/rules.js';
import { KRAKEN } from '../../shared/sim/kraken.js';
import { DUST, FIRE, FLAME, GOLD, GORE, MEND, ROSE, SMOKE, SOOT, SPARK, SPRAY, VEIL } from './particles.js';

export class Effects {
  constructor(view) {
    this.view = view;
  }

  /** e: an event from the sim. */
  show(e) {
    this[e.t]?.(e);
  }

  /* ---------- Building blocks ---------- */

  y(x, z) {
    return this.view.sim.height(x, z);
  }

  spray(x, z, k = 1) {
    const { view } = this;
    if (!view.near(x, z)) return;
    const y = this.y(x, z);
    for (let i = 0; i < 9 * k; i++) {
      const a = Math.random() * TAU,
        v = rnd(1, 5) * k;
      view.particles.puff(x, y, z, {
        vx: Math.cos(a) * v,
        vz: Math.sin(a) * v,
        vy: rnd(7, 15) * Math.sqrt(k),
        g: 24,
        life: rnd(0.6, 1.1),
        from: 0.7,
        to: 2.4 * k,
        color: SPRAY,
        a: 0.75,
      });
    }
    view.water.dab(x, z, 5 * k, 0.8, 2.4, 6 * k);
  }

  explode(x, z, k = 1, y = this.y(x, z)) {
    const { view } = this,
      { particles } = view;
    if (!view.near(x, z, 420)) return;
    view.flash(x, y + 4, z, 9 * k);
    for (let i = 0; i < 12 * k; i++) {
      const a = Math.random() * TAU,
        v = rnd(2, 12) * k,
        cos = Math.cos(a) * v,
        sin = Math.sin(a) * v;
      particles.puff(x, y + 1, z, {
        vx: cos,
        vz: sin,
        vy: rnd(2, 13),
        life: rnd(0.3, 0.6),
        from: 4 * k,
        to: 1,
        color: FIRE,
        a: 1,
        glow: 1,
        drag: 2,
      });
      particles.puff(x, y + 1, z, {
        vx: cos * 0.6,
        vz: sin * 0.6,
        vy: rnd(2, 8),
        life: rnd(1.2, 2.6),
        from: 3 * k,
        to: 9 * k,
        color: SOOT,
        a: 0.6,
        drag: 1.4,
      });
    }
  }

  /** n sparks jumping up from a point. */
  fountain(x, y, z, n, { wide = 5, low = 4, high = 11, g = 14, from = 1.4, color = GOLD }) {
    for (let i = 0; i < n; i++)
      this.view.particles.puff(x, y, z, {
        vx: rnd(-wide, wide),
        vz: rnd(-wide, wide),
        vy: rnd(low, high),
        g,
        life: rnd(0.4, 0.8) * (high > 20 ? 2.4 : 1),
        from,
        to: 0.2,
        color,
        a: 1,
        glow: 1,
      });
  }

  /** n sparks rising in a ring around a ship. */
  halo(s, n, color) {
    const y = this.y(s.x, s.z) + 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      this.view.particles.puff(s.x + Math.cos(a) * s.len, y, s.z + Math.sin(a) * s.len, {
        vy: rnd(8, 20),
        life: rnd(0.6, 1.2),
        from: 1.3,
        to: 0.2,
        color,
        a: 1,
        glow: 1,
      });
    }
  }

  /** Coins flying from a point to a ship. */
  coins(s, n, x, z) {
    const y = this.y(x, z) + 2,
      far = clamp(Math.hypot(s.x - x, s.z - z) / 70, 0.35, 0.9);
    for (let i = 0; i < n; i++) {
      const px = x + rnd(-3, 3),
        pz = z + rnd(-3, 3),
        life = far * rnd(0.85, 1.2);
      this.view.particles.puff(px, y, pz, {
        vx: (s.x - px) / life + s.vx * 0.7,
        vz: (s.z - pz) / life + s.vz * 0.7,
        vy: 11 * life,
        g: 22,
        life,
        from: 1.1,
        to: 0.5,
        color: GOLD,
        a: 1,
        glow: 1,
      });
    }
  }

  /* ---------- Guns ---------- */

  fire(e) {
    const { view } = this,
      { particles } = view,
      { x, z, size: k, alt } = e,
      dx = Math.sin(e.a),
      dz = Math.cos(e.a);
    if (!view.near(x, z, 340)) return;
    const y = this.y(x, z) + 1.6 + e.s.wid * 0.45;
    if (e.k === 'fire') return this.flames(x, y, z, dx, dz);
    const lead = !alt && (e.i === 0 || e.i === e.n >> 1);
    if (lead) view.flash(x + dx * 3, y + 1, z + dz * 3, 5 + 3 * k);
    else if (alt && Math.random() < 0.3) view.flash(x + dx * 3, y + 1, z + dz * 3, 2.5);
    for (let i = 0; i < (alt ? 1 : 3); i++)
      particles.puff(x + dx * (1 + i), y, z + dz * (1 + i), {
        vx: dx * rnd(8, 26),
        vz: dz * rnd(8, 26),
        vy: rnd(-1, 2),
        life: 0.15,
        from: (3.4 - i * 0.7) * Math.sqrt(k),
        to: 1,
        color: FIRE,
        a: 1,
        glow: 1,
      });
    for (let i = 0; i < (alt ? 1 : Math.min(9, 4 * k)); i++)
      particles.puff(x + dx * 2, y, z + dz * 2, {
        vx: dx * rnd(3, 22) + rnd(-2, 2),
        vz: dz * rnd(3, 22) + rnd(-2, 2),
        vy: rnd(0, 3),
        life: rnd(1, 2.1) * (alt ? 0.5 : 1),
        from: 1.4 * k,
        to: rnd(5, 8) * Math.sqrt(k),
        color: SMOKE,
        a: alt ? 0.18 : 0.34,
        drag: 2.4,
      });
    if (e.s === view.focus && e.i === 0) view.rig.jolt(alt ? 0.12 : 0.3 + k * 0.12 + e.n * 0.03);
  }

  flames(x, y, z, dx, dz) {
    const { particles, flash } = this.view;
    for (let i = 0; i < 2; i++)
      particles.puff(x + dx * 2, y + 1, z + dz * 2, {
        vx: dx * 52 * rnd(0.7, 1.05) + rnd(-4, 4),
        vz: dz * 52 * rnd(0.7, 1.05) + rnd(-4, 4),
        vy: rnd(-2, 3),
        life: rnd(0.45, 0.75),
        from: 1.4,
        to: rnd(6, 9),
        color: i ? FLAME : FIRE,
        a: 0.55,
        glow: 1,
        drag: 0.6,
      });
    if (Math.random() < 0.3)
      particles.puff(x + dx * 9, y + 2, z + dz * 9, {
        vx: dx * 30,
        vz: dz * 30,
        vy: 6,
        life: 1.2,
        from: 3,
        to: 9,
        color: SOOT,
        a: 0.3,
        drag: 1.5,
      });
    if (Math.random() < 0.2) flash.call(this.view, x + dx * 8, y + 2, z + dz * 8, 5);
  }

  hit(e) {
    this.struck(e, e.dmg);
    if (e.s === this.view.focus) this.took(e);
  }
  graze(e) {
    this.struck(e, 9);
  }
  took(e) {
    this.view.rig.jolt(Math.min(0.9, 0.2 + e.dmg / 40));
  }
  struck({ s, x, z }, dmg) {
    const { view } = this,
      m = view.fleet.models.get(s.id),
      big = dmg > 7;
    if (!m || !view.near(x, z)) return;
    m.flash = Math.min(1, 0.35 + dmg / 25);
    const y = this.y(x, z) + 2;
    view.particles.chips(x, y, z, big ? 5 : 1);
    this.fountain(x, y, z, big ? 5 : 2, { wide: 8, low: 2, high: 10, from: 1.2, color: FIRE });
    if (big) view.particles.puff(x, y, z, { vy: 3, life: 1.2, from: 2, to: 6, color: SOOT, a: 0.45 });
  }

  block(e) {
    if (this.view.near(e.x, e.z)) this.fountain(e.x, e.y, e.z, 4, { wide: 7, low: 1, high: 7, from: 1, color: MEND });
  }
  gore(e) {
    if (!this.view.near(e.x, e.z)) return;
    for (let i = 0; i < 4; i++)
      this.view.particles.puff(e.x, e.y + 1, e.z, {
        vx: rnd(-8, 8),
        vz: rnd(-8, 8),
        vy: rnd(2, 10),
        g: 20,
        life: rnd(0.4, 0.8),
        from: 1,
        to: 2.6,
        color: GORE,
        a: 0.85,
      });
  }
  splash(e) {
    this.spray(e.x, e.z, Math.min(1.8, 0.75 * (e.k || 1)));
  }
  boom({ x, z, k }) {
    this.explode(x, z, 1.2 * k);
    this.spray(x, z, 2 * k);
  }
  thud(e) {
    if (!this.view.near(e.x, e.z)) return;
    for (let i = 0; i < 5; i++)
      this.view.particles.puff(e.x, e.y, e.z, {
        vx: rnd(-5, 5),
        vz: rnd(-5, 5),
        vy: rnd(1, 7),
        life: 1,
        from: 1.4,
        to: 4,
        color: DUST,
        a: 0.6,
      });
  }
  ram(e) {
    const { view } = this;
    if (!view.near(e.x, e.z)) return;
    this.spray(e.x, e.z, 1.6);
    view.particles.chips(e.x, this.y(e.x, e.z) + 2, e.z, 10);
    const me = view.focus;
    if (me && Math.hypot(me.x - e.x, me.z - e.z) < me.len + 12) view.rig.jolt(1);
  }

  /* ---------- Cargo and gold ---------- */

  chip(e) {
    if (!this.view.near(e.x, e.z) || (e.fire && Math.random() < 0.7)) return;
    this.view.particles.chips(e.x, this.y(e.x, e.z) + 1.5, e.z, e.big ? 5 : 2);
  }
  skiff(e) {
    if (!this.view.near(e.x, e.z)) return;
    this.view.particles.chips(e.x, this.y(e.x, e.z) + 1, e.z, 5);
    this.spray(e.x, e.z, 0.8);
  }
  break({ x, z, k }) {
    const { view } = this;
    if (!view.near(x, z)) return;
    const y = this.y(x, z) + 1;
    if (k === DUCK) {
      this.spray(x, z, 2.6);
      return this.fountain(x, y + 4, z, 90, { wide: 13, low: 12, high: 34, g: 26, from: 1.8 });
    }
    view.particles.chips(x, y, z, [0, 7, 14, 30][k]);
    this.spray(x, z, [0, 0.8, 1.5, 2.6][k]);
    for (let i = 0; k > 1 && i < 6 * k; i++)
      view.particles.puff(x + rnd(-3, 3), y, z + rnd(-3, 3), {
        vx: rnd(-6, 6),
        vz: rnd(-6, 6),
        vy: rnd(2, 8),
        life: rnd(0.8, 1.6),
        from: 2,
        to: 7,
        color: DUST,
        a: 0.5,
        drag: 1.5,
      });
  }
  gold({ s, n, x, z }) {
    if (s && this.view.near(x, z)) this.coins(s, Math.min(16, 2 + Math.sqrt(n) * 0.7), x, z);
  }
  pick(e) {
    this.sparkle(e.x, e.z, e.k ?? 0);
  }
  relic(e) {
    this.sparkle(e.x ?? e.s.x, e.z ?? e.s.z, RELIC);
  }
  sparkle(x, z, k) {
    if (this.view.near(x, z)) this.fountain(x, this.y(x, z) + 1, z, 4 + k * 4, { from: 0.9 + k * 0.2 });
  }
  deliver({ s }) {
    if (this.view.near(s.x, s.z))
      this.fountain(s.x, this.y(s.x, s.z) + 3, s.z, 70, { wide: 11, low: 12, high: 30, g: 24, from: 1.5 });
  }

  /* ---------- Ships ---------- */

  level({ s }) {
    if (!s.away && this.view.near(s.x, s.z)) this.halo(s, 26, GOLD);
  }
  become(e) {
    this.level(e);
  }
  mend({ s }) {
    if (this.view.near(s.x, s.z)) this.halo(s, 12, MEND);
  }
  sink({ s, how, by }) {
    const { view } = this;
    if (s === view.focus) view.rig.jolt(1.6);
    if (how === 'kraken') return view.kraken.grab(s);
    if (how === 'guns' || how === 'bolt') {
      this.explode(s.x, s.z, 1 + s.len / 14, this.y(s.x, s.z) + 2);
      if (view.near(s.x, s.z)) view.particles.chips(s.x, this.y(s.x, s.z) + 3, s.z, 22);
    }
    this.spray(s.x, s.z, 2);
    if (by) view.flourish.boom(s, by.boom);
  }
  smoke({ x, z }) {
    const y = this.y(x, z);
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * TAU,
        r = Math.sqrt(Math.random()) * 20,
        cos = Math.cos(a) * r,
        sin = Math.sin(a) * r;
      this.view.particles.puff(x + cos * 0.4, y + rnd(1, 5), z + sin * 0.4, {
        vx: cos * 0.9,
        vz: sin * 0.9,
        vy: rnd(0, 2),
        life: rnd(3.6, 5.6),
        from: 7,
        to: 17,
        color: VEIL,
        a: 0.72,
        drag: 1.5,
      });
    }
  }

  raise({ s }) {
    if (!this.view.near(s.x, s.z)) return;
    this.spray(s.x, s.z, 3);
    this.halo(s, 40, MEND);
  }

  /* ---------- The pearl and the weather ---------- */

  pearl({ x, z }) {
    if (this.view.near(x, z, 420))
      this.fountain(x, this.y(x, z) + 2, z, 60, { wide: 12, low: 12, high: 34, g: 24, from: 1.6, color: ROSE });
  }
  pearldrop(e) {
    this.pearl(e);
  }
  pearlgot({ s }) {
    if (s && !s.away) this.halo(s, 34, ROSE);
  }
  strike({ x, z }) {
    const { view } = this,
      me = view.focus,
      y = this.y(x, z);
    view.sky.strike(x, z, y, view.camera);
    if (!view.near(x, z, 420)) return;
    view.flash(x, y + 5, z, 12);
    this.spray(x, z, 2.4);
    this.fountain(x, y + 1, z, 18, { wide: 14, low: 6, high: 18, g: 26, from: 1.5, color: SPARK });
    if (me && Math.hypot(me.x - x, me.z - z) < 70) view.rig.jolt(0.8);
  }

  /* ---------- Kraken ---------- */

  slam({ x, z, h }) {
    const { view } = this,
      fx = Math.sin(h),
      fz = Math.cos(h),
      me = view.focus;
    for (let d = 8; d <= KRAKEN.reach; d += 7.5) {
      const px = x + fx * d,
        pz = z + fz * d;
      this.spray(px, pz, 1.5);
      for (const side of [-1, 1])
        view.water.dab(px + fz * side * 5, pz - fx * side * 5, 9, 0.8, 2.4, 8, fz * side * 9, -fx * side * 9);
    }
    if (me && Math.hypot(me.x - x, me.z - z) < 90) view.rig.jolt(0.9);
  }
  cut({ x, z }) {
    if (!this.view.near(x, z, 320)) return;
    this.view.kraken.spill(x, z);
    this.spray(x, z, 2.4);
  }
  beaten({ x, z }) {
    if (this.view.near(x, z, 420))
      this.fountain(x, this.y(x, z) + 3, z, 90, { wide: 18, low: 14, high: 38, g: 24, from: 1.8 });
  }
}
