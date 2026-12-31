// The browser's copy of an online sea. Ships, shots and cargo keep moving between messages,
// but only the server decides who gets hurt and who picks what up.
import { clamp, wrap } from '../math.js';

export const follow = {
  follow(dt) {
    this.t += dt;
    this.surgeT -= dt;
    this.sky.t -= dt;
    this.pearl.t -= dt;
    this.easeSurge(dt);
    this.findLeader();
    for (const s of this.ships) {
      if (!s.alive || s.away) continue; // away: too far for the server to tell us about
      const x = s.x,
        z = s.z,
        h = s.h;
      this.sail(s, dt);
      if (s === this.player) {
        this.berth(s, dt);
        this.guns(s, dt);
      } else this.towing(s, dt);
      if (s.net) this.settle(s, s.x - x, s.z - z, wrap(s.h - h), dt);
    }
    this.ripple(dt);
    this.collide(dt);
    this.moveEchoes(dt);
    this.moveLoot(dt);
    for (const m of this.mines) this.driftMine(m, dt);
    for (const k of this.skiffs) this.glideSkiff(k, dt);
    for (const a of this.kraken.arms) a.t += dt;
    if (this.kraken.t > 0) this.kraken.t -= dt;
    if (this.team) this.team.t = Math.max(0, this.team.t - dt);
    if (this.storm) this.stormGuess(dt);
    this.stepBolts(dt);
    this.stepEddies(dt);
    this.fade(dt);
  },

  /**
   * Ease a ship toward where the server says it is. That spot moves along with the ship,
   * so a late message never makes it stop and jump.
   */
  settle(s, dx, dz, dh, dt) {
    const n = s.net;
    n.x += dx;
    n.z += dz;
    n.h = wrap(n.h + dh);
    const ex = n.x - s.x,
      ez = n.z - s.z,
      far = ex * ex + ez * ez > 3600,
      q = far ? 1 : 1 - Math.exp(-dt * n.pace);
    s.x += ex * q;
    s.z += ez * q;
    s.h = wrap(s.h + wrap(n.h - s.h) * q);
  },

  glideSkiff(k, dt) {
    const n = k.net,
      q = Math.min(1, dt * 9);
    n.x += k.vx * dt;
    n.z += k.vz * dt;
    k.x += k.vx * dt + (n.x - k.x) * q;
    k.z += k.vz * dt + (n.z - k.z) * q;
    k.h += wrap(n.h - k.h) * q;
  },

  stormGuess(dt) {
    const S = this.storm;
    if (S.countdown > 0) S.countdown -= dt;
    if (S.t > 0) S.t -= dt;
    if (S.closing && S.r > S.to) S.r = clamp(S.r - S.rate * dt, S.to, 999);
  },
};
