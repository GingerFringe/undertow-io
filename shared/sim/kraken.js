// The kraken lives in the hole in the middle. Gold and relics near the middle tempt it.
// When it wakes, its arms come up around greedy captains. Cut them all and it leaves its hoard behind.
import { TAU, clamp, pick, rnd, smooth, wrap } from '../math.js';
import { CRATES, RELIC, WRECK } from '../rules.js';

export const KRAKEN = {
  arms: 5, // how many have to be cut to beat it
  stir: 9, // seconds of warning
  awake: 50, // seconds it hunts
  rest: 100, // seconds it always sleeps between hunts
  reach: 46, // how far an arm can slam
  wide: 7, // half the width of the water a slam covers
  windup: 1.15, // seconds to get out of the way
  bite: 0.2, // share of a full hull one slam takes
};
const LAST = { rise: 1.3, windup: KRAKEN.windup, slam: 0.75, sink: 1.1, cut: 1.6 };

export const kraken = {
  setupKraken() {
    // greed runs from 0 to 1. cut: arms lost so far. arms: the ones above water.
    this.kraken = { state: 'sleep', t: 60, greed: 0, cut: 0, arms: [], growled: false };
  },

  wakeKraken() {
    const K = this.kraken;
    if (K.state !== 'sleep') return;
    Object.assign(K, { state: 'stir', t: KRAKEN.stir, greed: 1, cut: 0 });
    this.ev('stir', {});
  },

  stepKraken(dt) {
    const K = this.kraken;
    K.t -= dt;
    if (K.state === 'sleep') {
      if (!this.storm) this.tempt(dt);
      this.moveArms(dt);
      return;
    }
    if (K.state === 'stir') {
      if (K.t > 0) return;
      K.state = 'awake';
      K.t = KRAKEN.awake;
      this.ev('wake', {});
    }
    // Send up arms until enough are out. Cut ones do not come back.
    const alive = K.arms.filter(a => a.s !== 'cut' && a.s !== 'sink').length;
    if (K.t > 4 && alive + K.cut < KRAKEN.arms && (K.next = (K.next || 0) - dt) <= 0) {
      K.next = 0.7;
      this.raiseArm();
    }
    this.moveArms(dt);
    if (K.cut >= KRAKEN.arms) this.beatKraken();
    else if (K.t <= 0) this.restKraken();
  },

  /** Every ship near the middle tempts it, most of all the ones with relics and a lot of gold. */
  tempt(dt) {
    const K = this.kraken;
    let pull = 0.2;
    for (const s of this.ships) {
      if (!s.alive || s.npc) continue;
      const near = smooth(320, 210, Math.hypot(s.x, s.z));
      if (near > 0) pull += near * (0.3 + s.relics * 0.9 + Math.min(1.6, s.xp / 12000));
    }
    K.greed = Math.min(1, K.greed + dt * 0.0016 * pull);
    if (K.greed > 0.75 && !K.growled) {
      K.growled = true;
      this.ev('growl', {});
    }
    if (K.greed >= 1 && K.t <= 0) this.wakeKraken();
  },

  restKraken(rest = KRAKEN.rest) {
    Object.assign(this.kraken, { state: 'sleep', t: rest, greed: 0, growled: false });
    for (const a of this.kraken.arms) if (a.s !== 'cut') this.armState(a, 'sink');
    this.ev('rest', {});
  },

  beatKraken() {
    const last = this.kraken.arms.at(-1),
      a0 = last ? Math.atan2(last.z, last.x) : Math.random() * TAU,
      drop = (k, da, r) => this.addLoot(k, Math.cos(a0 + da) * r, Math.sin(a0 + da) * r, { still: 25, ttl: 45 });
    for (let i = 0; i < 3; i++) drop(RELIC, (i - 1) * 0.12, 215 + i * 6);
    for (let i = 0; i < 4; i++) drop(WRECK, (i - 1.5) * 0.2, 245);
    for (let i = 0; i < 6; i++) drop(CRATES, (i - 2.5) * 0.14, 195 + (i % 2) * 14);
    this.restKraken(KRAKEN.rest + 60);
    this.ev('beaten', { x: Math.cos(a0) * 215, z: Math.sin(a0) * 215 });
  },

  /** Ships the kraken can reach right now. */
  prey() {
    return this.ships.filter(s => {
      if (!s.alive || this.safe(s)) return false;
      const r = Math.hypot(s.x, s.z);
      return r > 60 && r < 330;
    });
  },

  raiseArm() {
    const list = this.prey(),
      s = list.length ? pick(list) : null;
    // Come up ahead of the ship, never on top of it, and never out in the shallows.
    let a = Math.random() * TAU,
      r = rnd(170, 230);
    if (s) {
      const turn = s.h + rnd(-1, 1),
        x = s.x + Math.sin(turn) * rnd(26, 40),
        z = s.z + Math.cos(turn) * rnd(26, 40);
      a = Math.atan2(z, x);
      r = clamp(Math.hypot(x, z), 125, 300);
    }
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    if (this.solids.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 14)) return;
    const hp = 260 + 13 * (s ? s.level : 15);
    this.kraken.arms.push({
      id: this.newId(this.kraken.arms),
      arm: true,
      s: 'rise', // rise, idle, windup, slam, sink, cut
      t: 0,
      x,
      z,
      h: a + Math.PI,
      wid: 3.4,
      len: 3.4,
      hp,
      maxHp: hp,
      cool: 0,
      idle: 0,
      hits: new Map(), // damage by ship, to share out the gold
    });
  },

  armState(a, s) {
    a.s = s;
    a.t = 0;
  },

  canHitArm(a) {
    return a.s === 'idle' || a.s === 'windup' || a.s === 'slam';
  },

  moveArms(dt) {
    const arms = this.kraken.arms;
    if (!arms.length) return;
    for (const a of arms) {
      a.t += dt;
      const done = a.t >= LAST[a.s];
      if (a.s === 'rise' && done) this.armState(a, 'idle');
      else if (a.s === 'idle') this.armHunts(a, dt);
      else if (a.s === 'windup' && done) {
        this.armState(a, 'slam');
        this.slam(a);
      } else if (a.s === 'slam' && done) {
        this.armState(a, 'idle');
        a.cool = rnd(1.3, 2.4);
      } else if ((a.s === 'sink' || a.s === 'cut') && done) a.gone = true;
    }
    if (arms.some(a => a.gone)) this.kraken.arms = arms.filter(a => !a.gone);
  },

  armHunts(a, dt) {
    let foe = null,
      near = KRAKEN.reach + 6;
    for (const s of this.ships) {
      if (!s.alive || Math.abs(s.x - a.x) > 60 || Math.abs(s.z - a.z) > 60 || this.safe(s)) continue;
      const d = Math.hypot(s.x - a.x, s.z - a.z);
      if (d < near) {
        near = d;
        foe = s;
      }
    }
    a.cool -= dt;
    if (!foe) {
      a.idle += dt;
      if (a.idle > 5) this.armState(a, 'sink'); // nobody here: come up somewhere else
      return;
    }
    a.idle = 0;
    const want = Math.atan2(foe.x + foe.vx * 0.45 - a.x, foe.z + foe.vz * 0.45 - a.z);
    a.h = wrap(a.h + clamp(wrap(want - a.h), -dt * 2.6, dt * 2.6));
    if (a.cool > 0 || Math.abs(wrap(want - a.h)) > 0.25) return;
    this.armState(a, 'windup');
    this.ev('windup', { a });
  },

  /** Is this point under the arm when it comes down? */
  underSlam(a, x, z, pad = 0) {
    const fx = Math.sin(a.h),
      fz = Math.cos(a.h),
      f = (x - a.x) * fx + (z - a.z) * fz,
      l = (x - a.x) * fz - (z - a.z) * fx;
    return f > -pad && f < KRAKEN.reach + pad && Math.abs(l) < KRAKEN.wide + pad;
  },

  slam(a) {
    this.ev('slam', { x: a.x, z: a.z, h: a.h });
    for (const s of this.ships) {
      if (!s.alive || !this.underSlam(a, s.x, s.z, s.wid * 0.6)) continue;
      const side = (s.x - a.x) * Math.cos(a.h) - (s.z - a.z) * Math.sin(a.h) > 0 ? 1 : -1;
      if (!this.hurt(s, s.maxHp * KRAKEN.bite, null, s.x, s.z, 'kraken')) continue;
      s.vx += Math.cos(a.h) * side * 26;
      s.vz -= Math.sin(a.h) * side * 26;
      s.slow = 1.2;
    }
    for (const l of this.loot)
      if (l.maxHp && !(l.wait > 0) && this.underSlam(a, l.x, l.z, l.wid)) this.hurtLoot(l, 90, null);
  },

  hurtArm(a, dmg, by) {
    if (!this.canHitArm(a)) return;
    a.sore = this.t;
    if (this.replica) return;
    a.hp -= dmg;
    if (by) {
      a.hits.set(by, (a.hits.get(by) || 0) + dmg);
      this.ev('armhit', { a, dmg, by });
    }
    if (a.hp > 0) return;
    this.armState(a, 'cut');
    this.kraken.cut++;
    this.ev('cut', { a, x: a.x, z: a.z, left: KRAKEN.arms - this.kraken.cut });
    for (const [s, d] of a.hits) {
      const share = d / a.maxHp;
      if (!s.alive || share < 0.05) continue;
      this.gain(s, a.maxHp * 0.95 * Math.min(1, share), a.x, a.z);
      if (share >= 0.15) s.log.arms++;
    }
  },
};
