// Aiming, shooting and everything in flight. Guns pick their own target inside their arc; captains choose when to fire.
import { clamp, gauss, lerp, rnd, wrap } from '../math.js';
import { pointGap } from './hulls.js';

const flow = {},
  speed = {};
const pointless = kind => kind === 'mine' || kind === 'skiff'; // these are dropped or launched, not aimed

const shotSpeed = (s, g) => g.spd * (1 + 0.03 * s.stats.range);

export const guns = {
  /** How fast something moves over the ground, current included. */
  velOf(e, out) {
    const c = this.current(e.x, e.z, flow),
      k = e.mounts ? 1 : e.still > 0 || e.arm ? 0 : 0.35;
    out.x = (e.vx || 0) + (c.tx + c.rx) * k;
    out.z = (e.vz || 0) + (c.tz + c.rz) * k;
    return out;
  },

  /** Distance to something this mount can hit, or -1. */
  inArc(s, m, e, reach) {
    const dx = e.x - s.x,
      dz = e.z - s.z,
      d = Math.hypot(dx, dz);
    if (d > reach + e.wid || d < 0.1) return -1;
    if (m.m.arc < 3 && Math.abs(wrap(Math.atan2(dx, dz) - s.h - m.off)) > m.m.arc + (e.len / d) * 0.5) return -1;
    return d;
  },

  /** What each mount points at: ships first, then the kraken, then the nearest thing to break. */
  aim(s) {
    const near = [],
      far = s.reach * s.rangeK + 14;
    for (const e of this.ships) {
      if (e === s || !e.alive || Math.abs(e.x - s.x) > far || Math.abs(e.z - s.z) > far) continue;
      if (this.safe(e) || this.allies(s, e)) continue;
      const d = Math.hypot(e.x - s.x, e.z - s.z);
      if (d < far && !this.hidden(e, d)) near.push(e);
    }
    const things = s.bot ? this.botThings(s) : this.breakablesNear(s, far);
    let aim = null;
    for (const m of s.mounts) {
      if (pointless(m.m.kind)) continue;
      m.aim = this.aimMount(s, m, near, things);
      if (m.aim && (!aim || (m.aim.mounts && !aim.mounts))) aim = m.aim;
    }
    s.aim = aim;
  },

  aimMount(s, m, near, things) {
    const R = m.m.range * s.rangeK;
    let best = null,
      least = 1e9;
    for (const e of near) {
      if (s.bot && e !== s.bot.foe && !(s.sinceHit < 5 && e === s.lastBy && !this.minor(s, e))) continue;
      let d = this.inArc(s, m, e, R);
      if (d < 0) continue;
      const fighting = (e.bot && e.bot.foe === s) || (e.lastBy === s && this.t - e.lastT < 6);
      if (!s.bot) d *= fighting ? 0.3 : 0.75;
      if (d < least) {
        least = d;
        best = e;
      }
    }
    if (best && s.bot) return best;
    for (const l of things) {
      let d = this.inArc(s, m, l, R);
      if (d < 0) continue;
      if (l === m.aim) d *= 0.7; // stay on the same one
      if (l.arm) d *= 0.6;
      if (d < least) {
        least = d;
        best = l;
      }
    }
    return best;
  },

  /** Crates, wrecks and kraken arms within a distance. */
  breakablesNear(s, far) {
    const out = [];
    for (const l of this.loot)
      if (l.maxHp && !(l.wait > 0) && Math.abs(l.x - s.x) < far + l.wid && Math.abs(l.z - s.z) < far + l.wid)
        out.push(l);
    for (const a of this.kraken.arms) if (this.canHitArm(a)) out.push(a);
    return out;
  },

  /** Each step: reload, aim a few times a second, and fire if the captain wants to. */
  guns(s, dt) {
    this.towing(s, dt);
    if (!s.mounts.length || s.npc) return;
    s.aimT = (s.aimT ?? Math.random() * 0.12) - dt;
    if (s.aimT <= 0) {
      s.aimT = s.isPlayer ? 0.05 : 0.13;
      this.aim(s);
    }
    const hangar = s.mounts.find(m => m.m.kind === 'skiff');
    if (hangar && hangar.t <= 0 && !this.locked(s)) {
      hangar.t = hangar.m.reload * s.reloadK;
      this.launch(s, s.x - Math.sin(s.h) * (s.len + 3), s.z - Math.cos(s.h) * (s.len + 3));
    }
    if (s.bot || !s.input.fire) return;
    // With nothing to aim at every gun fires straight ahead. Otherwise only the guns with a target do.
    const any = s.mounts.some(m => m.aim);
    for (const m of s.mounts)
      if (m.t <= 0 && m.m.kind !== 'skiff' && (m.aim || m.m.kind === 'mine' || !any)) this.fireMount(s, m, 0.01);
  },

  /** err: how badly this captain aims, in radians. extra: more guns than usual, for the big broadside. */
  fireMount(s, m, err, extra = 1) {
    const g = m.m;
    if (this.locked(s) || g.kind === 'skiff') return;
    if (g.kind === 'mine') {
      this.dropMine(s, m);
      return;
    }
    s.shield = 0;
    s.sinceFire = 0;
    s.cloak = 0;
    m.t = Math.max(m.t, -0.05) + g.reload * s.reloadK * rnd(0.97, 1.03);
    m.n = (m.n + 1) % Math.max(1, g.n);
    if (g.alt) {
      this.shoot(s, m, m.n, g.n, m.aim, err); // one barrel after the other
      return;
    }
    const n = Math.round(g.n * extra);
    for (let i = 0; i < n; i++)
      if (g.burst || i === 0) this.shoot(s, m, i, n, m.aim, err);
      else this.queue.push({ t: i * 0.035, s, m, i, n, e: m.aim, err });
  },

  /** The rest of a rippling broadside. */
  ripple(dt) {
    if (!this.queue.length) return;
    for (const q of this.queue)
      if ((q.t -= dt) <= 0 && q.s.alive && q.s.mounts.includes(q.m)) this.shoot(q.s, q.m, q.i, q.n, q.e, q.err);
    this.queue = this.queue.filter(q => q.t > 0);
  },

  shoot(s, m, i, n, e, err) {
    const g = m.m,
      R = g.range * s.rangeK,
      V = shotSpeed(s, g);
    let a = s.h + m.off,
      dist = R * 0.94;
    if (e && e.alive !== false && !e.dead) {
      // Aim where it will be when the shot arrives.
      const v = this.velOf(e, speed);
      let dx = e.x - s.x,
        dz = e.z - s.z;
      for (let k = 0; k < 3; k++) {
        const t = Math.hypot(dx, dz) / V;
        dx = e.x + v.x * t - s.x;
        dz = e.z + v.z * t - s.z;
      }
      const d = Math.hypot(dx, dz);
      a += clamp(wrap(Math.atan2(dx, dz) - a), -g.arc, g.arc);
      dist = g.kind === 'shell' ? clamp(d, 18, R) : g.pierce || g.alt ? R : clamp(d + 8, 24, R + 6);
    }
    a += gauss() * (err + g.spread);
    if (g.burst && n > 1 && g.kind === 'ball') a += (i / (n - 1) - 0.5) * g.spread * 1.6;
    this.launchBall(s, m, i, n, a, (dist / V) * (g.kind === 'shell' ? 1 : rnd(0.97, 1.05)));
  },

  /** Put a shot in the air. The browser calls this too, with the angle and life the server chose. */
  launchBall(s, m, i, n, a, life, V = shotSpeed(s, m.m)) {
    const g = m.m,
      across = n > 1 ? i / (n - 1) - 0.5 : 0,
      fx = Math.sin(s.h),
      fz = Math.cos(s.h);
    let f = s.len * 0.1, // where the gun sits on deck: forward, and toward starboard
      l = 0;
    if (g.at === 'side') {
      f = across * s.len * 1.15;
      l = m.side * s.wid;
    } else if (g.at !== 'top') {
      f = s.len * (g.at === 'bow' ? 0.92 : -0.95);
      l = across * s.wid * 1.1;
    }
    let x = s.x + fx * f - fz * l,
      z = s.z + fz * f + fx * l;
    if (g.at === 'top') {
      x += Math.sin(a) * 2;
      z += Math.cos(a) * 2;
      m.face = a;
    }
    this.balls.push({
      x,
      z,
      vx: Math.sin(a) * V,
      vz: Math.cos(a) * V,
      V,
      t: 0,
      life,
      y: 0,
      y0: this.height(x, z) + 1.6 + s.wid * 0.45 + (g.at === 'top' ? 2 : 0),
      own: s,
      dmg: g.dmg * s.dmgK,
      size: g.size,
      kind: g.kind,
      pierce: g.pierce || 1,
      splash: g.splash || 0,
      seen: null, // what a piercing shot already hit
      m,
      i,
    });
    if (this.replica && s === this.player) this.guess(this.balls[this.balls.length - 1]);
    this.ev('fire', { s, m, x, z, a, i, n, life, v: V, k: g.kind, size: g.size, alt: g.alt });
    const kick = (0.5 * g.size * g.size) / s.mass;
    s.vx -= Math.sin(a) * kick;
    s.vz -= Math.cos(a) * kick;
  },

  moveBalls(dt) {
    if (this.balls.length) this.balls = this.balls.filter(b => this.flyBall(b, dt));
  },

  /** False once the shot is over. */
  flyBall(b, dt) {
    b.t += dt;
    const c = this.current(b.x, b.z, flow),
      w = 0.25 * Math.min(1, 92 / b.V), // shots bend with the current, fast ones less
      parts = Math.max(1, Math.ceil((b.V * dt) / 5)),
      dx = ((b.vx + (c.tx + c.rx) * w) * dt) / parts,
      dz = ((b.vz + (c.tz + c.rz) * w) * dt) / parts;
    let out = false;
    for (let q = 0; q < parts && !out; q++) {
      b.x += dx;
      b.z += dz;
      if (b.kind !== 'shell') out = this.ballHits(b); // shells fly over everything
    }
    const f = b.t / b.life,
      arc = b.kind === 'shell' ? 10 + b.life * 13 : 1 + b.life * 3.4;
    b.y = lerp(b.y0, this.height(b.x, b.z), f) + Math.sin(f * Math.PI) * arc;
    if (out || f < 1) return !out;
    if (b.kind === 'ball') this.ev('splash', { x: b.x, z: b.z, k: b.size });
    if (b.kind === 'shell' && !this.replica) {
      this.ev('boom', { x: b.x, z: b.z, k: 0.8 }); // online, the server tells where it came down
      this.blast(b.x, b.z, b.splash, b.dmg, b.own);
    }
    return false;
  },

  /** True once the shot is used up. */
  ballHits(b) {
    const pad = 0.5 + b.size * 0.45,
      again = id => b.seen && b.seen.includes(id),
      spend = id => {
        (b.seen ??= []).push(id);
        return --b.pierce <= 0;
      };
    for (const e of this.ships) {
      const ax = e.x - b.x,
        az = e.z - b.z;
      if (ax > 19 || ax < -19 || az > 19 || az < -19 || e === b.own || !e.alive) continue;
      if (this.allies(b.own, e) || again(e.id) || pointGap(e, b.x, b.z) > e.wid + pad) continue;
      if (this.safe(e)) {
        this.ev('block', { x: b.x, y: b.y, z: b.z });
        return true;
      }
      if (this.replica) return this.touch(b, e);
      this.hurt(e, b.dmg, b.own, b.x, b.z, 'guns', b.kind === 'ball');
      if (spend(e.id)) return true;
    }
    for (const l of this.loot) {
      if (!l.maxHp || l.wait > 0) continue;
      const ax = l.x - b.x,
        az = l.z - b.z,
        R = l.wid + pad;
      if (ax > R || ax < -R || az > R || az < -R || ax * ax + az * az > R * R || l.dead || again(l.id)) continue;
      this.hurtLoot(l, b.dmg, b.own);
      this.ev('chip', { x: b.x, z: b.z, fire: b.kind === 'fire' });
      if (spend(l.id)) return true;
    }
    for (const a of this.kraken.arms) {
      if (!this.canHitArm(a) || again('a' + a.id) || Math.hypot(a.x - b.x, a.z - b.z) > a.wid + pad) continue;
      this.hurtArm(a, b.dmg, b.own);
      this.ev('gore', { x: b.x, y: b.y, z: b.z });
      if (spend('a' + a.id)) return true;
    }
    for (const k of this.skiffs) {
      if (k.own === b.own || this.allies(k.own, b.own) || Math.hypot(k.x - b.x, k.z - b.z) > 2 + pad) continue;
      k.hp -= b.dmg;
      if (b.kind !== 'fire') return true;
    }
    for (const o of this.solids) {
      const ax = o.x - b.x,
        az = o.z - b.z;
      if (ax * ax + az * az > o.r * o.r * 0.8) continue;
      this.ev('thud', { x: b.x, y: b.y, z: b.z });
      return true;
    }
    return false;
  },
};
