// Moving ships: wind, current, rocks, harbors and collisions.
import { clamp, wrap } from '../math.js';
import { PEARL_WORTH, WORLD, relicGold } from '../rules.js';
import { SHIPS } from '../ships.js';
import { keelGap } from './hulls.js';

const flow = {};

export const sailing = {
  move(s, dt) {
    if (s.bot) this.drive(s, dt);
    this.sail(s, dt);
    if (Math.hypot(s.x, s.z) < this.coreR() && !s.immortal) {
      if (!this.storm || this.storm.state === 'fight') this.sink(s, 'kraken');
      return;
    }
    if (!s.alive) return;
    this.berth(s, dt);
    this.guns(s, dt);
  },

  sail(s, dt) {
    s.shield -= dt;
    s.cd -= dt;
    s.charge -= dt;
    s.slow -= dt;
    s.sinceHit += dt;
    s.sinceFire += dt;
    s.ramT -= dt;
    for (const m of s.mounts) m.t -= dt;
    const I = s.input,
      boost = I.boost && s.wind > 0 && !I.brake;
    s.boosting = boost;
    if (boost) {
      s.wind -= 32 * dt;
      if (s.wind <= 0) s.wind = -18; // out of breath for a moment
    } else s.wind = Math.min(100, s.wind + this.windRate() * dt);

    // Speed along the keel chases the top speed. Sideways speed dies away.
    const base = s.speed * (1 - 0.04 * s.relics - (s.pearl ? 0.08 : 0)),
      top = s.charge > 0 ? base * 2.05 : base * (boost ? 1.5 : 1) * (I.brake ? 0.25 : 1) * (s.slow > 0 ? 0.6 : 1),
      fx = Math.sin(s.h),
      fz = Math.cos(s.h);
    let f = s.vx * fx + s.vz * fz,
      l = s.vx * fz - s.vz * fx;
    f += (top - f) * Math.min(1, dt * (s.charge > 0 ? 5 : top > f ? 1 : 0.75));
    l *= Math.exp(-dt * 2.3);
    s.vx = fx * f + fz * l;
    s.vz = fz * f - fx * l;
    s.fwd = f;
    s.w += (-I.steer * s.turn * (0.5 + 0.5 * clamp(f / s.speed, 0, 1)) - s.w) * Math.min(1, dt * 4.5);
    s.h = wrap(s.h + s.w * dt);
    const c = this.current(s.x, s.z, flow);
    s.x += (s.vx + c.tx + c.rx * s.pull) * dt;
    s.z += (s.vz + c.tz + c.rz * s.pull) * dt;
    s.danger = (c.inward * s.pull) / base;
    if (SHIPS[s.kind].cloak) {
      const quiet = s.sinceFire > 1.6 && s.sinceHit > 1.6;
      s.cloak = clamp(s.cloak + dt * (quiet ? 0.8 : -4), 0, 1);
    }
    if (c.r > WORLD.R) {
      const k = ((c.r - WORLD.R) / c.r) * dt * 2.4;
      s.x -= s.x * k;
      s.z -= s.z * k;
    }
    this.bumpSolids(s, dt);
  },

  bumpSolids(s, dt) {
    let bump = false;
    const touch = (o, r) => {
      const dx = s.x - o.x,
        dz = s.z - o.z,
        m = r + s.wid + s.len * 0.25;
      if (dx > m || dx < -m || dz > m || dz < -m) return;
      const d = Math.hypot(dx, dz) || 1;
      if (d >= m) return;
      bump = true;
      const nx = dx / d,
        nz = dz / d,
        vn = s.vx * nx + s.vz * nz;
      s.x = o.x + nx * m;
      s.z = o.z + nz * m;
      if (vn >= 0) return;
      s.vx -= nx * vn * 1.2;
      s.vz -= nz * vn * 1.2;
      if (vn > -24 || s.ramT > 0) return;
      s.ramT = 1;
      if (o.arm) this.hurtArm(o, -vn * 0.6 * s.ram, s);
      else this.hurt(s, (-vn - 16) * 0.5, null);
      this.ev('ram', { s, x: s.x, z: s.z });
    };
    for (const o of this.solids) touch(o, o.r);
    for (const a of this.kraken.arms) if (this.canHitArm(a)) touch(a, a.wid);
    s.stuck = bump ? (s.stuck || 0) + dt : Math.max(0, (s.stuck || 0) - dt * 0.7);
  },

  /** Harbors protect, repair, and buy relics. In teams, only your own side's harbors do. */
  berth(s, dt) {
    const live = !this.replica;
    let port = null;
    if (!s.npc && Math.hypot(s.x, s.z) > WORLD.port - 60)
      for (const q of this.ports)
        if (Math.hypot(q.x - s.x, q.z - s.z) < WORLD.harbor && (!q.team || q.team === s.team)) port = q;
    if (port) {
      if (!s.port) this.ev('dock', { s, port });
      s.harborT += dt;
      s.harborOut = 0;
      if (live && !this.storm) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.11 * dt);
      if (live && (s.relics || s.pearl) && Math.hypot(port.x - s.x, port.z - s.z) < 38) this.deliver(s);
    } else {
      s.harborOut += dt;
      if (s.harborOut > 9) s.harborT = 0;
      if (live) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * s.regen * (s.sinceHit > 6 ? 1.6 : 0.45) * dt);
    }
    s.port = port;
  },

  /** Several relics at once pay a bit more each. The pearl pays by itself. */
  deliver(s) {
    const n = s.relics,
      { pearl } = s,
      gold = relicGold(s.level) * (n * (1 + 0.15 * (n - 1)) + (pearl ? PEARL_WORTH : 0));
    s.relics = 0;
    s.pearl = false;
    s.log.relics += n + pearl;
    s.log.pearls += +pearl;
    this.ev('deliver', { s, n, pearl, gold: Math.round(gold * (this.rules.goldRate || 1)) });
    this.gain(s, gold, s.x, s.z);
    if (pearl) this.endPearl('pearlhome', { s });
  },

  collide(dt) {
    const A = this.ships,
      n = A.length;
    for (let i = 0; i < n; i++) {
      const a = A[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < n; j++) {
        const b = A[j],
          dx = b.x - a.x,
          dz = b.z - a.z,
          m = a.len + b.len;
        if (dx > m || dx < -m || dz > m || dz < -m || !b.alive || dx * dx + dz * dz > m * m) continue;
        if (this.replica && a !== this.player && b !== this.player) continue; // the server handles those
        const gap = keelGap(a, b);
        if (gap.d < a.wid + b.wid) this.crash(a, b, gap, dx, dz, dt);
      }
    }
  },

  crash(a, b, gap, dx, dz, dt) {
    const deep = gap.d > 0.01,
      L = deep ? gap.d : Math.hypot(dx, dz) || 1,
      nx = (deep ? gap.x : dx) / L,
      nz = (deep ? gap.z : dz) / L,
      T = a.mass + b.mass,
      over = a.wid + b.wid - gap.d;
    a.x -= (nx * over * b.mass) / T;
    a.z -= (nz * over * b.mass) / T;
    b.x += (nx * over * a.mass) / T;
    b.z += (nz * over * a.mass) / T;
    const x = a.x + nx * a.wid,
      z = a.z + nz * a.wid,
      live = !this.replica;
    // Spiked hulls hurt whatever leans on them.
    a.grind = (a.grind || 0) + dt;
    if (a.grind > 0.25 && live) {
      a.grind = 0;
      if (a.shield <= 0 && a.ram > 1.6) this.hurt(b, a.ram * 2.4, a, x, z);
      if (b.shield <= 0 && b.ram > 1.6 && a.alive) this.hurt(a, b.ram * 2.4, b, x, z);
    }
    const close = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (close <= 0) return;
    if (close > 9 && a.ramT <= 0 && b.ramT <= 0) {
      a.ramT = b.ramT = 0.7;
      this.ev('ram', { s: a, e: b, x, z });
      if (live) {
        // A hit with the bow counts in full, a sideswipe for a quarter.
        const power = (close - 7) * 0.5,
          hit = (s, e, face) =>
            (power * (face > 0.6 ? s.ram * (s.charge > 0 ? 1.4 : 1) : 0.25) * (e.role === 'ram' ? 0.45 : 1)) /
            (1 + 0.05 * e.stats.ram),
          da = hit(a, b, Math.sin(a.h) * nx + Math.cos(a.h) * nz),
          db = hit(b, a, -(Math.sin(b.h) * nx + Math.cos(b.h) * nz));
        if (a.shield <= 0) this.hurt(b, da, a, x, z);
        if (b.shield <= 0) this.hurt(a, db, b, x, z);
      }
      a.charge = SHIPS[a.kind].ability === 'charge' ? a.charge * 0.4 : 0;
      b.charge = SHIPS[b.kind].ability === 'charge' ? b.charge * 0.4 : 0;
    }
    const push = (close * 1.25) / T;
    a.vx -= nx * push * b.mass;
    a.vz -= nz * push * b.mass;
    b.vx += nx * push * a.mass;
    b.vz += nz * push * a.mass;
  },
};
