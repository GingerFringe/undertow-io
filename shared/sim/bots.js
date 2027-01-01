// How bot captains think: what to go for, how to fight, and how to stay out of trouble.
import { clamp, lerp, rnd, smooth, wrap } from '../math.js';
import { DUCK, PEARL, PEARL_WORTH, RELIC, RELICS, need, relicGold } from '../rules.js';
import { SHIPS } from '../ships.js';
import { suck } from './sea.js';
import { BOLT, EDDY } from './weather.js';

const flow = {},
  speed = {},
  goal = { x: 0, z: 0 };
const NONE = [];

export const newBrain = () => ({
  nerve: rnd(0.2, 1), // timid to reckless
  skill: rnd(0.35, 1),
  goal: 'farm', // farm, fight or port
  target: null,
  foe: null,
  foeT: 0,
  calm: rnd(0, 30), // seconds before it looks for a fight again
  think: rnd(0, 0.3),
  react: 0,
  kite: 0,
  deep: 160, // stays farther from the middle than this
  sore: -99,
  pain: 0,
});

export const bots = {
  /** The distance from the middle where a ship can no longer get away. */
  noReturn(s, k) {
    const surge = Math.max(this.surge, this.phase === 'warn' ? 1 : 0);
    let r = 86;
    while (r < 260 && suck(r, surge) * s.pull > s.speed * k) r += 6;
    return r;
  },

  /** Rough damage per second, to judge a fight. */
  dps(s) {
    const key = s.level + s.kind;
    if (s.dpsFor === key) return s.dps;
    const b = SHIPS[s.kind],
      fire = b.guns.reduce((sum, g) => sum + (g.dmg * (g.alt ? 1 : g.n)) / g.reload, 0);
    s.dpsFor = key;
    s.dps = (fire * s.dmgK) / s.reloadK + (b.role === 'ram' ? s.ram * 7 : 0) + 3;
    return s.dps;
  },

  botThings(s) {
    const l = s.bot.target;
    if (s.bot.trader || !l || !l.maxHp || l.wait > 0 || l.dead) return NONE;
    if (l.arm && !this.canHitArm(l)) return NONE;
    return [l];
  },

  think(s) {
    const b = s.bot,
      health = s.hp / s.maxHp;
    b.deep = this.noReturn(s, 0.33) + 12 + 16 * (1 - b.nerve);
    b.hunts = b.nerve > 0.55 && s.level > 16; // brave enough to fight the kraken
    if (this.kraken.state !== 'sleep' && !b.hunts && !this.storm) b.deep = Math.max(b.deep, 300);
    if (this.storm) b.deep = Math.min(b.deep, Math.max(95, this.storm.r - 45));
    this.dropFoe(s, b);
    if (!b.foe && b.calm <= 0 && health > (this.storm ? 0.4 : 0.5)) {
      b.foe = this.findFoe(s, b);
      b.foeT = rnd(9, 16);
    }
    const run = health < 0.36 + 0.14 * (1 - b.nerve);
    if (this.storm) {
      if (run) b.foe = null;
      b.goal = b.foe ? 'fight' : 'farm';
    } else if (run || s.pearl || s.relics >= RELICS || (b.goal === 'port' && (s.relics > 0 || health < 0.85))) {
      b.goal = 'port';
      if (run || s.pearl) b.foe = null;
      b.target = this.nearPort(s);
      return;
    } else b.goal = b.foe ? 'fight' : 'farm';
    if (b.goal === 'farm') b.target = this.findLoot(s, b);
  },

  dropFoe(s, b) {
    const e = b.foe;
    if (!e) return;
    const far = Math.hypot(e.x - s.x, e.z - s.z) > (e.pearl ? 330 : 150) + s.reach;
    if (e.alive && b.foeT > 0 && !far && !this.safe(e) && !this.hidden(e, 60)) return;
    if (e.isPlayer) e.truce = this.t + (this.storm ? 6 : e.level < 18 ? 34 : 14);
    b.foe = null;
    b.calm = this.storm ? this.patience() : rnd(14, 45);
  },

  /** Battle royale starts slowly, so everyone has time to grow, and ends in a hurry. */
  patience() {
    const early = clamp(1 - this.storm.stage / 3, 0, 1);
    return rnd(2, 9) + rnd(16, 45) * early;
  },

  /** The ship most worth fighting, or null. Goes easy on new captains, and never gangs up on one person. */
  findFoe(s, b) {
    const me = s.hp * this.dps(s),
      reach = 95 + s.reach * 0.6,
      gang = e => this.ships.reduce((n, o) => n + (o.bot && o.bot.foe === e ? 1 : 0), 0);
    let best = null,
      most = this.storm && this.storm.stage > 1 ? 0.12 : 0.3;
    for (const e of this.ships) {
      if (e === s || !e.alive || this.allies(s, e) || this.safe(e)) continue;
      const d = Math.hypot(e.x - s.x, e.z - s.z);
      if (d > (e.pearl ? 280 : reach) || this.hidden(e, d)) continue;
      if (e.isPlayer) {
        const young = e.level < 18;
        if (this.t < e.truce || this.t - e.born < 40) continue;
        if (s.level > e.level + (young ? 4 : 9) || gang(e) >= (e.pearl ? 3 : young ? 1 : 2)) continue;
      }
      const odds = (me / (e.hp * this.dps(e) + 1)) * clamp((e.level / s.level) * 1.5 - 0.35, 0, 1),
        prize = e.npc ? 0.35 : clamp((e.xp * 0.3) / (need(s.level + 1) - need(s.level) + 40), 0, 0.7);
      let score = b.nerve * 0.5 * clamp(odds, 0, 1.5) + prize - d / 330;
      if (e === this.leader) score += 0.15;
      if (e.pearl) score += 0.5;
      if (Math.hypot(e.x, e.z) < b.deep) score -= 1;
      if (score > most) {
        most = score;
        best = e;
      }
    }
    return best;
  },

  nearPort(s) {
    let best = null,
      least = 1e9;
    for (const p of this.ports) {
      if (p.team && p.team !== s.team) continue;
      const against = s.x * p.z - s.z * p.x < 0 ? 60 : 0, // sailing against the current takes longer
        d = Math.hypot(p.x - s.x, p.z - s.z) + against;
      if (d < least) {
        least = d;
        best = p;
      }
    }
    return best;
  },

  /** The loot that pays best for the time it takes. */
  findLoot(s, b) {
    const dps = this.dps(s),
      reach = s.reach * 0.6,
      edge = this.storm ? this.storm.to + 20 : 999;
    let best = null,
      most = 0;
    const weigh = (l, value, r) => {
      const dx = l.x - s.x,
        dz = l.z - s.z,
        d = Math.sqrt(dx * dx + dz * dz),
        sail = Math.max(0, d - (l.maxHp ? reach : 0)) / 24,
        ahead = d > 1 ? (dx * Math.sin(s.h) + dz * Math.cos(s.h)) / d : 1;
      let score = (value / (1.2 + sail + (l.hp / dps) * 1.4)) * (1 + 0.3 * ahead);
      if (l === b.target) score *= 1.5;
      if (score > most && r < edge) {
        most = score;
        best = l;
      }
    };
    for (const l of this.loot) {
      if (l.wait > 0 || l.dead || l.k === DUCK) continue; // the duck is for people
      if (Math.abs(l.x - s.x) + Math.abs(l.z - s.z) > (l.k === PEARL ? 520 : 330)) continue;
      const r = Math.hypot(l.x, l.z),
        prize = l.k === RELIC ? 0.4 : l.k === PEARL ? 0.55 * PEARL_WORTH : 0; // it still has to be carried home
      if (r > b.deep + (l.maxHp ? 10 : 0)) weigh(l, prize ? relicGold(s.level) * prize : l.gold, r);
    }
    if (b.hunts) for (const a of this.kraken.arms) if (this.canHitArm(a)) weigh(a, a.maxHp * 0.9, Math.hypot(a.x, a.z));
    if (best) return best;
    const a = Math.atan2(s.z, s.x) + 0.6,
      r = clamp(Math.hypot(s.x, s.z), b.deep + 60, Math.max(b.deep + 60, Math.min(460, edge - 40)));
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  },

  /** Where to steer in a fight. It depends on where the guns are. Writes into "goal". */
  engage(s, e) {
    const I = s.input,
      ability = SHIPS[s.kind].ability,
      ship = !!e.mounts,
      dx = e.x - s.x,
      dz = e.z - s.z,
      d = Math.hypot(dx, dz),
      to = Math.atan2(dx, dz),
      R = s.reach * s.rangeK,
      side = wrap(to - s.h) > 0 ? 1 : -1,
      v = this.velOf(e, speed);
    const heading = a => {
      goal.x = Math.sin(a) * 60;
      goal.z = Math.cos(a) * 60;
    };
    const lead = t => {
      goal.x = dx + v.x * t;
      goal.z = dz + v.z * t;
    };
    const circle = want => heading(to - side * (Math.PI / 2 - clamp((d - want) / 40, -0.75, 0.9)));

    if (s.role === 'ram') {
      lead(d / 45);
      const off = Math.abs(wrap(Math.atan2(goal.x, goal.z) - s.h));
      if (ship && ability === 'charge' && d < 60 && off < 0.3) this.useAbility(s);
      if (ship && off < 0.5 && s.wind > 25) I.boost = true;
    } else if (s.role === 'flame') {
      if (d < 22 && ship) circle(20);
      else lead(d / 50);
      if (d > 50 && s.wind > 40) I.boost = true;
      if (ship && ability && d < 50) this.useAbility(s);
    } else if (s.role === 'bow') {
      if (d < R * 0.3 && ship) {
        heading(to + Math.PI + side * 0.5);
        s.bot.kite = 1.6;
      } else if (s.bot.kite > 0) heading(to + Math.PI + side * 0.6);
      else {
        lead(d / 90);
        if (d < R * 0.6) I.brake = true;
      }
    } else if (s.role === 'mine') {
      if (ship && d < 60) heading(to + Math.PI * 0.8 * side);
      else circle(50);
      if (d < 40 && ship && s.sinceHit < 2) this.useAbility(s);
    } else if (d > R * 0.85) {
      lead(d / 60);
      if (d > R && s.wind > 45) I.boost = true;
    } else circle(R * (s.role === 'mortar' ? 0.7 : s.role === 'skiff' ? 0.75 : 0.45));

    if (s.bot.react > 0) return;
    s.bot.react = rnd(0.2, 0.5);
    if (s.cd > 0 || !ship) return;
    if (ability === 'broadside' && s.mounts.some(m => m.aim)) this.useAbility(s);
    if (ability === 'harpoon' && d < 75) this.useAbility(s);
  },

  drive(s, dt) {
    const I = s.input,
      b = s.bot;
    I.boost = I.brake = false;
    if (b.trader) {
      const a = Math.atan2(s.z, s.x) + b.d * 0.25;
      goal.x = Math.cos(a) * b.r - s.x;
      goal.z = Math.sin(a) * b.r - s.z;
    } else {
      b.foeT -= dt;
      b.calm -= dt;
      b.react -= dt;
      b.kite -= dt;
      if ((b.think -= dt) <= 0) {
        b.think = rnd(0.25, 0.42);
        this.think(s);
      }
      if (b.goal === 'fight' && b.foe) this.engage(s, b.foe);
      else if (b.goal === 'farm' && b.target && b.target.maxHp) this.engage(s, b.target);
      else this.head(s, b);
      this.botFires(s, b, dt);
    }
    this.steer(s, b);
  },

  head(s, b) {
    const q = b.target || { x: 0, z: 400 };
    goal.x = q.x - s.x;
    goal.z = q.z - s.z;
    if (b.goal !== 'port') return;
    if (Math.hypot(goal.x, goal.z) < 24) s.input.brake = true;
    else if (s.wind > 55 && s.sinceHit < 6) s.input.boost = true;
    if (SHIPS[s.kind].ability === 'smoke' && s.sinceHit < 2) this.useAbility(s);
  },

  botFires(s, b, dt) {
    for (const m of s.mounts) {
      if (m.t > 0) continue;
      if (m.m.kind === 'mine') {
        const foe = b.foe && Math.hypot(b.foe.x - s.x, b.foe.z - s.z) < 70;
        if (foe || s.sinceHit < 4) this.fireMount(s, m, 0);
        continue;
      }
      if (!m.aim) continue;
      m.hold = (m.hold ?? (m.m.alt ? 0 : rnd(0.05, 0.4))) - dt; // people do not react at once either
      if (m.hold > 0) continue;
      m.hold = undefined;
      this.fireMount(s, m, m.aim.mounts ? this.botError(b, m, m.aim) : 0.02);
    }
  },

  /** Bots miss new captains more often. */
  botError(b, m, e) {
    const kind = e.isPlayer ? lerp(1.9, 1.1, clamp(e.level / 30, 0, 1)) : 1;
    return lerp(0.13, 0.05, b.skill) * (m.m.range > 150 ? 0.45 : 1) * kind;
  },

  /** Turn toward "goal", minus the current, and away from anything dangerous. */
  steer(s, b) {
    const I = s.input,
      c = this.current(s.x, s.z, flow),
      r = c.r,
      sp = s.speed * 0.9,
      L = Math.hypot(goal.x, goal.z) || 1,
      fx = Math.sin(s.h),
      fz = Math.cos(s.h);
    let gx = (goal.x / L) * sp - (c.tx + c.rx) * 0.9,
      gz = (goal.z / L) * sp - (c.tz + c.rz) * 0.9;
    const away = (x, z, k) => {
      gx += x * sp * k;
      gz += z * sp * k;
    };
    // The middle
    const deep = b.trader ? 200 : b.deep,
      k = smooth(deep + 30, deep, r);
    if (k > 0) {
      away((s.x / r) * 2.6 - (s.z / r) * 0.4, (s.z / r) * 2.6 + (s.x / r) * 0.4, k);
      if (k > 0.5) {
        I.brake = false;
        if (s.wind > 8) I.boost = true;
      }
    }
    // The storm
    if (this.storm && this.storm.state === 'fight') {
      const edge = this.storm.closing ? Math.max(this.storm.to, this.storm.r - 60) : this.storm.r,
        out = smooth(edge - 55, edge - 15, r);
      if (out > 0) away(-s.x / r, -s.z / r, out * 3);
      if (r > this.storm.r - 10 && s.wind > 8) I.boost = true;
    }
    // Rocks and islands
    for (const o of this.solids) {
      const ox = o.x - s.x,
        oz = o.z - s.z;
      if (Math.abs(ox) + Math.abs(oz) > 110) continue;
      const d = Math.hypot(ox, oz),
        room = o.r + s.len + 30;
      if (ox * fx + oz * fz < -4 || d > room) continue;
      const w = (room - d) / 30,
        q = ox * fz - oz * fx > 0 ? -1 : 1;
      away(fz * q * 1.6 - (ox / d) * 0.6, -fx * q * 1.6 - (oz / d) * 0.6, w);
    }
    for (const e of this.eddies) {
      const ox = e.x - s.x,
        oz = e.z - s.z,
        d = Math.hypot(ox, oz);
      if (d < EDDY.r * 0.8 && d > 1) away(-ox / d, -oz / d, (1 - d / EDDY.r) * 3.2);
    }
    if (!b.trader) this.avoidTraps(s, b, away);
    if (s.stuck > 1.2) {
      gx = -s.x;
      gz = -s.z;
    }
    I.steer = clamp(-wrap(Math.atan2(gx, gz) - s.h) * 2.2, -1, 1);
  },

  avoidTraps(s, b, away) {
    if (s.role !== 'ram')
      for (const m of this.mines) {
        const ox = m.x - s.x,
          oz = m.z - s.z;
        if (m.own === s || Math.abs(ox) > 30 || Math.abs(oz) > 30) continue;
        const d = Math.hypot(ox, oz);
        if (d < 30) away(-ox / d, -oz / d, 0.8 * b.skill);
      }
    for (const q of this.bolts) {
      const ox = q.x - s.x,
        oz = q.z - s.z,
        d = Math.hypot(ox, oz) || 1;
      if (d < BOLT.r + s.len && q.t < 0.5 + 0.8 * b.skill) away(-ox / d, -oz / d, 1.6);
    }
    for (const a of this.kraken.arms) {
      if (a.s !== 'windup' || a.t < 0.55 - 0.4 * b.skill || !this.underSlam(a, s.x, s.z, 8)) continue;
      const side = (s.x - a.x) * Math.cos(a.h) - (s.z - a.z) * Math.sin(a.h) > 0 ? 1 : -1;
      away(Math.cos(a.h) * side, -Math.sin(a.h) * side, 3);
      if (s.wind > 5) s.input.boost = true;
    }
  },
};
