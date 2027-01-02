// The browser's side of an online sea. It keeps a copy of the game running between messages,
// steers your own ship at once, and quietly corrects it when the server says otherwise.
import { clamp, lerp, wrap } from '../../shared/math.js';
import {
  ARM_STATES,
  C,
  E,
  HOW,
  HULL,
  RELOAD,
  Reader,
  S,
  STEER_STEPS,
  TICK,
  VERSION,
  cargoKind,
} from '../../shared/protocol.js';
import { DUCK, HULK, STATS } from '../../shared/rules.js';
import { KINDS } from '../../shared/ships.js';
import { Sim } from '../../shared/sim/index.js';
import { KRAKEN } from '../../shared/sim/kraken.js';
import { BOLT } from '../../shared/sim/weather.js';

const OWN_FATE = new Set(['sink', 'raise', 'win']); // what a captain must hear about, even after a nap
const MESSAGE_MS = 100, // how often the server sends
  SILENT = 1700, // a ship we have not heard about for this long has sailed out of range
  DEAF = 7000, // a server that says nothing for this long is gone, even if the browser has not noticed
  RETRY = [200, 700, 1500, 2500, 3500, 4500, 5000, 6000, 8000, 8000]; // waits between tries after losing the connection

export class OnlineSea {
  /**
   * on: { sea, deal, over, coins, no, lost, back, watch } are called when those things happen. line: a connection that is
   * open already, see client/ahead.js.
   */
  constructor(url, hello, on, line) {
    Object.assign(this, { url, hello, on });
    this.sim = null;
    this.online = true;
    this.ping = 0;
    this.closed = false;
    this.tries = 0;
    this.connect(line);
  }

  /* ---------- Connection ---------- */

  connect(line) {
    const ws = (this.ws = line?.readyState < 2 ? line : new WebSocket(this.url)),
      join = () => ws.send(JSON.stringify({ t: 'join', v: VERSION, exact: true, key: this.key, ...this.hello }));
    ws.binaryType = 'arraybuffer';
    this.track = []; // where your ship was, moment by moment
    this.sent = new Float64Array(256); // when each input left
    this.seq = 0;
    this.lastSent = 0;
    this.lastInput = { steer: 0, flags: 0 };
    this.offset = null; // your clock minus the server's
    this.turn = -1;
    this.told = Infinity; // when the server last said something
    ws.onmessage = e => (typeof e.data === 'string' ? this.text(JSON.parse(e.data)) : this.binary(e.data));
    ws.onclose = () => this.dropped(ws);
    if (ws.readyState === 1) join();
    else ws.onopen = join;
  }

  dropped(ws) {
    if (this.closed || ws !== this.ws) return;
    if (!this.key || this.tries >= RETRY.length) {
      this.closed = true;
      this.on.no(this.key ? 'lost' : 'connect');
      return;
    }
    if (!this.tries) this.on.lost();
    this.retry = setTimeout(() => this.connect(), RETRY[this.tries++]);
  }

  close() {
    this.closed = true;
    clearTimeout(this.retry);
    this.say('leave');
    this.ws.close();
  }

  send(...bytes) {
    if (this.ws.readyState === 1) this.ws.send(new Uint8Array(bytes));
  }

  /* ---------- What you do ---------- */

  /**
   * Call every frame with what the captain wants. Only changes are sent, plus a sign of life every second. Buttons go
   * out at once and big turns almost at once, but tiny turns may wait a moment: free hosting counts every message.
   */
  steer(want) {
    const now = performance.now(),
      steer = Math.round(clamp(want.steer, -1, 1) * STEER_STEPS),
      flags = (want.boost ? 1 : 0) | (want.brake ? 2 : 0) | (want.fire ? 4 : 0),
      last = this.lastInput,
      turned = Math.abs(steer - last.steer),
      patience = flags !== last.flags ? 45 : turned > 2 ? 90 : turned ? 220 : 1000;
    if (now - this.lastSent < patience) return;
    this.lastInput = { steer, flags };
    this.lastSent = now;
    this.seq = (this.seq + 1) & 255;
    this.sent[this.seq] = now;
    this.send(C.INPUT, this.seq, steer & 255, flags);
    const p = this.sim.player;
    if (p) Object.assign(p.input, { ...want, steer: steer / STEER_STEPS });
  }

  /** Nobody at the wheel: sail straight on. */
  drift() {
    this.lastSent = 0;
    if (this.sim) this.steer({ steer: 0, boost: false, brake: false, fire: false });
  }

  /** The page was asleep. Take the server's word for where everything is, and skip the noise of what was missed. */
  wakeUp() {
    this.fresh = true;
    if (this.told < Infinity) this.told = performance.now();
    if (this.sim) this.sim.events = this.sim.events.filter(e => OWN_FATE.has(e.t) && e.s === this.sim.player);
  }

  ability() {
    if (!this.sim.useAbility(this.sim.player)) return false;
    this.usedAt = performance.now();
    this.send(C.ABILITY);
    return true;
  }
  upgrade(i) {
    this.send(C.UPGRADE, i);
  }
  choose(kind) {
    this.send(C.CHOOSE, KINDS.indexOf(kind));
  }
  emote(n) {
    this.send(C.EMOTE, n);
  }
  watchNext() {
    this.send(C.WATCH);
  }
  again() {
    this.say('again');
  }
  /** Pay to have your sunk ship back, or let it go. */
  raise(yes) {
    this.say(yes ? 'raise' : 'let go');
  }
  /** For the owner of the game, see shared/sim/owner.js. */
  command(order) {
    this.say('dev', order);
  }
  say(t, more) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ t, ...more }));
  }

  /* ---------- Time ---------- */

  step(dt) {
    const { sim } = this,
      n = Math.max(1, Math.ceil(dt / 0.034));
    for (let i = 0; i < n; i++) sim.step(dt / n);
    const p = sim.player,
      now = performance.now();
    if (p && p.alive && p.net) {
      this.track.push({ at: now, x: p.net.x, z: p.net.z, h: p.net.h, vx: p.vx, vz: p.vz, w: p.w });
      while (this.track.length > 2 && now - this.track[0].at > 1500) this.track.shift();
    }
    for (const s of sim.ships) if (s !== p && s.alive && !s.away && now - s.heard > SILENT) this.sendAway(s);
    if (now - this.told > DEAF) this.hangUp();
  }

  /** The line is dead. Do not wait minutes for the browser to say so. */
  hangUp() {
    const { ws } = this;
    ws.onmessage = ws.onclose = null;
    ws.close();
    this.told = Infinity;
    this.dropped(ws);
  }

  /** Out of range: parked far off the map, where nothing can touch or see it. */
  sendAway(s) {
    s.away = true;
    s.x = s.z = 1e6;
    s.net = null;
  }

  /* ---------- Text messages ---------- */

  text(m) {
    switch (m.t) {
      case 'welcome': {
        const late = !!this.key && this.key !== m.key; // the old seat was gone, so this is a new voyage
        this.key = m.key;
        this.code = m.code;
        this.mode = m.mode;
        this.secret = m.secret;
        this.newSea(m);
        if (this.tries) this.on.back(late);
        this.tries = 0;
        break;
      }
      case 'sea':
        this.newSea(m);
        break;
      case 'you':
        this.beCaptain(m.id, m.at);
        this.on.sea(this.sim, false);
        break;
      case 'ships':
        for (const id of m.gone) this.forget(id);
        for (const d of m.add) this.meet(d);
        break;
      case 'news':
        this.setWeather(m.now);
        if (m.e === 'rename' && this.ships.has(m.id)) this.ships.get(m.id).name = m.name;
        if (m.e === 'raise') this.raised(m.id);
        this.sim.ev(m.e, { ...m, t: m.e, s: this.ships.get(m.id) });
        break;
      case 'over':
      case 'deal':
      case 'coins':
      case 'watch':
        this.on[m.t](m);
        break;
      case 'no':
        this.closed = true;
        this.on.no(m.why);
        break;
    }
  }

  newSea(m) {
    const sim = (this.sim = new Sim({ mode: this.mode, replica: true }));
    sim.t = m.time;
    this.ships = new Map();
    this.cargo = new Map();
    this.track = [];
    for (const d of m.ships) this.meet(d);
    for (const [id, k, x, z, hp, still, duck] of m.cargo) this.addCargo(id, cargoKind(k | duck), x, z, hp, still);
    this.setWeather(m.now);
    this.beCaptain(m.you, m.at);
    this.on.sea(sim, true);
  }

  meet(d) {
    if (this.ships.has(d.i)) return;
    const s = this.sim.makeShip({
      id: d.i,
      name: d.n,
      color: d.c,
      skin: d.s,
      trail: d.w || '',
      boom: d.b || '',
      kind: d.k,
      level: d.l,
      team: d.t,
      xp: d.x,
      isPlayer: !!d.p,
      npc: !!d.npc,
      alive: !d.sunk,
      shield: 0,
      heard: 0,
    });
    this.sendAway(s);
    if (d.sunk) [s.x, s.z] = d.sunk;
    this.ships.set(d.i, s);
  }

  /** Someone's sunk ship is back on the water. */
  raised(id) {
    const s = this.ships.get(id);
    if (!s) return;
    Object.assign(s, { alive: true, shield: 0, tow: null, port: null });
    if (s === this.sim.player) this.beCaptain(id);
    else this.sendAway(s);
  }

  forget(id) {
    const s = this.ships.get(id);
    if (!s) return;
    this.ships.delete(id);
    this.sim.drop(s);
  }

  /** at: where your ship is, as [x, z, h], so that the first picture can show it. */
  beCaptain(id, at) {
    const s = this.ships.get(id) || null;
    this.sim.player = s;
    this.track = [];
    this.fresh = true; // the next message places the ship, without any smoothing
    if (s) s.away = false;
    if (s && at) [s.x, s.z, s.h] = at;
  }

  setWeather(w) {
    const { sim } = this;
    Object.assign(sim, { phase: w.phase, surgeT: w.surgeT, surge: w.surge });
    sim.wrecks = w.wrecks.map(q => sim.wrecks.find(o => o.id === q.id) || q);
    Object.assign(sim.kraken, w.kraken);
    Object.assign(sim, { sky: w.sky, eddies: w.sky.eddies });
    sim.pearl = { ...w.pearl, own: this.ships.get(w.pearl.own) || null };
    for (const s of sim.ships) s.pearl = s === sim.pearl.own;
    if (w.team) sim.team = w.team;
    if (w.storm) {
      sim.storm = { ...w.storm, rate: w.storm.closing && w.storm.t > 0 ? (w.storm.r - w.storm.to) / w.storm.t : 0 };
      sim.field = w.storm.field;
    }
  }

  addCargo(id, k, x, z, hp, still) {
    const l = this.sim.makeLoot(k, x, z, { id, still: still ? 20 : 0 });
    if (l.maxHp) l.hp = hp;
    this.sim.loot.push(l);
    this.cargo.set(id, l);
    return l;
  }

  /* ---------- Movement messages ---------- */

  binary(data) {
    if (!this.sim) return;
    const r = new Reader(data),
      now = (this.told = performance.now()),
      turn = r.u16(),
      ack = r.u8(),
      age = r.u16();
    this.turn = this.turn < 0 ? turn : this.turn + ((turn - this.turn) & 65535);
    // Work out which moment of yours this message describes: the time your last input left, plus how long
    // the server had been using it. Averaged, because single messages arrive a little early or late.
    const server = this.turn * MESSAGE_MS;
    if (this.sent[ack] && age < 60e3) {
      const sample = this.sent[ack] + age - server;
      if (this.offset === null || Math.abs(sample - this.offset) > 250) this.offset = sample;
      else if (ack !== this.acked) this.offset += (sample - this.offset) * 0.12;
      this.acked = ack;
    }
    const at = this.offset === null ? now - 60 : server + this.offset,
      late = clamp(now - at, 0, 400);
    this.ping += (late - this.ping) * 0.1;
    this.late = late / 1000;
    this.sim.lag = this.ping / 1000;
    while (r.more) this.section(r, r.u8(), at, now);
  }

  section(r, id, at, now) {
    if (id === S.OWN) this.own(r, at);
    else if (id === S.SHEET) this.sheet(r);
    else if (id === S.SHIPS) for (let n = r.u8(); n > 0; n--) this.other(r, now);
    else if (id === S.LOOT) this.loot(r);
    else if (id === S.MINES) this.mines(r);
    else if (id === S.SKIFFS) this.skiffs(r);
    else if (id === S.ARMS) this.arms(r);
    else if (id === S.BOARD)
      for (let n = r.u8(); n > 0; n--) {
        const s = this.ships.get(r.u16()),
          xp = r.u32();
        if (s) s.xp = xp;
      }
    else if (id === S.FRIENDS) this.friends(r);
    else this.events(r);
  }

  /** Where the people you know are, however far away. */
  friends(r) {
    for (const s of this.sim.ships) s.friend = null;
    for (let n = r.u8(); n > 0; n--) {
      const s = this.ships.get(r.u16()),
        friend = { x: r.pos(), z: r.pos() };
      if (s) s.friend = friend;
    }
  }

  own(r, at) {
    const p = this.sim.player,
      q = { x: r.pos(), z: r.pos(), h: r.angle(), vx: r.i16() / 256, vz: r.i16() / 256, w: r.i16() / 4096 },
      wind = r.i8(),
      hp = r.u16(),
      [shield, cd, charge, slow] = [r.u8() / 10, r.u8() / 10, r.u8() / 100, r.u8() / 100],
      flags = r.u8(),
      harborT = r.u8() / 8;
    if (!p) return;
    p.hp = hp;
    p.relics = flags & 3;
    p.choose = !!(flags & 4);
    p.stormy = flags & 8 ? 1 : 0;
    p.shield = shield;
    p.slow = slow;
    if (Math.abs(p.wind - wind) > 8) p.wind = wind;
    if (p.port) p.harborT = harborT;
    if (performance.now() - (this.usedAt || 0) > 500) {
      p.cd = cd;
      if (Math.abs(p.charge - charge) > 0.3) p.charge = charge;
    }
    this.correct(p, q, at);
  }

  /** Compare where you were at that moment with where the server had you, and shift by the difference. */
  correct(p, q, at) {
    const track = this.track;
    let i = track.length - 1;
    while (i > 0 && track[i].at > at) i--;
    const a = track[i],
      b = track[i + 1] || a;
    if (this.fresh || !a || Math.hypot(q.x - a.x, q.z - a.z) > 45) {
      Object.assign(p, q, { net: { x: q.x, z: q.z, h: q.h, pace: 8 } });
      this.track = [];
      this.fresh = false;
      return;
    }
    const f = b === a ? 0 : clamp((at - a.at) / (b.at - a.at), 0, 1),
      d = {
        x: q.x - lerp(a.x, b.x, f),
        z: q.z - lerp(a.z, b.z, f),
        h: wrap(q.h - a.h - wrap(b.h - a.h) * f),
        vx: q.vx - lerp(a.vx, b.vx, f),
        vz: q.vz - lerp(a.vz, b.vz, f),
        w: q.w - lerp(a.w, b.w, f),
      };
    this.error = Math.hypot(d.x, d.z);
    p.net.x += d.x;
    p.net.z += d.z;
    p.net.h = wrap(p.net.h + d.h);
    p.vx += d.vx;
    p.vz += d.vz;
    p.w += d.w;
    for (let k = i; k < track.length; k++) for (const key in d) track[k][key] += d[key];
  }

  sheet(r) {
    const kind = KINDS[r.u8()],
      level = r.u16(),
      points = r.u8(),
      xp = r.u32(),
      stats = [];
    for (let i = 0; i < 4; i++) {
      const v = r.u8();
      stats.push(v & 15, v >> 4);
    }
    const p = this.sim.player;
    if (!p) return;
    p.peak = Math.max(p.peak, xp);
    p.points = points;
    p.xp = xp;
    this.counted = this.turn; // this total already has the gold from the same message in it
    STATS.forEach((q, i) => (p.stats[q.id] = stats[i]));
    this.grow(p, level, kind);
    this.sim.refit(p);
  }

  grow(s, level, kind) {
    const up = level > s.level,
      other = kind !== s.kind;
    s.level = level;
    s.kind = kind;
    this.sim.refit(s);
    if (other) this.sim.ev('become', { s });
    if (up) this.sim.ev('level', { s });
  }

  other(r, now) {
    const s = this.ships.get(r.u16()),
      x = r.pos(),
      z = r.pos(),
      h = r.angle(),
      f = r.i8() / 1.5,
      l = r.i8() / 1.5,
      state = r.u16(),
      hp = r.u8() / 255;
    if (!s || s === this.sim.player) return;
    const { sim } = this,
      I = s.input,
      fx = Math.sin(h),
      fz = Math.cos(h),
      c = sim.current(x, z, {}),
      vx = fx * f + fz * l,
      vz = fz * f - fx * l;
    I.steer = ((state & 31) - STEER_STEPS) / STEER_STEPS;
    I.boost = !!(state & 32);
    I.brake = !!(state & 64);
    s.wind = 100; // the server already decided whether it can boost
    if (state & 128 && !(s.charge > 0)) sim.ev('charge', { s });
    s.charge = state & 128 ? 0.4 : 0;
    s.flagSafe = !!(state & 256);
    s.slow = state & 512 ? 0.4 : 0;
    s.cloak = ((state >> 10) & 3) / 3;
    s.hp = hp * s.maxHp;
    // The message is a moment old, so move the ship on by that much.
    s.net = {
      x: x + (vx + c.tx + c.rx * s.pull) * this.late,
      z: z + (vz + c.tz + c.rz * s.pull) * this.late,
      h: wrap(h - I.steer * s.turn * 0.9 * this.late),
      pace: 9,
    };
    s.vx = vx;
    s.vz = vz;
    if (s.away) {
      s.away = false;
      Object.assign(s, { x: s.net.x, z: s.net.z, h: s.net.h });
    }
    s.heard = now;
  }

  loot(r) {
    const { sim, cargo } = this;
    let gone = false;
    for (let n = r.u8(); n > 0; n--) {
      const id = r.u16(),
        l = cargo.get(id);
      if (!l) continue;
      l.dead = gone = true;
      cargo.delete(id);
    }
    if (gone) sim.loot = sim.loot.filter(l => !l.dead);
    for (let n = r.u8(); n > 0; n--) {
      const id = r.u16(),
        k = r.u8(),
        x = r.pos(),
        z = r.pos(),
        hp = r.u8() / 255,
        l = cargo.get(id) || this.addCargo(id, cargoKind(k), x, z, 0, k & 16);
      if (l.maxHp) l.hp = hp * l.maxHp;
      if (Math.hypot(l.x - x, l.z - z) > 1.2) Object.assign(l, { x, z });
    }
  }

  /** Something broke. The message calls the duck a hulk, so that old pages know it; the cargo here knows better. */
  broken(x, z, k) {
    const duck = k === HULK && this.sim.loot.some(l => l.k === DUCK && Math.hypot(l.x - x, l.z - z) < 4);
    this.sim.ev('break', { x, z, k: duck ? DUCK : k });
  }

  /** Bring a list in line with the server's: keep, add and drop by id. */
  match(list, seen, make) {
    const old = new Map(list.map(o => [o.id, o]));
    return seen.map(q => {
      const o = old.get(q.id);
      return o ? Object.assign(o, q) : make(q);
    });
  }

  mines(r) {
    const seen = [];
    for (let n = r.u8(); n > 0; n--) seen.push({ id: r.u16(), own: this.ships.get(r.u16()), x: r.pos(), z: r.pos() });
    this.sim.mines = this.match(this.sim.mines, seen, q => ({ ...q, t: 28, arm: 0 })).filter(m => m.own);
  }

  skiffs(r) {
    const seen = [],
      had = this.sim.skiffs;
    for (let n = r.u8(); n > 0; n--) {
      const id = r.u16(),
        own = this.ships.get(r.u16()),
        net = { x: r.pos(), z: r.pos(), h: r.angle() };
      seen.push({ id, own, net, vx: r.i8() / 2, vz: r.i8() / 2 });
    }
    this.sim.skiffs = this.match(had, seen, q => ({ ...q, ...q.net, hp: 1 })).filter(k => k.own);
    for (const k of had) if (!seen.some(q => q.id === k.id)) this.sim.ev('skiff', { x: k.x, z: k.z });
  }

  arms(r) {
    const seen = [],
      had = new Map(this.sim.kraken.arms.map(a => [a.id, a.s]));
    for (let n = r.u8(); n > 0; n--) {
      const id = r.u16(),
        s = ARM_STATES[r.u8()],
        t = r.u8() / 100;
      seen.push({ id, s, t, x: r.pos(), z: r.pos(), h: r.angle(), hp: r.u8() / 255 });
    }
    const K = this.sim.kraken;
    K.arms = this.match(K.arms, seen, q => ({ ...q, arm: true, wid: 3.4, len: 3.4, maxHp: 1 }));
    for (const a of K.arms) {
      if (had.get(a.id) === a.s) continue;
      if (a.s === 'windup') this.sim.ev('windup', { a });
      if (a.s === 'slam') this.sim.ev('slam', { x: a.x, z: a.z, h: a.h });
      if (a.s === 'cut') this.sim.ev('cut', { a, x: a.x, z: a.z, left: KRAKEN.arms - K.cut });
    }
  }

  events(r) {
    const { sim } = this,
      p = sim.player,
      ship = () => this.ships.get(r.u16()),
      ev = (t, o) => sim.ev(t, o);
    let age = TICK + this.late - sim.lag; // how old the news is. This message may be early or late itself.
    for (let t = r.u8(); t !== E.END; t = r.u8()) {
      if (t === E.STEP) age -= TICK;
      else if (t === E.SHOT) this.shot(ship(), r.u8(), r.angle(), r.u8() / 60, r.u8(), age);
      else if (t === E.FIRED) this.fired(r.u8(), r.angle(), r.u8() / 60, r.u8(), r.u8() / RELOAD, age);
      else if (t === E.HIT) {
        const [e, by, dmg] = [ship(), ship(), r.u16()],
          [x, z] = [r.i8() / HULL, r.i8() / HULL];
        if (e && !e.away) sim.hitBy(e, by, dmg, x, z);
      } else if (t === E.DEALT) {
        const arm = r.u8(),
          id = r.u16(),
          e = arm ? sim.kraken.arms.find(a => a.id === id) : this.ships.get(id),
          dmg = r.u16();
        if (e) ev('dealt', { e, dmg });
      } else if (t === E.TOOK) ev('took', { dmg: r.u16() });
      else if (t === E.SINK) this.sunk(ship(), ship(), HOW[r.u8()], r.pos(), r.pos());
      else if (t === E.GREW) {
        const s = ship(),
          level = r.u16(),
          kind = KINDS[r.u8()];
        if (s && s !== p) this.grow(s, level, kind);
      } else if (t === E.GOLD) {
        const n = r.u16();
        ev('gold', { s: p, n, x: r.pos(), z: r.pos() });
        if (p) {
          if (this.counted !== this.turn) p.xp += n;
          p.log.gold += n;
        }
      } else if (t === E.BOOM) ev('boom', { x: r.pos(), z: r.pos(), k: r.u8() / 100 });
      else if (t === E.SMOKE) this.smoke(r.pos(), r.pos());
      else if (t === E.HARPOON) {
        const s = ship(),
          e = ship();
        if (!s || !e || s === p) continue;
        s.tow = { e, t: 2.8 };
        ev('harpoon', { s, e });
      } else if (t === E.RAM) ev('ram', { x: r.pos(), z: r.pos() });
      else if (t === E.BREAK) this.broken(r.pos(), r.pos(), r.u8());
      else if (t === E.RELIC) ev('relic', { s: p });
      else if (t === E.MEND) ev('mend', { s: p });
      else if (t === E.DELIVER) {
        const n = r.u8();
        if (p) p.log.relics += n & 15; // so the tip about relics knows
        ev('deliver', { s: p, n: n & 15, pearl: n > 15, gold: r.u16() });
      } else if (t === E.KILL) this.killed(ship(), r.u16(), r.u8());
      else if (t === E.EMOTE) ev('emote', { s: ship(), n: r.u8() });
      else if (t === E.BOLT) {
        const b = { x: r.pos(), z: r.pos() };
        sim.bolts.push({ ...b, t: BOLT.warn });
        ev('bolt', b);
      } else throw new Error('Unknown event ' + t);
    }
  }

  killed(e, n, why) {
    this.sim.ev('kill', { s: this.sim.player, e, n, bounty: why & 1, revenge: why & 2 });
  }

  fired(gun, a, life, v, ready, age) {
    const m = this.sim.player?.mounts[gun >> 4];
    if (m) this.sim.fired(m, gun & 15, a, life, v, ready - this.late, Math.max(0, age));
  }

  shot(s, gun, a, life, v, age) {
    const i = gun & 15,
      m = s && s.mounts[gun >> 4];
    if (!m || s.away) return;
    s.sinceFire = 0;
    s.cloak = 0;
    this.sim.relaunch(s, m, i, a, life, v, Math.max(0, age));
  }

  smoke(x, z) {
    const { sim } = this;
    if (sim.smokes.some(k => Math.hypot(k.x - x, k.z - z) < 20 && k.t > 4.8)) return; // your own, already there
    sim.smokes.push({ x, z, r: 24, t: 5.4 });
    sim.ev('smoke', { x, z });
  }

  sunk(s, by, how, x, z) {
    if (!s) return;
    if (s.away) Object.assign(s, { x, z });
    Object.assign(s, { alive: false, hp: 0, how, killer: by || null, relics: 0 });
    this.sim.ev('sink', { s, by, how, x, z });
  }
}
