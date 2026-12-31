// The game itself: one sea and everything on it. No graphics and no network in here.
// The server runs it for real. The browser runs the same code, either alone (practice)
// or as a "replica" that keeps things moving between messages from the server.
import { TAU, clamp } from '../math.js';
import { MODES } from '../modes.js';
import { PORTS, WORLD } from '../rules.js';
import { bots } from './bots.js';
import { combat } from './combat.js';
import { current, height } from './sea.js';
import { echo } from './echo.js';
import { follow } from './follow.js';
import { gadgets } from './gadgets.js';
import { guns } from './guns.js';
import { kraken } from './kraken.js';
import { loot } from './loot.js';
import { owner } from './owner.js';
import { pearl } from './pearl.js';
import { royale } from './royale.js';
import { sailing } from './sailing.js';
import { ships } from './ships.js';
import { teams } from './teams.js';
import { weather } from './weather.js';

const VITAL = new Set(['sink', 'win', 'tide', 'raise']); // these decide who gets paid
const START_LEVELS = [38, 34, 31, 30, 27, 24, 21, 19, 18, 15, 13, 11, 9, 8, 6, 5, 3, 2, 1];

export class Sim {
  /** opt: mode, replica, empty (no bots), and for balance tests: ships, traders, level, kind. */
  constructor(opt = {}) {
    this.opt = opt;
    this.rules = MODES[opt.mode || 'ffa'];
    this.replica = !!opt.replica;
    this.t = 0;
    this.nid = 1;
    this.surge = 0;
    this.surgeT = 110;
    this.phase = 'calm';
    this.player = null; // the captain at this screen, if any
    this.leader = null;
    this.ships = [];
    this.balls = [];
    this.loot = [];
    this.taken = []; // ids of cargo that is gone since the last message to the browsers
    this.mines = [];
    this.skiffs = [];
    this.smokes = [];
    this.wrecks = [];
    this.queue = []; // shots of a rippling broadside that have not left yet
    this.events = []; // what happened this step, for sounds, effects and the network
    this.buildLand();
    this.setupKraken();
    this.setupPearl();
    this.setupSky();
    if (this.rules.teams) this.setupTeams();
    if (this.rules.oneLife) this.setupRoyale();
    if (this.replica) return;
    this.fillLoot();
    if (opt.empty) return;
    const want = opt.ships ?? this.rules.ships;
    for (let i = 0; i < want; i++) this.addBot(opt.level || this.rules.startLevel || START_LEVELS[i % 19]);
    for (let i = 0; i < (opt.traders ?? this.rules.traders); i++) this.addTrader();
  }

  buildLand() {
    this.ports = PORTS.map((name, i) => {
      const a = (i / PORTS.length) * TAU + 0.3,
        r = WORLD.port,
        cos = Math.cos(a),
        sin = Math.sin(a);
      // x, z: the harbor. ix, iz, ir: the island behind it.
      return { i, name, a, x: cos * r, z: sin * r, ix: cos * (r + 52), iz: sin * (r + 52), ir: 36, team: 0 };
    });
    this.rocks = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * TAU + Math.sin(i * 7.3) * 0.2,
        r = 290 + ((i * 97) % 250);
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, r: 7 + ((i * 53) % 8), seed: i };
    });
    this.solids = this.ports.map(p => ({ x: p.ix, z: p.iz, r: p.ir })).concat(this.rocks);
  }

  ev(t, o) {
    if (this.events.length < 600 || VITAL.has(t)) this.events.push(Object.assign({ t }, o));
  }

  /** Ids stay small so they fit in two bytes. They repeat after a few hours, but never within one list. */
  newId(list) {
    do this.nid = (this.nid % 65000) + 1;
    while (list.some(o => o.id === this.nid));
    return this.nid;
  }

  height(x, z) {
    return height(x, z, this.t, this.surge);
  }

  current(x, z, out) {
    current(x, z, this.surge, out);
    if (this.eddies.length) this.stirCurrent(x, z, out);
    return out;
  }

  /** The hole in the middle. */
  coreR() {
    return WORLD.core + 10 * this.surge;
  }

  step(dt) {
    if (this.replica) return this.follow(dt);
    this.t += dt;
    this.tides(dt);
    if (this.team) this.stepTeams(dt);
    if (this.storm) this.stepRoyale(dt);
    else {
      this.stepSky(dt);
      this.stepPearl(dt);
    }
    this.findLeader();
    for (const s of this.ships) {
      if (s.alive) this.move(s, dt);
      else if (!s.isPlayer && (s.respawn -= dt) <= 0) s.gone = true;
    }
    this.replaceSunk();
    this.ripple(dt);
    this.collide(dt);
    this.moveBalls(dt);
    this.moveLoot(dt);
    this.moveMines(dt);
    this.moveSkiffs(dt);
    this.stepKraken(dt);
    this.stepBolts(dt);
    this.stepEddies(dt);
    this.fade(dt);
  }

  /** Every couple of minutes the whirlpool surges and old wrecks rise. */
  tides(dt) {
    this.surgeT -= dt;
    if (!this.storm) {
      if (this.phase === 'calm' && this.surgeT <= WORLD.surgeWarn) this.setPhase('warn', this.surgeT);
      if (this.phase === 'warn' && this.surgeT <= 0) {
        this.setPhase('surge', WORLD.surgeLen);
        this.raiseWrecks();
      } else if (this.phase === 'surge' && this.surgeT <= 0) this.setPhase('calm', WORLD.surgeEvery);
    }
    this.easeSurge(dt);
  }

  setPhase(phase, seconds) {
    this.phase = phase;
    this.surgeT = seconds;
    this.ev(phase, {});
  }

  easeSurge(dt) {
    const want = this.phase === 'surge' ? 1 : 0;
    this.surge += clamp(want - this.surge, -dt * 0.25, dt * 0.25);
  }

  findLeader() {
    let lead = null;
    for (const s of this.ships) if (s.alive && !s.npc && (!lead || s.xp > lead.xp)) lead = s;
    this.leader = lead;
  }

  /** Smoke and raised wrecks run out. */
  fade(dt) {
    if (this.smokes.length) this.smokes = this.smokes.filter(k => (k.t -= dt) > 0);
    if (this.wrecks.length) this.wrecks = this.wrecks.filter(w => (w.t -= dt) > 0);
  }

  /** Ships by gold, richest first. */
  board() {
    return this.ships.filter(s => !s.npc && s.alive).sort((a, b) => b.xp - a.xp);
  }
}
Object.assign(
  Sim.prototype,
  ships,
  sailing,
  guns,
  combat,
  bots,
  loot,
  pearl,
  gadgets,
  kraken,
  weather,
  teams,
  royale,
  follow,
  echo,
  owner,
);
