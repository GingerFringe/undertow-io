// Battle royale: one life, a storm that closes in, and the whirlpool in the middle.
import { TAU, clamp, lerp, rnd } from '../math.js';
import { STORM } from '../modes.js';
import { WORLD } from '../rules.js';

export const royale = {
  setupRoyale() {
    // state: lobby, fight, over. r: the storm's edge now. from, to: where it was and where it is going.
    this.storm = { state: 'lobby', stage: 0, closing: false, t: 0, r: 740, from: 740, to: STORM[0].r, winner: null };
  },

  /** Spread everybody evenly around the edge and begin. */
  startRoyale() {
    const S = this.storm,
      list = this.ships.filter(s => s.alive);
    for (let i = list.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [list[i], list[j]] = [list[j], list[i]];
    }
    list.forEach((s, i) => {
      const a = (i / list.length) * TAU,
        r = rnd(520, 565);
      Object.assign(s, { x: Math.cos(a) * r, z: Math.sin(a) * r, h: Math.atan2(-Math.cos(a), -Math.sin(a)) });
      Object.assign(s, { vx: 0, vz: 0, w: 0, hp: s.maxHp, shield: 12, wind: 100, sinceHit: 99 });
      if (s.bot) s.bot.calm = rnd(25, 90);
    });
    this.field = list.length;
    S.state = 'fight';
    S.t = STORM[0].wait;
    this.ev('go', {});
  },

  /** Ships still floating. */
  afloat() {
    let n = 0;
    for (const s of this.ships) if (s.alive) n++;
    return n;
  },

  stepRoyale(dt) {
    const S = this.storm;
    if (S.state !== 'fight') {
      for (const s of this.ships) s.shield = Math.max(s.shield, 1); // nobody gets hurt before the start or after the end
      return;
    }
    this.closeStorm(dt);
    // The pull grows through the match, so the last fight is fast.
    this.surge = clamp(this.surge + dt * 0.004, 0, 0.9);
    const hurt = STORM[S.stage].hurt;
    for (const s of this.ships) {
      if (!s.alive || Math.hypot(s.x, s.z) < S.r) {
        s.stormy = 0;
        continue;
      }
      s.stormy = (s.stormy || 0) + dt;
      s.hp -= s.maxHp * hurt * dt;
      s.sinceHit = Math.min(s.sinceHit, 2); // no quick repairs in there
      if (s.hp <= 0 && this.afloat() > 1) this.sink(s, 'storm');
      else s.hp = Math.max(1, s.hp);
    }
    if (this.afloat() <= 1) this.endRoyale();
  },

  closeStorm(dt) {
    const S = this.storm,
      now = STORM[S.stage];
    S.t -= dt;
    if (S.closing) {
      S.r = lerp(S.to, S.from, clamp(S.t / now.close, 0, 1));
      if (S.t <= 0 && S.stage < STORM.length - 1) {
        S.stage++;
        Object.assign(S, { closing: false, t: STORM[S.stage].wait, from: S.to, to: STORM[S.stage].r });
        this.ev('stormset', {});
      }
    } else if (S.t <= 0) {
      Object.assign(S, { closing: true, t: now.close, from: S.r });
      this.ev('storm', {});
      if (S.stage === 2 || S.stage === 4) this.wakeKraken();
    }
  },

  endRoyale() {
    const S = this.storm,
      win = this.ships.find(s => s.alive) || null;
    S.state = 'over';
    S.t = 0;
    S.winner = win;
    if (win) win.place = 1;
    this.ev('win', { s: win });
  },

  /** How deep into the storm a point is; below zero is calm water. */
  stormDepth(x, z) {
    return this.storm && this.storm.state === 'fight' ? Math.hypot(x, z) - this.storm.r : -WORLD.R;
  },
};
