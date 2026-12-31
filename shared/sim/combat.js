// Who can be hurt, what happens when they are, and what a win pays.
import { clamp, rnd } from '../math.js';
import { RELIC, WORLD, need } from '../rules.js';
import { SHIPS } from '../ships.js';
import { pointGap } from './hulls.js';

const AFLOAT = 200; // gold earned on this voyage before a captain counts as a real prize

export const combat = {
  /** Fresh ships and ships resting in a harbor cannot be hurt. */
  safe(s) {
    if (this.replica && s !== this.player) return !!s.flagSafe;
    return s.shield > 0 || s.immortal || this.locked(s);
  },

  /** Protected by a harbor, which also means it may not shoot. */
  locked(s) {
    return !!s.port && s.harborT < WORLD.harborGrace && !this.storm;
  },

  /** Cloaked, or inside smoke, and not close by. */
  hidden(s, d = 99) {
    if (s.cloak > 0.6 && d > 42) return true;
    return d > 30 && this.smokes.some(k => Math.hypot(k.x - s.x, k.z - s.z) < k.r);
  },

  /** Returns true if it hurt. "by" is the attacker, or null for the sea itself. shot: a cannonball did it. */
  hurt(e, dmg, by, x = e.x, z = e.z, how = 'guns', shot = false) {
    if (!e.alive || this.safe(e) || (by && this.allies(by, e))) return false;
    e.sinceHit = 0;
    e.cloak = Math.min(e.cloak, 0.3);
    if (this.replica) {
      this.ev('graze', { s: e, by, x, z }); // only the look of it: the server decides the damage
      return true;
    }
    // Stray shots from giants go easy on small captains.
    if (by && by.bot && by.bot.foe !== e && this.minor(by, e)) dmg *= 0.25;
    if (by) dmg *= this.underdog(by, e);
    e.hp -= dmg;
    if (by && by !== e) {
      e.lastBy = by;
      e.lastT = this.t;
    }
    this.ev('hit', { s: e, dmg, by, x, z, shot, dx: x - e.x, dz: z - e.z });
    if (e.bot && by && !e.npc && !e.bot.foe && by.alive && this.angers(e, by, dmg)) {
      e.bot.foe = by;
      e.bot.foeT = 10;
      e.bot.think = 0;
    }
    if (e.hp <= 0) this.sink(e, how);
    return true;
  },

  /** Small ships hit giants harder: nothing extra up to 1.5 times their level, half as much again from 3 times. */
  underdog(by, e) {
    return by.npc || e.npc ? 1 : 1 + 0.5 * clamp((e.level / by.level - 1.5) / 1.5, 0, 1);
  },

  /** Big bots shrug off a scratch from a much smaller person, so a stray shot is not a death sentence. */
  minor(e, by) {
    return by.isPlayer && e.level > by.level + 5;
  },

  angers(e, by, dmg) {
    if (!this.minor(e, by)) return true;
    const b = e.bot;
    if (this.t - b.sore > 12) b.pain = 0;
    b.sore = this.t;
    b.pain += dmg;
    return b.pain > e.maxHp * 0.22;
  },

  /** how: guns, kraken, storm, bolt or eddy. */
  sink(e, how) {
    if (!e.alive) return;
    const by = e.lastBy && this.t - e.lastT < 10 && e.lastBy.alive ? e.lastBy : null;
    if (this.storm) e.place = this.afloat();
    e.alive = false;
    e.hp = 0;
    e.how = how;
    e.killer = by;
    if (how !== 'kraken')
      for (let i = 0; i < e.relics; i++) this.addLoot(RELIC, e.x + rnd(-9, 9), e.z + rnd(-9, 9), { ttl: 40 });
    e.relics = 0;
    this.losePearl(e);
    if (by) this.payKill(by, e);
    this.skiffs = this.skiffs.filter(k => k.own !== e);
    this.ev('sink', { s: e, by, how });
    e.respawn = e.npc ? 14 : rnd(4, 9);
  },

  /**
   * One kill is worth four levels at most, and less if the other ship was far smaller.
   * The richest captain, and whoever sank you last, pay half as much again.
   */
  payKill(by, e) {
    by.kills++;
    // Someone who has only just set sail counts no more than a bot, so sinking a friend over and over does not pay.
    by.log[e.isPlayer && e.log.gold >= AFLOAT ? 'people' : 'bots']++;
    const cap = need(by.level + 4) - need(by.level),
      fair = clamp((1.5 * (e.level + 10)) / by.level, 0.25, 1),
      base = e.npc ? 90 : Math.min(25 + e.xp * 0.3, 5000, cap) * fair,
      bounty = e === this.leader && !e.npc ? Math.round(base * 0.5) : 0,
      revenge = e === by.grudge ? Math.round(base * 0.5) : 0,
      n = base + bounty + revenge;
    if (revenge) by.grudge = null;
    this.ev('kill', { s: by, e, bounty, revenge, n: Math.round(n * (this.rules.goldRate || 1)) });
    this.gain(by, n, e.x, e.z);
    if (!by.team) return;
    for (const o of this.ships)
      if (o.alive && this.allies(o, by) && Math.hypot(o.x - e.x, o.z - e.z) < 170) this.gain(o, n * 0.4, e.x, e.z);
  },

  /** Mines and mortar shells: full damage close in, half at the edge. */
  blast(x, z, R, dmg, own) {
    for (const o of this.ships) {
      if (!o.alive || o === own || this.allies(own, o)) continue;
      const d = pointGap(o, x, z) - o.wid;
      if (d < R) this.hurt(o, dmg * (d < R * 0.45 ? 1 : 0.55), own, o.x, o.z);
    }
    for (const l of this.loot)
      if (l.maxHp && !(l.wait > 0) && Math.hypot(l.x - x, l.z - z) < R + l.wid) this.hurtLoot(l, dmg, own);
    for (const a of this.kraken.arms) if (Math.hypot(a.x - x, a.z - z) < R + a.wid) this.hurtArm(a, dmg, own);
    for (const k of this.skiffs)
      if (k.own !== own && !this.allies(own, k.own) && Math.hypot(k.x - x, k.z - z) < R) k.hp -= dmg;
  },

  useAbility(s) {
    const b = SHIPS[s.kind];
    if (!b.ability || s.cd > 0 || this.locked(s)) return false;
    if (b.ability === 'harpoon' && !this.throwHarpoon(s)) return false;
    if (b.ability === 'charge') {
      s.charge = 1.2;
      this.ev('charge', { s });
    }
    if (b.ability === 'broadside') for (const m of s.mounts) this.fireMount(s, m, s.bot ? 0.06 : 0.02, 1.4);
    if (b.ability === 'smoke') {
      this.smokes.push({ x: s.x, z: s.z, r: 24, t: 5.5 });
      s.wind = Math.min(100, s.wind + 40);
      this.ev('smoke', { s, x: s.x, z: s.z });
    }
    s.shield = 0;
    s.cd = b.cd;
    return true;
  },

  throwHarpoon(s) {
    let e = null,
      near = 85;
    for (const o of this.ships) {
      if (o === s || !o.alive || this.safe(o) || this.allies(s, o) || (s.bot && o !== s.bot.foe)) continue;
      const d = Math.hypot(o.x - s.x, o.z - s.z);
      if (d < near) {
        near = d;
        e = o;
      }
    }
    if (!e) return false;
    s.tow = { e, t: 2.8 };
    this.hurt(e, 16 * s.dmgK, s);
    this.ev('harpoon', { s, e });
    return true;
  },

  /** A harpooned ship is slowed and dragged closer. */
  towing(s, dt) {
    if (!s.tow) return;
    const e = s.tow.e,
      dx = s.x - e.x,
      dz = s.z - e.z,
      d = Math.hypot(dx, dz) || 1;
    s.tow.t -= dt;
    if (s.tow.t <= 0 || !e.alive || d > 120 || this.safe(e)) {
      s.tow = null;
      return;
    }
    e.slow = 0.2;
    if (d <= 22) return;
    const k = (30 * dt) / Math.sqrt(e.mass) / d;
    e.vx += dx * k;
    e.vz += dz * k;
  },
};
