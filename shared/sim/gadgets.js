// Floating mines and the little attack boats some ships command.
import { TAU, gauss, wrap } from '../math.js';
import { pointGap } from './hulls.js';

const flow = {},
  speed = {};
const near = (a, b, d) => Math.abs(a.x - b.x) < d && Math.abs(a.z - b.z) < d;

export const gadgets = {
  dropMine(s, m) {
    m.t = m.m.reload * s.reloadK;
    let n = 0;
    for (const q of this.mines) if (q.own === s) n++;
    if (n >= m.m.max) return;
    this.ev('minelaid', { s });
    if (this.replica) return;
    const a = s.h + Math.PI + gauss() * 0.5;
    this.mines.push({
      id: this.newId(this.mines),
      x: s.x + Math.sin(a) * (s.len + 4),
      z: s.z + Math.cos(a) * (s.len + 4),
      own: s,
      t: 28,
      arm: 0.6,
      dmg: m.m.dmg * s.dmgK,
    });
  },

  driftMine(m, dt) {
    const c = this.current(m.x, m.z, flow);
    m.x += (c.tx + c.rx) * 0.25 * dt;
    m.z += (c.tz + c.rz) * 0.25 * dt;
    return c.r;
  },

  moveMines(dt) {
    if (!this.mines.length) return;
    this.mines = this.mines.filter(m => {
      m.t -= dt;
      m.arm -= dt;
      const r = this.driftMine(m, dt);
      if (m.t <= 0 || r < this.coreR() || !m.own.alive) return false;
      if (m.arm > 0 || !this.mineTouched(m)) return true;
      this.ev('boom', { x: m.x, z: m.z, k: 1 });
      this.blast(m.x, m.z, 11, m.dmg, m.own);
      return false;
    });
  },

  mineTouched(m) {
    for (const e of this.ships)
      if (e.alive && near(e, m, 24) && e !== m.own && !this.allies(m.own, e) && pointGap(e, m.x, m.z) < e.wid + 4.5)
        return true;
    for (const l of this.loot)
      if (l.maxHp && !(l.wait > 0) && near(l, m, 12) && Math.hypot(l.x - m.x, l.z - m.z) < l.wid + 2.5) return true;
    for (const a of this.kraken.arms)
      if (this.canHitArm(a) && Math.hypot(a.x - m.x, a.z - m.z) < a.wid + 4) return true;
    return false;
  },

  launch(s, x, z) {
    const g = s.mounts.find(m => m.m.kind === 'skiff');
    if (!g) return;
    let n = 0;
    for (const k of this.skiffs) if (k.own === s) n++;
    if (n >= g.m.max) return;
    this.ev('launch', { s });
    if (this.replica) return;
    this.skiffs.push({
      id: this.newId(this.skiffs),
      own: s,
      x,
      z,
      h: s.h,
      vx: 0,
      vz: 0,
      hp: 24 * (1 + 0.02 * s.level),
      dmg: g.m.dmg * s.dmgK,
      a: Math.random() * TAU, // where it circles while idle
      foe: null,
      look: 0,
      cd: 0,
    });
  },

  moveSkiffs(dt) {
    if (!this.skiffs.length) return;
    for (const k of this.skiffs) {
      k.cd -= dt;
      if ((k.look -= dt) <= 0) {
        k.look = 0.3;
        k.foe = this.skiffFoe(k, k.own);
      }
      this.rowSkiff(k, dt);
      if (Math.hypot(k.x, k.z) < this.coreR()) k.hp = 0;
      if (k.cd <= 0) this.skiffStrikes(k);
    }
    this.skiffs = this.skiffs.filter(k => {
      if (k.hp <= 0) this.ev('skiff', { x: k.x, z: k.z });
      return k.hp > 0;
    });
  },

  /** An enemy ship in reach of the mother ship, else an arm, else something to break. */
  skiffFoe(k, o) {
    const reach = o.reach * o.rangeK,
      f = o.bot && o.bot.foe;
    if (f && f.alive && Math.hypot(f.x - o.x, f.z - o.z) < reach) return f;
    let best = null,
      least = reach;
    for (const e of this.ships) {
      if (e === o || !e.alive || !near(e, o, reach) || this.safe(e) || this.allies(o, e)) continue;
      if (o.bot && !(o.sinceHit < 4 && e === o.lastBy && !this.minor(o, e))) continue;
      const d = Math.hypot(e.x - o.x, e.z - o.z);
      if (d < least && !this.hidden(e, d)) {
        least = d;
        best = e;
      }
    }
    if (best) return best;
    least = 95;
    for (const l of this.breakablesNear(o, 95)) {
      const d = Math.hypot(l.x - o.x, l.z - o.z) + Math.hypot(l.x - k.x, l.z - k.z) * 0.3;
      if (d < least) {
        least = d;
        best = l;
      }
    }
    return best;
  },

  rowSkiff(k, dt) {
    const e = k.foe,
      o = k.own;
    let tx, tz;
    if (e && e.alive !== false && !(e.wait > 0) && !e.dead && !(e.arm && !this.canHitArm(e))) {
      const v = this.velOf(e, speed),
        t = Math.hypot(e.x - k.x, e.z - k.z) / 48;
      tx = e.x + v.x * t;
      tz = e.z + v.z * t;
    } else {
      k.a += dt * 0.7;
      tx = o.x + Math.sin(k.a) * (o.len + 9);
      tz = o.z + Math.cos(k.a) * (o.len + 9);
    }
    const d = Math.hypot(tx - k.x, tz - k.z) || 1,
      sp = 44 * Math.min(1, d / 6),
      q = Math.min(1, dt * 3.2),
      c = this.current(k.x, k.z, flow);
    k.vx += (((tx - k.x) / d) * sp - k.vx) * q;
    k.vz += (((tz - k.z) / d) * sp - k.vz) * q;
    k.x += (k.vx + (c.tx + c.rx) * 0.8) * dt;
    k.z += (k.vz + (c.tz + c.rz) * 0.8) * dt;
    if (Math.hypot(k.vx, k.vz) > 3) k.h += wrap(Math.atan2(k.vx, k.vz) - k.h) * Math.min(1, dt * 7);
  },

  skiffStrikes(k) {
    const o = k.own,
      bounce = cost => {
        k.hp -= cost;
        k.cd = 0.5;
        k.vx *= -0.8;
        k.vz *= -0.8;
      };
    for (const s of this.ships) {
      if (s === o || !s.alive || !near(s, k, 18) || this.allies(o, s) || pointGap(s, k.x, k.z) > s.wid + 1.8) continue;
      this.hurt(s, k.dmg, o, k.x, k.z);
      bounce(13 + s.ram * 4);
      return;
    }
    const l = k.foe;
    if (!l || l.mounts || l.wait > 0 || l.dead || Math.hypot(l.x - k.x, l.z - k.z) > l.wid + 1.8) return;
    if (l.arm) this.hurtArm(l, k.dmg, o);
    else {
      this.hurtLoot(l, k.dmg, o);
      this.ev('chip', { x: k.x, z: k.z });
    }
    bounce(5);
  },
};
