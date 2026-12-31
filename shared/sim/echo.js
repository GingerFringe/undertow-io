// Online, every shot exists twice: the real one on the server and its picture in the browser. This keeps the two
// together. Your own guns go off at once, then follow the server's shot. A ball that reaches a ship waits a blink
// for the server's word, so the splinters, the sound and the damage all come at the same moment.
import { clamp, wrap } from '../math.js';
import { pointGap } from './hulls.js';

const PATIENCE = 0.14, // seconds a ball at a hull waits to hear whether it hit
  SLOW = 0.4, // how much slower a ball may fly to fall in step
  FAST = 1.2; // and how much faster

export const echo = {
  lag: 0, // seconds between doing something and hearing back about it

  moveEchoes(dt) {
    this.balls = this.balls.filter(b => {
      if (b.held) return this.wait(b, dt);
      if (b.word && ((b.word.t -= dt) <= 0 || b.t + dt >= b.life)) return !this.land(b);
      return this.flyBall(b, this.pace(b, dt)) || !!b.held;
    });
  },

  /** How far a ball moves on in this frame. One that is ahead of the server's flies a little slower, unnoticed. */
  pace(b, dt) {
    if (b.bend) {
      const q = 1 - Math.exp(-dt * 12);
      b.x += b.bend.x * q;
      b.z += b.bend.z * q;
      b.bend.x *= 1 - q;
      b.bend.z *= 1 - q;
    }
    const back = clamp(b.ahead || 0, -FAST * dt, SLOW * dt);
    b.ahead -= back;
    return dt - back;
  },

  /* ---------- Shots ---------- */

  /** One of your guns went off on this screen. The server's shot is still to come. */
  guess(b) {
    b.guess = true;
    b.born = this.t;
    b.ahead = this.lag;
  },

  /**
   * The server's word about a shot of yours. ready: when the gun can fire again.
   * age: how far that shot has come, seen from the moment its damage will be told.
   */
  fired(m, i, a, life, V, ready, age) {
    const left = this.t - this.lag - age, // when this screen should have fired it
      slack = clamp(m.m.reload * 0.45, 0.06, 0.45);
    let b = null;
    for (const o of this.balls) {
      const off = Math.abs(o.born - left);
      if (o.guess && o.m === m && (o.i === i || m.m.alt) && off < (b ? Math.abs(b.born - left) : slack)) b = o;
    }
    this.reloaded(m, ready);
    if (m.m.alt) m.n = b ? (m.n + i - b.i + m.m.n) % m.m.n : i;
    if (!b) return this.relaunch(this.player, m, i, a, life, V, age);
    // Bend its path onto the real one. This early they are still almost the same.
    const gone = b.V * b.t,
      vx = Math.sin(a) * b.V,
      vz = Math.cos(a) * b.V;
    if (Math.abs(wrap(a - Math.atan2(b.vx, b.vz))) < 0.6)
      b.bend = { x: ((vx - b.vx) / b.V) * gone, z: ((vz - b.vz) / b.V) * gone };
    Object.assign(b, { vx, vz, life, ahead: b.t - age, guess: false });
  },

  /** Keep a gun's reload in step, so holding fire never drifts away from the server. */
  reloaded(m, ready) {
    const time = m.m.reload * this.player.reloadK;
    let off = ready - m.t;
    if (time < this.lag * 2 + 0.1) off -= Math.round(off / time) * time; // it has fired again since
    m.t += off;
  },

  /** A shot from the server for which this screen has no ball yet. */
  relaunch(s, m, i, a, life, V, age) {
    const { vx, vz } = s;
    this.launchBall(s, m, i, Math.max(m.m.n, i + 1), a, life, V);
    Object.assign(s, { vx, vz }); // the server's numbers for the ship already have the kick in them
    const b = this.balls[this.balls.length - 1];
    b.x += b.vx * age;
    b.z += b.vz * age;
    b.t = age;
    b.guess = false;
    b.ahead = 0;
  },

  /* ---------- Hits ---------- */

  /** A ball meets a ship on this screen. True once the ball is gone. */
  touch(b, e) {
    if (b.kind === 'fire' || (b.own !== this.player && e !== this.player)) {
      this.hurt(e, b.dmg, b.own, b.x, b.z); // only the look of it
      return this.spend(b, e);
    }
    if (!b.word) b.held = { e, t: 0, x: b.x - e.x, z: b.z - e.z };
    else if (b.word.e === e) return this.land(b);
    return !!b.held;
  },

  /** A ball at a hull. False once it is gone. */
  wait(b, dt) {
    const h = b.held;
    if (b.word) return !this.land(b);
    h.t += dt;
    b.x = h.e.x + h.x;
    b.z = h.e.z + h.z;
    if (h.t < PATIENCE + Math.max(0, b.ahead)) return true;
    this.ev('splash', { x: b.x, z: b.z, k: b.size }); // it fell just short after all
    return false;
  },

  /** The server says a shot hit. Show it when the ball gets there, or now if there is no such ball in sight. */
  hitBy(e, by, dmg, x, z) {
    const word = { e, by, dmg, x, z, t: 0 };
    let b = null,
      least = 1e9;
    for (const o of this.balls) {
      if (o.own !== by || o.kind !== 'ball' || o.word || o.seen?.includes(e.id)) continue;
      const d = Math.hypot(e.x + x - o.x, e.z + z - o.z) + (o.guess ? 12 : 0);
      if (d < least && d < 9 + o.V * 0.16) {
        least = d;
        b = o;
      }
    }
    if (!b) return this.strike(word);
    word.t = clamp((pointGap(e, b.x, b.z) - e.wid) / b.V, 0, PATIENCE);
    b.word = word;
  },

  /** True once the ball is used up. */
  land(b) {
    const { e } = b.word;
    this.strike(b.word);
    b.word = b.held = null;
    return this.spend(b, e);
  },

  spend(b, e) {
    (b.seen ??= []).push(e.id);
    return --b.pierce <= 0;
  },

  strike({ e, by, dmg, x, z }) {
    e.sinceHit = 0;
    e.cloak = Math.min(e.cloak, 0.3);
    this.ev('hit', { s: e, by, dmg, x: e.x + x, z: e.z + z });
  },
};
