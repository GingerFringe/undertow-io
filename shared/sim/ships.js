// Making ships, leveling them up and changing what they are.
import { TAU, clamp, pick, rnd } from '../math.js';
import { BOT_NAMES, COLORS, STATS, gives, grown, need, statCap } from '../rules.js';
import { SHIPS, TIERS, next } from '../ships.js';
import { newBrain } from './bots.js';

const SIDES = [1, -1];

// What each kind of ship likes to upgrade. Words that appear twice are twice as likely.
export const LIKES = {
  broad: 'hull power power reload reload sails range rudder repair',
  bow: 'power power reload reload range sails hull repair',
  turret: 'hull power power reload reload sails repair range',
  ram: 'ram ram hull hull sails sails repair rudder',
  flame: 'hull hull power power reload sails ram repair',
  mine: 'power power reload hull hull sails repair',
  mortar: 'power power reload reload range hull sails',
  skiff: 'power power reload reload hull sails repair',
};
for (const role in LIKES) LIKES[role] = LIKES[role].split(' ');

export const ships = {
  makeShip(o) {
    const s = {
      id: this.newId(this.ships),
      name: 'Ship',
      color: COLORS[0],
      skin: '',
      trail: '', // see extras.js
      boom: '',
      kind: 'rowboat',
      team: 0,
      alive: true,
      isPlayer: false, // steered by a person
      npc: false, // a trader
      bot: null, // what a bot is thinking
      born: this.t,
      // Where it is and how it moves
      x: 0,
      z: 0,
      h: 0,
      vx: 0,
      vz: 0,
      w: 0,
      fwd: 0,
      net: null, // where the server says it is (browser only)
      input: { steer: 0, boost: false, brake: false, fire: false },
      wind: 100,
      // Growth
      level: 1,
      xp: 0,
      points: 0,
      stats: Object.fromEntries(STATS.map(q => [q.id, 0])),
      choose: false,
      relics: 0,
      pearl: false,
      kills: 0,
      raised: 0, // how often it was bought back from the sea
      peak: 0, // the most gold it ever had
      sailed: [], // every kind of ship it has been
      grudge: null, // whoever sank this captain last
      // Everything earned on this voyage. The server turns it into coins.
      log: { gold: 0, people: 0, bots: 0, arms: 0, relics: 0, pearls: 0, breaks: 0 },
      // Fighting
      mounts: [],
      aim: null,
      cd: 0,
      charge: 0,
      slow: 0,
      shield: 4,
      immortal: false, // see owner.js
      cloak: 0,
      tow: null,
      ramT: 0,
      sinceHit: 99,
      sinceFire: 9,
      lastBy: null,
      truce: 0,
      // Harbor
      port: null,
      harborT: 0,
      harborOut: 99,
      ...o,
    };
    this.refit(s, true);
    this.ships.push(s);
    return s;
  },

  /** Work out a ship's numbers again after its kind, level or upgrades changed. */
  refit(s, full) {
    const b = SHIPS[s.kind],
      u = s.stats,
      old = s.maxHp || b.hp;
    s.len = b.len;
    s.wid = b.wid;
    s.mass = b.mass;
    s.role = b.role;
    s.maxHp = Math.round(b.hp * (1 + 0.1 * u.hull) * (1 + 0.012 * (grown(s.level) - 1)));
    s.speed = b.speed * (1 + 0.025 * u.sails);
    s.turn = b.turn * (1 + 0.05 * u.rudder);
    s.pull = 1 - 0.035 * u.rudder;
    s.dmgK = (1 + 0.09 * u.power) * b.bal;
    s.reloadK = Math.pow(0.95, u.reload);
    s.rangeK = 1 + 0.04 * u.range;
    s.ram = b.ram * (1 + 0.13 * u.ram) * (b.role === 'ram' ? b.bal : 1);
    s.regen = 0.011 + 0.0055 * u.repair;
    s.hp = full ? s.maxHp : Math.min(s.maxHp, (s.hp * s.maxHp) / old);
    if (s.fit !== s.kind) this.mountGuns(s, b);
  },

  mountGuns(s, b) {
    s.fit = s.kind;
    s.mounts = [];
    s.aim = null;
    const add = (m, side, off) => s.mounts.push({ i: s.mounts.length, m, side, off, t: 0.4, n: 0, aim: null });
    for (const m of b.guns) {
      if (m.at === 'side') for (const d of SIDES) add(m, d, (-d * Math.PI) / 2);
      else add(m, 0, m.at === 'stern' ? Math.PI : 0);
    }
    s.reach = Math.max(0, ...b.guns.filter(m => m.kind !== 'mine').map(m => m.range));
  },

  /** A spot near the edge, sailing past the middle with the current, so doing nothing at first is safe. */
  outerSpot(team = 0) {
    const homes = team ? this.ports.filter(p => p.team === team) : this.ports,
      a = pick(homes).a + rnd(-0.4, 0.4),
      r = rnd(540, 600),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      { tx, tz } = this.current(x, z, {}),
      inward = rnd(0.55, 0.85) * Math.hypot(tx, tz);
    return { x, z, h: Math.atan2(tx - Math.cos(a) * inward, tz - Math.sin(a) * inward) };
  },

  /** The outer spot with the least trouble around it. */
  quietSpot(team = 0) {
    let best = null,
      least = 1e9;
    for (let i = 0; i < 14; i++) {
      const p = this.outerSpot(team);
      let trouble = 0;
      for (const s of this.ships) {
        if (!s.alive || (team && s.team === team)) continue;
        trouble += (s.level + 2) / (20 + Math.hypot(s.x - p.x, s.z - p.z));
      }
      if (trouble < least) {
        least = trouble;
        best = p;
      }
    }
    return best;
  },

  /** A person's ship. */
  addCaptain(name, look = {}, xp = 0, o = {}) {
    for (const s of this.ships)
      if (s.bot && !s.npc && s.name.toLowerCase() === name.toLowerCase()) {
        s.name = this.freeName(name);
        this.ev('rename', { s });
      }
    const team = o.team || 0,
      s = this.makeShip({ name, ...look, isPlayer: true, shield: 8, ...this.quietSpot(team), ...o });
    if (this.rules.startLevel) xp = Math.max(xp, need(this.rules.startLevel));
    const quiet = this.events.length;
    if (xp) this.gain(s, xp);
    this.events.length = quiet;
    s.log.gold = 0;
    s.hp = s.maxHp;
    return s;
  },

  /** The captain at this screen (practice only). */
  addPlayer(name, look, xp = 0, o = {}) {
    if (this.player) this.drop(this.player);
    return (this.player = this.addCaptain(name, look, xp, o));
  },

  /** Buy a sunk ship back: the same ship, level and upgrades, but the gold is gone. */
  raise(s, price) {
    s.xp -= price;
    s.raised++;
    s.grudge = s.killer;
    Object.assign(s, { alive: true, hp: s.maxHp, shield: 10, wind: 100, sinceHit: 99, sinceFire: 9 });
    Object.assign(s, { vx: 0, vz: 0, w: 0, cd: 0, charge: 0, slow: 0, cloak: 0, stormy: 0 });
    Object.assign(s, { tow: null, port: null, harborT: 0, lastBy: null, killer: null, how: undefined });
    Object.assign(s, this.quietSpot(s.team));
    this.ev('raise', { s });
  },

  drop(s) {
    s.alive = false;
    this.losePearl(s);
    this.ships = this.ships.filter(q => q !== s);
    this.skiffs = this.skiffs.filter(k => k.own !== s);
    this.mines = this.mines.filter(m => m.own !== s);
  },

  freeName(not = '') {
    const used = new Set(this.ships.map(s => s.name));
    return pick(BOT_NAMES.filter(n => n !== not && !used.has(n))) || 'Drifter';
  },

  addBot(level = 1) {
    const team = this.team ? this.smallTeam() : 0,
      s = this.makeShip({
        name: this.freeName(),
        color: pick(COLORS),
        bot: newBrain(),
        team,
        ...this.outerSpot(team),
      }),
      quiet = this.events.length;
    if (level > 1) {
      this.gain(s, need(level) + rnd(0, 0.8) * (need(level + 1) - need(level)));
      if (this.opt.kind) this.become(s, this.opt.kind(s));
      s.hp = s.maxHp;
      const a = Math.random() * TAU,
        r = rnd(230, 560);
      if (!team) Object.assign(s, { x: Math.cos(a) * r, z: Math.sin(a) * r });
    }
    s.log.gold = 0;
    this.events.length = quiet; // nobody needs to hear how it got to that level
    return s;
  },

  addTrader() {
    const a = Math.random() * TAU,
      r = rnd(330, 540),
      d = Math.random() < 0.7 ? 1 : -1;
    return this.makeShip({
      name: 'Trader',
      color: '#d8c79a',
      kind: 'trader',
      npc: true,
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      shield: 0,
      level: 6,
      bot: { trader: true, r, d, think: 0 },
    });
  },

  /** Take sunk bots off the sea and send new ones out, keeping room for people. */
  replaceSunk() {
    if (!this.ships.some(s => s.gone)) return;
    const gone = this.ships.filter(s => s.gone);
    this.ships = this.ships.filter(s => !s.gone);
    if (this.rules.oneLife) return;
    for (const g of gone) {
      if (g.npc) this.addTrader();
      else if (this.opt.level) this.addBot(this.opt.level);
      else if (this.wantsBots() > 0) this.addBot(this.newBotLevel());
    }
  },

  newBotLevel() {
    const top = Math.max(0, ...this.ships.map(s => (s.isPlayer ? s.level : 0))) || 14;
    return 1 + ((Math.pow(Math.random(), 1.6) * clamp(top * 1.12, 20, 75)) | 0);
  },

  /** How many bots are missing. Below zero means too many. */
  wantsBots() {
    let people = 0,
      robots = 0;
    for (const s of this.ships) {
      if (s.isPlayer) people++;
      else if (!s.npc) robots++;
    }
    return Math.max(this.rules.minBots, (this.opt.ships ?? this.rules.ships) - people) - robots;
  },

  /** After someone joined or left: add a bot, or retire one that nobody is looking at. */
  balanceBots() {
    let want = this.wantsBots();
    for (; want > 0; want--) this.addBot(this.newBotLevel());
    for (; want < 0; want++) {
      let best = null,
        most = -1;
      for (const s of this.ships) {
        if (!s.bot || s.npc) continue;
        let near = 1e9;
        for (const p of this.ships) if (p.isPlayer && p.alive) near = Math.min(near, Math.hypot(p.x - s.x, p.z - s.z));
        const extra = this.team && s.team === this.bigTeam() ? 400 : 0;
        if (near + extra > most) {
          most = near + extra;
          best = s;
        }
      }
      if (best) this.drop(best);
    }
  },

  gain(s, n, x, z) {
    if (s.npc || n <= 0) return;
    if (x !== undefined) {
      n *= this.rules.goldRate || 1;
      this.ev('gold', { s, n: Math.round(n), x, z });
      s.log.gold += n;
      if (this.team && s.team) this.team.score[s.team] += n;
    }
    s.xp += n;
    s.peak = Math.max(s.peak, s.xp);
    while (s.level < (this.opt.level || Infinity) && s.xp >= need(s.level + 1)) {
      s.level++;
      s.points += gives(s.level);
      this.refit(s);
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.1);
      this.ev('level', { s });
      if (s.bot) {
        while (this.canChoose(s)) this.become(s, pick(next(s.kind)));
        this.botSpend(s);
      } else s.choose = this.canChoose(s);
    }
  },

  canChoose(s) {
    const t = SHIPS[s.kind].tier + 1;
    return t < TIERS.length && s.level >= TIERS[t] && next(s.kind).length > 0;
  },

  become(s, kind) {
    const f = s.hp / s.maxHp;
    s.kind = kind;
    s.sailed.push(kind);
    this.refit(s);
    s.hp = s.maxHp * clamp(f + 0.35, 0, 1);
    s.cd = 1;
    s.choose = !s.bot && this.canChoose(s);
    this.skiffs = this.skiffs.filter(k => k.own !== s);
    this.ev('become', { s });
  },

  upgrade(s, id) {
    if (s.points < 1 || !Object.hasOwn(s.stats, id) || s.stats[id] >= statCap(s.level)) return false;
    s.points--;
    s.stats[id]++;
    this.refit(s);
    this.ev('upgrade', { s, id });
    return true;
  },

  botSpend(s) {
    let n = 0;
    while (s.points && n++ < 60) this.upgrade(s, n > 40 ? pick(STATS).id : pick(LIKES[s.role]));
  },
};
