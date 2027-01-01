// Packs what happened on a sea into small messages, one for each person, holding only what is near them.
import { ARM_STATES, E, HOW, HULL, RELOAD, S, Writer, cargoByte, kindNumber, packState } from '../shared/protocol.js';
import { STATS } from '../shared/rules.js';

const NEAR = 210, // ships this close are in every message
  FAR = 420, // ships this close are in every third one
  SHOTS = 300;
const NEWS = new Set(
  (
    'lobby warn surge calm sky growl stir wake rest beaten tide go storm win rename raise ' +
    'pearl pearlgot pearldrop pearlhome pearlgone'
  ).split(' '),
);

const near = (a, b, d) => Math.abs(a.x - b.x) < d && Math.abs(a.z - b.z) < d;
/** What a browser needs to know once about a ship. */
export const describe = s => ({
  i: s.id,
  n: s.name,
  c: s.color,
  s: s.skin,
  w: s.trail || undefined,
  b: s.boom || undefined,
  k: s.kind,
  l: s.level,
  t: s.team,
  x: Math.round(s.xp),
  p: +s.isPlayer,
  npc: +s.npc,
  sunk: s.alive ? undefined : [Math.round(s.x), Math.round(s.z)], // where it went down
});

export class Broadcast {
  constructor(room) {
    this.room = room;
    this.n = 0;
    this.all = new Writer(); // the part that is the same for everyone
    this.out = new Writer();
    this.known = new Set(); // ships the browsers have been told about
    this.lootAt = 0;
  }

  /** Forget everything, because a new sea began. */
  reset() {
    this.known = new Set(this.room.sim.ships.map(s => s.id));
    this.room.sim.taken = [];
    for (const l of this.room.sim.loot) l.fresh = false;
  }

  send() {
    const { sim, seats } = this.room;
    this.n++;
    this.roster();
    this.news();
    this.shared();
    for (const seat of seats) if (seat.socket) seat.socket.send(this.forSeat(seat));
    sim.events.length = 0;
  }

  /** Ships that came or went, as text. */
  roster() {
    const { sim } = this.room,
      add = sim.ships.filter(s => !this.known.has(s.id)),
      now = new Set(sim.ships.map(s => s.id)),
      gone = [...this.known].filter(id => !now.has(id));
    if (!add.length && !gone.length) return;
    this.known = now;
    this.room.tell({ t: 'ships', add: add.map(describe), gone });
  }

  /** Big news, as text. */
  news() {
    const { sim } = this.room;
    for (const e of sim.events) {
      if (e.t === 'cut') this.room.tell({ t: 'news', e: 'armcut', now: this.room.weather() }); // so everyone counts right
      if (!NEWS.has(e.t)) continue;
      const { t, s, ...rest } = e;
      this.room.tell({ t: 'news', e: t, id: s?.id, name: s?.name, ...rest, now: this.room.weather() });
    }
  }

  shared() {
    const { sim } = this.room,
      w = this.all.clear();
    this.cargo(w, sim);
    if (this.n % 15 === 0) {
      const list = sim.ships.filter(s => !s.npc && s.alive);
      w.u8(S.BOARD);
      w.u8(list.length);
      for (const s of list) {
        w.u16(s.id);
        w.u32(s.xp);
      }
    }
  }

  /** Cargo that changed, and three more in turn so small differences never add up. */
  cargo(w, sim) {
    const list = sim.loot.filter(l => l.fresh && !(l.wait > 0) && !l.dead).slice(0, 60);
    for (const l of list) l.fresh = false;
    for (let i = 0; i < 3 && sim.loot.length; i++) {
      const l = sim.loot[this.lootAt++ % sim.loot.length];
      if (!(l.wait > 0) && !l.dead && !list.includes(l)) list.push(l);
    }
    const gone = sim.taken.splice(0, 60);
    w.u8(S.LOOT);
    w.u8(gone.length);
    for (const id of gone) w.u16(id);
    w.u8(list.length);
    for (const l of list) {
      w.u16(l.id);
      w.u8(cargoByte(l));
      w.pos(l);
      w.u8(l.maxHp ? Math.ceil((l.hp / l.maxHp) * 255) : 255);
    }
  }

  forSeat(seat) {
    const { sim } = this.room,
      w = this.out.clear(),
      eye = this.room.eye(seat);
    w.u16(this.n & 65535);
    w.u8(seat.ack);
    w.u16(seat.ackAt ? this.room.clock - seat.ackAt : 0);
    if (seat.ship && seat.ship.alive) this.own(w, seat);
    this.ships(w, sim, eye, seat);
    this.small(w, sim, eye);
    if (this.n % 5 === 0) this.friends(w, sim, seat);
    this.happened(w, sim, eye, seat);
    w.add(this.all);
    return w.done();
  }

  friends(w, sim, seat) {
    const me = seat.ship,
      { secret } = this.room;
    if (!me || (!secret && !sim.team)) return;
    const list = sim.ships.filter(s => s.isPlayer && s.alive && s !== me && (secret || s.team === me.team));
    w.u8(S.FRIENDS);
    w.u8(list.length);
    for (const s of list) {
      w.u16(s.id);
      w.pos(s);
    }
  }

  own(w, seat) {
    const s = seat.ship;
    w.u8(S.OWN);
    w.pos(s);
    w.angle(s.h);
    w.i16(s.vx * 256);
    w.i16(s.vz * 256);
    w.i16(s.w * 4096);
    w.i8(s.wind);
    w.u16(Math.ceil(s.hp));
    w.u8((s.immortal ? 2 : s.shield) * 10);
    w.u8(s.cd * 10);
    w.u8(s.charge * 100);
    w.u8(s.slow * 100);
    w.u8(s.relics | (s.choose ? 4 : 0) | (s.stormy > 0 ? 8 : 0));
    w.u8(s.harborT * 8);
    const sheet = s.kind + s.level + ':' + s.points + STATS.map(q => s.stats[q.id]).join('');
    if (sheet === seat.sheet && this.n % 50) return;
    seat.sheet = sheet;
    w.u8(S.SHEET);
    w.u8(kindNumber[s.kind]);
    w.u16(s.level);
    w.u8(s.points);
    w.u32(s.xp);
    for (let i = 0; i < 8; i += 2) w.u8(s.stats[STATS[i].id] | (s.stats[STATS[i + 1].id] << 4));
  }

  ships(w, sim, eye, seat) {
    const me = seat.ship,
      turn = this.n;
    w.u8(S.SHIPS);
    const at = w.n;
    w.u8(0);
    let count = 0;
    for (const s of sim.ships) {
      if (!s.alive || (s === me && me.alive)) continue;
      const always = s === sim.leader || s.pearl || (me && me.team && s.team === me.team && s.isPlayer);
      if (!(
        near(s, eye, NEAR) ||
        (near(s, eye, FAR) && (turn + s.id) % 3 === 0) ||
        (always && (turn + s.id) % 10 === 0)
      ))
        continue;
      count++;
      const fx = Math.sin(s.h),
        fz = Math.cos(s.h);
      w.u16(s.id);
      w.pos(s);
      w.angle(s.h);
      w.i8((s.vx * fx + s.vz * fz) * 1.5);
      w.i8((s.vx * fz - s.vz * fx) * 1.5);
      w.u16(packState(s, sim.safe(s)));
      w.u8((s.hp / s.maxHp) * 255);
    }
    w.bytes[at] = count;
  }

  /** Mines, attack boats and the kraken's arms. */
  small(w, sim, eye) {
    if (this.n % 3 === 0) {
      const list = sim.mines.filter(m => near(m, eye, FAR)).slice(0, 255);
      w.u8(S.MINES);
      w.u8(list.length);
      for (const m of list) {
        w.u16(m.id);
        w.u16(m.own.id);
        w.pos(m);
      }
    }
    if (this.n % 2 === 0) {
      const list = sim.skiffs.filter(k => near(k, eye, FAR)).slice(0, 255);
      w.u8(S.SKIFFS);
      w.u8(list.length);
      for (const k of list) {
        w.u16(k.id);
        w.u16(k.own.id);
        w.pos(k);
        w.angle(k.h);
        w.i8(k.vx * 2);
        w.i8(k.vz * 2);
      }
      const arms = sim.kraken.arms;
      w.u8(S.ARMS);
      w.u8(arms.length);
      for (const a of arms) {
        w.u16(a.id);
        w.u8(ARM_STATES.indexOf(a.s));
        w.u8(a.t * 100);
        w.pos(a);
        w.angle(a.h);
        w.u8((a.hp / a.maxHp) * 255);
      }
    }
  }

  /** Your gun went off: which one, where it points, and when it will be ready again. */
  fired(w, { m, i, a, life, v }) {
    w.u8(E.FIRED);
    w.u8((m.i << 4) | (i & 15));
    w.angle(a);
    w.u8(life * 60);
    w.u8(v);
    w.u8(m.t * RELOAD);
  }

  /** A shot hit a ship: whose, how hard, and where on its hull. */
  struck(w, { s, by, dmg, dx, dz }) {
    w.u8(E.HIT);
    w.u16(s.id);
    w.u16(by ? by.id : 0);
    w.u16(Math.max(1, dmg));
    w.i8(dx * HULL);
    w.i8(dz * HULL);
  }

  happened(w, sim, eye, seat) {
    const me = seat.ship,
      dealt = new Map();
    let took = 0,
      left = this.room.earlier;
    w.u8(S.EVENTS);
    for (const e of sim.events) {
      if (left-- === 0 && seat.exact) w.u8(E.STEP);
      switch (e.t) {
        case 'fire':
          if (e.s === me && seat.exact) this.fired(w, e);
          if (e.s === me || !near(e, eye, SHOTS)) break; // your own shots are already on your screen
          w.u8(E.SHOT);
          w.u16(e.s.id);
          w.u8((e.m.i << 4) | (e.i & 15));
          w.angle(e.a);
          w.u8(e.life * 60);
          if (seat.exact) w.u8(e.v); // shots of ships with more range are faster too
          break;
        case 'hit':
          if (e.shot && seat.exact && me && (e.by === me || e.s === me)) {
            this.struck(w, e);
            break;
          }
          if (e.by === me && me) dealt.set(e.s, (dealt.get(e.s) || 0) + e.dmg);
          if (e.s === me) took += e.dmg;
          break;
        case 'armhit':
          if (e.by === me && me) dealt.set(e.a, (dealt.get(e.a) || 0) + e.dmg);
          break;
        case 'sink':
          w.u8(E.SINK);
          w.u16(e.s.id);
          w.u16(e.by ? e.by.id : 0);
          w.u8(HOW.indexOf(e.how));
          w.pos(e.s);
          break;
        case 'level':
        case 'become':
          w.u8(E.GREW);
          w.u16(e.s.id);
          w.u16(e.s.level);
          w.u8(kindNumber[e.s.kind]);
          break;
        case 'gold':
          if (e.s !== me) break;
          w.u8(E.GOLD);
          w.u16(e.n);
          w.pos(e);
          break;
        case 'boom':
          if (!near(e, eye, FAR)) break;
          w.u8(E.BOOM);
          w.pos(e);
          w.u8(e.k * 100);
          break;
        case 'smoke':
          w.u8(E.SMOKE);
          w.pos(e);
          break;
        case 'harpoon':
          w.u8(E.HARPOON);
          w.u16(e.s.id);
          w.u16(e.e.id);
          break;
        case 'ram':
          if (e.s === me || e.e === me || !near(e, eye, SHOTS)) break;
          w.u8(E.RAM);
          w.pos(e);
          break;
        case 'break':
          if (!near(e, eye, FAR)) break;
          w.u8(E.BREAK);
          w.pos(e);
          w.u8(cargoByte(e) & 15);
          break;
        case 'relic':
        case 'mend':
          if (e.s === me) w.u8(e.t === 'relic' ? E.RELIC : E.MEND);
          break;
        case 'deliver':
          if (e.s !== me) break;
          w.u8(E.DELIVER);
          w.u8(e.n | (e.pearl ? 16 : 0));
          w.u16(e.gold);
          break;
        case 'kill':
          if (e.s !== me) break;
          w.u8(E.KILL);
          w.u16(e.e.id);
          w.u16(e.n);
          w.u8((e.bounty ? 1 : 0) | (e.revenge ? 2 : 0));
          break;
        case 'bolt':
          if (!near(e, eye, FAR)) break;
          w.u8(E.BOLT);
          w.pos(e);
          break;
        case 'emote':
          if (!near(e.s, eye, FAR)) break;
          w.u8(E.EMOTE);
          w.u16(e.s.id);
          w.u8(e.n);
          break;
      }
    }
    if (left >= 0 && seat.exact) w.u8(E.STEP);
    for (const [o, dmg] of dealt) {
      w.u8(E.DEALT);
      w.u8(o.arm ? 1 : 0);
      w.u16(o.id);
      w.u16(Math.max(1, dmg));
    }
    if (took) {
      w.u8(E.TOOK);
      w.u16(Math.max(1, took));
    }
    w.u8(E.END);
  }
}
