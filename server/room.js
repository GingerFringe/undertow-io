// One sea with people on it. It runs the real game, tells everyone what happens, and reports results to the harbor.
import { pick } from '../shared/math.js';
import { MODES } from '../shared/modes.js';
import { C, EMOTES, SEND_EVERY, STEER_STEPS, TICK, VERSION, cargoByte } from '../shared/protocol.js';
import { COLORS, STATS, headStart, ransom } from '../shared/rules.js';
import { KINDS, next } from '../shared/ships.js';
import { newBrain } from '../shared/sim/bots.js';
import { Sim } from '../shared/sim/index.js';
import { Broadcast, describe } from './broadcast.js';

const AWAY = 45e3, // a lost connection has this long to come back to its ship
  IDLE = 240e3, // someone who touches nothing for this long makes room for others
  LOOKING = 60e3, // the same for someone who has never touched anything
  WATCHING = 600e3, // a sunk captain may watch a battle this long, which is longer than one lasts
  LOBBY = 15, // seconds before a battle royale starts
  ENCORE = 11, // seconds to enjoy the end of one
  REPORT = 20e3,
  AD = 90e3, // an ad may take this long
  DEAL = 16e3, // how long the sea waits for an answer about a sunk ship
  PER_SECOND = 45; // messages one person may send

/** Where somebody's own ship is, so that their very first picture can show it. */
const placeOf = s => (s?.alive ? [s.x, s.z, s.h].map(n => Math.round(n * 1000) / 1000) : undefined);

export class Room {
  /** harbor: { enter, finish, tide, report }, all async. */
  constructor({ code, mode, secret, harbor, now = Date.now }) {
    Object.assign(this, { code, mode, secret, harbor, now });
    this.rules = MODES[mode];
    this.seats = [];
    this.banned = new Set(); // sent away by the owner
    this.clock = now(); // real time of the last step
    this.reported = 0;
    this.newSea();
  }

  /** A fresh sea. A battle royale begins with an empty one to warm up in. */
  newSea(empty = this.rules.oneLife) {
    this.sim = new Sim({ mode: this.mode, empty });
    this.steps = 0;
    this.earlier = 0;
    this.countdown = LOBBY;
    this.rivals = 0;
    this.quiet = 0;
    this.troubles = 0;
    this.radio = new Broadcast(this);
    this.radio.reset(); // whoever comes aboard first is told about these ships, so also when one leaves
  }

  get people() {
    return this.seats.filter(q => q.socket).length;
  }

  /** Can someone new still join? */
  get open() {
    if (this.people >= this.rules.people) return false;
    const S = this.sim.storm;
    return !S || (S.state === 'lobby' && this.countdown > 2);
  }

  /* ---------- Coming and going ---------- */

  /**
   * hello: { v, token, name, color, key, from, dare, looking }. looking: a link brought them straight here, and they have not
   * touched anything yet. Returns the seat, or null after saying why not.
   */
  async join(socket, hello, ads = false) {
    const no = why => {
      socket.send(JSON.stringify({ t: 'no', why }));
      socket.close();
      return null;
    };
    if (hello.v !== VERSION) return no('old');
    const back = hello.key && this.seats.find(q => q.key === hello.key);
    if (back) return this.comeBack(back, socket);
    const who = await this.harbor.enter(hello.token, hello.name, hello.from, hello.dare, hello.looking === true);
    if (!who) return no('badcode');
    if (this.banned.has(who.id)) return no('banned');
    if (!this.open) return no('full');
    const twin = this.seats.find(q => q.id === who.id);
    if (twin) this.remove(twin, 'twice');
    const seat = {
      ...who,
      color: COLORS.includes(hello.color) ? hello.color : pick(COLORS),
      key: crypto.randomUUID(),
      socket,
      ship: null,
      ack: 0,
      ackAt: 0,
      active: this.now(),
      heard: this.now(), // the last message: a page in the background sends none
      lost: 0,
      budget: PER_SECOND,
      startGold: 0,
      ads,
      looking: hello.looking === true,
      from: hello.from,
      exact: hello.exact === true, // this page can line up its shots with ours
    };
    this.seats.push(seat);
    const S = this.sim.storm;
    if (S && S.state === 'lobby') {
      this.countdown = Math.max(this.countdown, 6);
      this.sim.ev('lobby', {});
    }
    this.launch(seat);
    this.welcome(seat);
    this.report();
    return seat;
  }

  /** A sunk captain finds the deal or the results waiting. */
  comeBack(seat, socket) {
    if (seat.socket && seat.socket !== socket) seat.socket.close();
    seat.socket = socket;
    seat.lost = 0;
    seat.active = seat.heard = this.now();
    if (seat.ship) seat.ship.bot = null;
    this.welcome(seat);
    const news = seat.deal ? seat.deal.words : seat.result;
    if (news) this.say(seat, news);
    this.report();
    return seat;
  }

  /** Put someone's ship on the sea. */
  launch(seat, xp = 0) {
    const { sim } = this,
      last = seat.ship,
      team = sim.team ? sim.teamForPerson() : 0;
    seat.ship = sim.addCaptain(
      seat.name,
      { color: seat.color, skin: seat.skin, trail: seat.trail, boom: seat.boom },
      xp,
      { team },
    );
    if (last?.killer) seat.ship.grudge = last.killer;
    if (last) sim.drop(last);
    if (!seat.socket) this.mind(seat.ship);
    seat.sheet = '';
    seat.over = false;
    seat.deal = seat.result = null;
    if (!this.rules.oneLife) sim.balanceBots();
  }

  welcome(seat) {
    seat.sheet = '';
    seat.socket.send(
      JSON.stringify({
        t: 'welcome',
        code: this.code,
        mode: this.mode,
        secret: this.secret,
        key: seat.key,
        ...this.sea(seat),
      }),
    );
  }

  /** Everything a browser needs to start drawing this sea. */
  sea(seat) {
    const { sim } = this;
    return {
      you: seat.ship ? seat.ship.id : 0,
      at: placeOf(seat.ship),
      time: sim.t,
      ships: sim.ships.map(describe),
      cargo: sim.loot
        .filter(l => !(l.wait > 0) && !l.dead)
        .map(l => [l.id, cargoByte(l) & 15, l.x | 0, l.z | 0, l.hp | 0, +(l.still > 0), cargoByte(l) & 32]),
      now: this.weather(),
    };
  }

  /** The state of the sea itself. */
  weather() {
    const { sim } = this,
      K = sim.kraken,
      S = sim.storm;
    return {
      phase: sim.phase,
      surgeT: sim.surgeT,
      surge: sim.surge,
      wrecks: sim.wrecks,
      kraken: { state: K.state, t: K.t, greed: K.greed, cut: K.cut },
      team: sim.team || undefined,
      sky: { ...sim.sky, eddies: sim.eddies },
      pearl: { ...sim.pearl, own: sim.pearl.own?.id },
      storm: S ? { ...S, winner: S.winner?.id, countdown: this.countdown, field: sim.field || 0 } : undefined,
    };
  }

  /** The connection dropped. A bot looks after the ship for a while. */
  lose(seat) {
    if (!this.seats.includes(seat)) return;
    seat.socket = null;
    seat.lost = this.now();
    if (seat.ship?.alive) this.mind(seat.ship);
    this.report();
  }

  /** A careful bot takes the wheel until its captain is back. */
  mind(ship) {
    ship.bot = { ...newBrain(), calm: 20, nerve: 0.2 };
  }

  /** Someone is gone for good. Their voyage counts, and their ship sails on as a bot. */
  remove(seat, why) {
    const i = this.seats.indexOf(seat);
    if (i < 0) return;
    this.seats.splice(i, 1);
    const s = seat.ship;
    if (s && !s.alive) {
      this.finish(seat);
      s.isPlayer = false; // nobody will raise it any more, so a new bot may take its place
    }
    if (s && s.alive) {
      if (this.sim.storm) s.place = this.sim.afloat();
      this.finish(seat);
      s.isPlayer = false;
      s.bot = newBrain();
      while (this.sim.canChoose(s)) this.sim.become(s, pick(next(s.kind)));
      this.sim.botSpend(s);
      if (!this.rules.oneLife) this.sim.balanceBots();
    }
    if (seat.socket) {
      if (why) seat.socket.send(JSON.stringify({ t: 'no', why }));
      seat.socket.close();
      seat.socket = null;
    }
    this.report();
  }

  report() {
    this.reported = this.now();
    this.harbor.report(this.code, this.people, this.open);
  }

  /* ---------- What people send ---------- */

  receive(seat, data) {
    seat.heard = this.now();
    if (--seat.budget < 0) {
      if (seat.budget < -400) this.remove(seat, 'flood');
      return;
    }
    if (typeof data === 'string') return this.text(seat, data);
    const m = new Uint8Array(data),
      s = seat.ship;
    if (m[0] === C.INPUT && m.length === 4) return this.steer(seat, m);
    seat.active = this.now();
    if (m[0] === C.WATCH) this.watchNext(seat);
    if (!s || !s.alive) return;
    if (m[0] === C.ABILITY) this.sim.useAbility(s);
    if (m[0] === C.UPGRADE && m[1] < STATS.length) this.sim.upgrade(s, STATS[m[1]].id);
    if (m[0] === C.CHOOSE && this.sim.canChoose(s) && next(s.kind).includes(KINDS[m[1]]))
      this.sim.become(s, KINDS[m[1]]);
    if (m[0] === C.EMOTE && m[1] < EMOTES.length && this.now() - (seat.spoke || 0) > 1500) {
      seat.spoke = this.now();
      this.sim.ev('emote', { s, n: m[1] });
    }
  }

  steer(seat, m) {
    const I = seat.ship?.input,
      steer = Math.max(-1, Math.min(1, ((m[2] << 24) >> 24) / STEER_STEPS)),
      [boost, brake, fire] = [!!(m[3] & 1), !!(m[3] & 2), !!(m[3] & 4)];
    seat.ack = m[1];
    seat.ackAt = this.now();
    if (!I) return;
    if (I.steer !== steer || I.boost !== boost || I.brake !== brake || I.fire !== fire) seat.active = this.now();
    Object.assign(I, { steer, boost, brake, fire });
    if (seat.looking && (steer || boost || brake)) this.takeWheel(seat);
  }

  /** Somebody who only looked starts to play. From now on they count. */
  async takeWheel(seat) {
    seat.looking = false;
    try {
      await this.harbor.takeWheel(seat.id, seat.name, seat.from);
    } catch (e) {
      console.error('takeWheel', e);
    }
  }

  text(seat, data) {
    let m;
    try {
      m = data.length < 500 ? JSON.parse(data) : {};
    } catch {
      return;
    }
    seat.active = this.now();
    if (m?.t === 'leave') this.remove(seat);
    if (m?.t === 'dev' && seat.dev) this.command(seat, m);
    if (m?.t === 'raise' && seat.deal?.price) this.raise(seat, seat.deal.price);
    if (m?.t === 'ad' && seat.deal?.ad) seat.deal.until = this.now() + AD;
    if (m?.t === 'ad raise' && seat.deal?.ad) this.raise(seat, 0);
    if ((m?.t === 'let go' || m?.t === 'again') && seat.deal) this.finish(seat);
    if (m?.t === 'again' && !this.rules.oneLife && (!seat.ship || !seat.ship.alive)) {
      this.launch(seat, seat.ship ? headStart(seat.ship.level) : 0);
      this.radio.roster();
      this.say(seat, { t: 'you', id: seat.ship.id, at: placeOf(seat.ship) });
    }
  }

  /** From the owner of the game. Nothing of it counts for the top 10 or pays coins. */
  command(seat, m) {
    const { storm } = this.sim;
    if (m.do === 'start' && storm?.state === 'lobby') this.countdown = 1;
    else if (m.do === 'ban') {
      const bad = this.seats.find(q => q.ship?.id === m.v && q !== seat);
      if (!bad) return;
      this.banned.add(bad.id);
      this.remove(bad, 'banned');
    } else this.sim.command(seat.ship, m);
  }

  /** Whoever a sunk captain is watching. */
  watchNext(seat) {
    const alive = this.sim.ships.filter(s => s.alive && !s.npc),
      i = alive.indexOf(seat.watch);
    seat.watch = alive[(i + 1) % alive.length] || null;
    this.say(seat, { t: 'watch', id: seat.watch?.id || 0 });
  }

  eye(seat) {
    if (seat.ship?.alive) return seat.ship;
    if (seat.watch && !seat.watch.alive) this.watchNext(seat);
    return seat.watch || seat.ship || { x: 0, z: 300 };
  }

  say(seat, m) {
    seat.socket?.send(JSON.stringify(m));
  }

  tell(m) {
    const text = JSON.stringify(m);
    for (const seat of this.seats) seat.socket?.send(text);
  }

  /* ---------- Time ---------- */

  /** Call this about every 50 ms. False once everybody has left. */
  tick() {
    const now = this.now();
    if (now - this.clock > 1000) this.clock = now - 1000; // after a long pause, do not try to catch up on all of it
    while (now - this.clock >= TICK * 1000) {
      this.clock += TICK * 1000;
      try {
        this.step();
      } catch (err) {
        // Whatever went wrong, the other seas and the next step must go on.
        if (this.troubles++ < 5) console.error('sea', this.code, err);
        this.sim.events.length = 0;
      }
    }
    return this.seats.length > 0;
  }

  step() {
    this.steps++;
    this.earlier = this.sim.events.length; // what happened before this step
    this.sim.step(TICK);
    this.judge();
    if (this.rules.oneLife) this.runRounds();
    if (this.steps % SEND_EVERY === 0) this.radio.send();
    if (this.steps % 20 === 0) this.lookAround();
  }

  /** Once a second: people who left, people who sleep, and news for the harbor. */
  lookAround() {
    const now = this.now();
    for (const seat of [...this.seats]) {
      seat.budget = Math.min(PER_SECOND, seat.budget + PER_SECOND);
      // Watching the rest of the battle is not sleeping. But someone has to be there to watch it.
      if (this.rules.oneLife && !seat.ship?.alive && now - seat.heard < WATCHING) seat.active = now;
      if (seat.deal && now > seat.deal.until) this.finish(seat);
      if (!seat.socket && now - seat.lost > AWAY) this.remove(seat);
      else if (seat.socket && now - seat.active > (seat.looking ? LOOKING : IDLE)) this.remove(seat, 'idle');
    }
    if (now - this.reported > REPORT) this.report();
  }

  /** Look for voyages that just ended and prizes to hand out. */
  judge() {
    for (const e of this.sim.events) {
      if (e.judged) continue;
      e.judged = true;
      if (e.t === 'sink' && e.s.isPlayer) {
        const seat = this.seats.find(q => q.ship === e.s);
        if (!seat) continue;
        seat.watch = e.by && e.by.alive ? e.by : null;
        if (!this.offer(seat)) this.finish(seat);
      }
      if (e.t === 'win' && e.s) {
        const seat = this.seats.find(q => q.ship === e.s);
        if (seat) this.finish(seat);
      }
      if (e.t === 'tide' && e.win && !this.secret) this.payTide(e.win);
    }
  }

  /** A rich captain may buy the ship back from the sea. False when there is nothing to offer. */
  offer(seat) {
    if (this.sim.storm) return false;
    const s = seat.ship,
      price = ransom(s.xp, s.raised),
      ad = seat.ads && !s.raised && s.level >= 5; // once per voyage, on sites that show ads
    if (!price && !ad) return false;
    const words = {
      t: 'deal',
      price,
      ad,
      gold: Math.round(s.xp),
      seconds: DEAL / 1000 - 2, // a little less, so a last-second answer still arrives in time
      how: s.how,
      by: s.killer ? describe(s.killer) : null,
    };
    seat.deal = { price, ad, until: this.now() + DEAL, words };
    this.say(seat, words);
    return true;
  }

  raise(seat, price) {
    this.sim.raise(seat.ship, price);
    seat.deal = null;
    seat.watch = null;
    seat.sheet = '';
  }

  /** The voyage is over: have it counted, and tell the captain what it paid. */
  async finish(seat) {
    if (seat.over || !seat.ship) return;
    seat.over = true;
    seat.deal = null;
    if (seat.looking) return; // that was no voyage
    const s = seat.ship,
      { sim } = this;
    if (sim.storm && sim.storm.state === 'lobby') return;
    const v = {
      ...s.log,
      mode: this.mode,
      name: seat.name,
      total: Math.round(s.peak),
      gold: Math.round(s.log.gold),
      level: s.level,
      kind: s.kind,
      sailed: s.sailed,
      seconds: Math.round(sim.t - s.born),
      place: s.place || 0,
      field: sim.field || 0,
      rivals: this.rivals,
    };
    const say = more => {
      const words = { t: 'over', voyage: v, how: s.how, by: s.killer ? describe(s.killer) : null, ...more };
      if (seat.ship === s) seat.result = words;
      this.say(seat, words);
    };
    if (this.secret || seat.dev) return say({ pay: null, dev: seat.dev });
    try {
      say({ pay: await this.harbor.finish(seat.id, v) });
    } catch (e) {
      console.error('finish', e);
      say({ pay: null, lost: true });
    }
  }

  async payTide(win) {
    const mine = this.seats.filter(q => q.ship?.alive && q.ship.log.gold > 0 && !q.dev);
    for (const won of [true, false]) {
      const list = mine.filter(q => (q.ship.team === win) === won);
      if (!list.length) continue;
      try {
        const paid = await this.harbor.tide(
          list.map(q => q.id),
          won,
        );
        for (const p of paid) {
          const seat = list.find(q => q.id === p.id);
          if (won) this.say(seat, { t: 'coins', n: p.coins, streak: p.streak, total: p.total });
        }
      } catch (e) {
        console.error('tide', e);
      }
    }
  }

  /* ---------- Battle royale ---------- */

  runRounds() {
    const { sim } = this,
      S = sim.storm;
    if (S.state === 'lobby') {
      if (this.people && (this.countdown -= TICK) <= 0) this.startRound();
    } else if (S.state === 'fight') {
      // Once the last person is out there is nobody to finish it for.
      this.quiet = this.seats.some(q => q.ship?.alive) ? 0 : this.quiet + TICK;
      if (this.quiet > 14) this.nextRound();
    } else if ((this.quiet += TICK) > ENCORE) this.nextRound();
  }

  startRound() {
    this.newSea(true);
    const { sim } = this;
    for (const seat of this.seats) this.launch(seat);
    for (let i = this.seats.length; i < this.rules.ships; i++) sim.addBot(this.rules.startLevel);
    this.rivals = Math.max(0, this.seats.length - 1);
    sim.startRoyale();
    this.newSeaForAll();
  }

  nextRound() {
    for (const seat of [...this.seats]) if (!seat.socket) this.remove(seat);
    this.newSea();
    for (const seat of this.seats) this.launch(seat);
    this.newSeaForAll();
  }

  newSeaForAll() {
    this.radio.reset();
    for (const seat of this.seats) {
      seat.watch = null;
      this.say(seat, { t: 'sea', ...this.sea(seat) });
    }
    this.report();
  }
}
