// Weather: rain with a strong wind, thunderstorms with real lightning, and waters full of small whirlpools.
import { TAU, clamp, gauss, pick, rnd } from '../math.js';
import { CRATES, WRECK } from '../rules.js';

// How long each kind lasts, in seconds.
const LASTS = { clear: [80, 135], rain: [60, 80], thunder: [55, 75], rough: [50, 65] },
  WILD = ['rain', 'thunder', 'rough'];
export const BOLT = {
  warn: 1.5, // seconds between the mark on the water and the strike
  r: 12,
  bite: 0.2, // share of a full hull
};
export const EDDY = {
  r: 80, // how far it pulls
  eye: 15, // inside this it breaks ships
  bite: 0.09, // share of a full hull each second in there
};
const WIND = 1.6; // boosting comes back this much faster in rain

export const weather = {
  setupSky() {
    this.sky = { kind: 'clear', t: rnd(45, 75) };
    this.bolts = []; // marks where lightning is about to strike: { x, z, t }
    this.eddies = []; // small whirlpools: { x, z, t, life }
  },

  /** How fast the wind comes back. */
  windRate() {
    return 13 * (this.sky.kind === 'rain' || this.sky.kind === 'thunder' ? WIND : 1);
  },

  stepSky(dt) {
    const K = this.sky;
    if ((K.t -= dt) <= 0) this.turnSky();
    if (K.kind === 'thunder' && (K.next = (K.next ?? 2) - dt) <= 0) {
      K.next = rnd(0.45, 1.2);
      this.aimBolt();
    }
  },

  /** Clear and wild weather take turns, and the same kind never comes twice in a row. */
  turnSky(kind = this.sky.kind === 'clear' ? pick(WILD.filter(k => k !== this.lastSky)) : 'clear') {
    if (kind !== 'clear') this.lastSky = kind;
    this.sky = { kind, t: rnd(...LASTS[kind]) };
    if (kind === 'rough') this.openEddies(this.sky.t);
    this.ev('sky', { kind });
  },

  /* ---------- Lightning ---------- */

  /** Near a ship, where it will be in a moment. Steering away is always enough. */
  aimBolt() {
    const list = this.ships.filter(s => s.alive && !s.npc && !this.safe(s));
    if (!list.length) return;
    const s = pick(list),
      x = s.x + s.vx * BOLT.warn * 0.8 + gauss() * 11,
      z = s.z + s.vz * BOLT.warn * 0.8 + gauss() * 11;
    this.bolts.push({ x, z, t: BOLT.warn });
    this.ev('bolt', { x, z });
  },

  stepBolts(dt) {
    if (!this.bolts.length) return;
    for (const b of this.bolts) {
      if ((b.t -= dt) > 0) continue;
      this.ev('strike', { x: b.x, z: b.z });
      if (this.replica) continue;
      for (const s of this.ships)
        if (s.alive && Math.hypot(s.x - b.x, s.z - b.z) < BOLT.r + s.wid)
          this.hurt(s, s.maxHp * BOLT.bite, null, s.x, s.z, 'bolt');
    }
    this.bolts = this.bolts.filter(b => b.t > 0);
  },

  /* ---------- Small whirlpools ---------- */

  /** Four of them, spread around the sea, each with something worth the risk. */
  openEddies(seconds) {
    const a0 = Math.random() * TAU;
    for (let i = 0; i < 4; i++)
      for (let tries = 0; tries < 12; tries++) {
        const a = a0 + ((i + rnd(-0.25, 0.25)) / 4) * TAU,
          r = rnd(300, 510),
          x = Math.cos(a) * r,
          z = Math.sin(a) * r;
        if (this.solids.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 52)) continue;
        this.eddies.push({ x, z, t: seconds, life: seconds });
        for (let j = 0; j < 4; j++) {
          const q = (j / 4) * TAU;
          this.addLoot(j ? CRATES : WRECK, x + Math.cos(q) * 30, z + Math.sin(q) * 30, { ttl: seconds });
        }
        break;
      }
  },

  /** 0 when it opens or closes, 1 in between. */
  eddyForce(e) {
    return clamp(Math.min((e.life - e.t) / 5, e.t / 4), 0, 1);
  },

  stepEddies(dt) {
    if (!this.eddies.length) return;
    for (const e of this.eddies) {
      e.t -= dt;
      if (this.replica) continue;
      const bite = EDDY.bite * this.eddyForce(e) * dt;
      for (const s of this.ships) {
        if (!s.alive || s.npc || Math.abs(s.x - e.x) > EDDY.eye || Math.abs(s.z - e.z) > EDDY.eye || this.safe(s))
          continue;
        s.hp -= s.maxHp * bite;
        s.sinceHit = Math.min(s.sinceHit, 3);
        if (s.hp <= 0) this.sink(s, 'eddy');
      }
    }
    this.eddies = this.eddies.filter(e => e.t > 0);
  },

  /** Adds what the small whirlpools do to a current. */
  stirCurrent(x, z, out) {
    for (const e of this.eddies) {
      const dx = x - e.x,
        dz = z - e.z;
      if (dx > EDDY.r || dx < -EDDY.r || dz > EDDY.r || dz < -EDDY.r) continue;
      const d = Math.hypot(dx, dz);
      if (d >= EDDY.r || d < 0.5) continue;
      const k = (this.eddyForce(e) * (1 - d / EDDY.r) * Math.min(1, d / 12)) / d;
      out.tx += (-dz * 27 - dx * 19) * k;
      out.tz += (dx * 27 - dz * 19) * k;
    }
  },
};
