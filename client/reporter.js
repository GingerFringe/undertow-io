// Turns what happens at sea into sounds, news and numbers. The pictures are in view/effects.js.
import { clamp } from '../shared/math.js';
import { RELICS, TEAMS, relicGold } from '../shared/rules.js';
import { $, num } from './ui/dom.js';

const STREAK = ['', '', 'Double!', 'Triple!', 'Rampage!', 'Unstoppable!', 'Terror of the seas!'],
  STREAK_GAP = 16; // seconds

export class Reporter {
  constructor(app) {
    this.app = app;
    this.reset();
  }

  reset() {
    this.streak = 0;
    this.lastKill = -99;
    this.bestTold = false; // the personal best was already announced
  }

  /** e: an event from the sim. */
  tell(e) {
    const { app } = this;
    this.me = app.sim.player;
    if (!this[e.t]) return;
    const x = e.x ?? e.s?.x ?? e.a?.x,
      z = e.z ?? e.s?.z ?? e.a?.z,
      f = app.view.focus;
    // Fades with distance. Things without a place are heard everywhere.
    this.v = x === undefined || !f ? 1 : clamp(1.15 - Math.hypot(x - f.x, z - f.z) / 230, 0, 1);
    this[e.t](e);
  }

  play(name, v = this.v, size) {
    this.app.sound.play(name, v, size);
  }
  news(...words) {
    this.app.hud.news(...words);
  }
  mine(e) {
    return e.s === this.me;
  }

  /* ---------- Guns ---------- */

  fire(e) {
    if (e.i !== 0 && !e.alt) return; // one sound for the whole broadside
    const q = this.v * this.v * (this.mine(e) ? 0.85 : 0.6);
    if (e.k === 'fire') this.play('flame', q);
    else if (e.alt) this.play('tap', q);
    else if (e.s.reach > 160 && e.k === 'ball') this.play('rifle', q);
    else this.play('fire', q, e.size);
  }
  splash(e) {
    this.play('splash', this.v * Math.min(1, e.k || 1));
  }
  boom() {
    this.play('boom', this.v * 0.7);
  }
  chip(e) {
    if (!e.fire) this.play('tick', this.v * 0.8);
  }
  thud() {
    this.play('tick', this.v * 0.5);
  }
  block() {
    this.play('tick', this.v);
  }
  gore() {
    this.play('hit', this.v * 0.5);
  }
  ram() {
    this.play('ram');
  }
  break(e) {
    this.play(e.k > 2 ? 'boom' : 'break');
  }
  skiff() {
    this.play('break', this.v * 0.6);
  }

  hit(e) {
    this.play(e.dmg > 7 ? 'hit' : 'tick', this.mine(e) ? 1 : this.v * 0.7);
    if (e.by === this.me) this.dealt({ e: e.s, dmg: e.dmg });
    if (this.mine(e)) this.took(e);
  }
  graze(e) {
    this.play('tick', this.v * 0.8);
    if (this.mine(e)) this.play('hit', 0.9);
  }
  armhit(e) {
    if (e.by === this.me) this.dealt({ e: e.a, dmg: e.dmg });
  }
  /** Damage you did. */
  dealt({ e, dmg }) {
    this.app.hud.signs.pop(e.x, e.z, dmg, { color: '#ffe0c2', key: 'd' + e.id, up: e.arm ? 16 : 5 });
  }
  /** Damage done to you. */
  took({ dmg }) {
    const { me } = this;
    if (!me) return;
    me.sinceHit = 0;
    this.app.hud.ouch(dmg / me.maxHp);
    this.app.hud.signs.pop(me.x, me.z, dmg, { color: '#ff8a70', key: 'me' });
  }

  /* ---------- Ships ---------- */

  sink(e) {
    const { app } = this;
    if (e.how === 'guns' || e.how === 'storm') this.play('boom');
    if (e.how === 'kraken') this.play('growl', this.v * 0.8);
    if (this.mine(e)) {
      if (e.how !== 'kraken') this.play('lose', 1);
      app.sunk(e.how);
    } else if (!e.s.npc) {
      const end = { kraken: 'was eaten by the kraken', storm: 'was lost in the storm' }[e.how];
      app.hud.log(e.by ? `${e.by.name} sank ${e.s.name}` : `${e.s.name} ${end || 'sank'}`);
    }
    if (e.s === app.watching) app.watchedSunk();
  }

  kill(e) {
    if (!this.mine(e)) return;
    const { sim } = this.app;
    this.streak = sim.t - this.lastKill < STREAK_GAP ? this.streak + 1 : 1;
    this.lastKill = sim.t;
    if (this.streak > 1) this.play('bank', 0.7);
    const who = e.e ? (e.e.npc ? 'a trader' : e.e.name) : 'a ship',
      shout = STREAK[Math.min(this.streak, STREAK.length - 1)];
    this.news(
      shout || `You sank ${who}`,
      `${shout ? `You sank ${who}. ` : ''}${e.bounty ? 'They were in first place. ' : ''}+${num(e.n)} gold`,
      2.6,
    );
  }

  level(e) {
    if (this.mine(e)) this.play('level', 1);
  }
  become(e) {
    if (this.mine(e)) this.app.became();
  }
  upgrade(e) {
    if (this.mine(e)) this.play('pick', 1);
  }
  charge(e) {
    this.play('boost', this.mine(e) ? 1 : this.v * 0.5);
  }
  harpoon() {
    this.play('ram', this.v * 0.7);
  }
  smoke() {
    this.play('splash');
  }
  emote(e) {
    if (!e.s) return;
    e.s.words = { n: e.n, until: performance.now() + 3200 };
    this.play('pick', this.v * 0.7);
  }

  /* ---------- Gold ---------- */

  gold(e) {
    if (!this.mine(e) || !(e.n > 0)) return;
    const { app, me } = this;
    app.hud.signs.pop(e.x, e.z, e.n, { color: '#ffd461', key: 'gold', sign: '+', up: 7 });
    if (e.n > 20) this.play('pick', 1);
    const { best } = app.profile.me;
    if (this.bestTold || !app.paid || app.sim.storm || best < 500 || me.xp <= best) return;
    this.bestTold = true;
    this.play('win', 0.6);
    this.news('New personal best!', `More than ${num(best)} gold. Do not sink now.`, 4);
  }
  pick(e) {
    if (this.mine(e)) this.play('pick', 1);
  }
  relic(e) {
    if (!this.mine(e)) return;
    const { me } = this;
    this.play('relic', 1);
    this.news(
      me.relics >= RELICS ? 'Full of relics' : 'Relic aboard',
      `Worth ${num(relicGold(me.level))} gold at an island.`,
      2.6,
    );
  }
  deliver(e) {
    if (!this.mine(e)) return;
    this.play('bank', 1);
    this.news(`+${num(e.gold)} gold`, e.n > 1 ? `${e.n} relics delivered` : 'Relic delivered', 2.8);
  }
  mend(e) {
    if (!this.mine(e)) return;
    this.play('dock', 0.7);
    if (this.app.sim.storm) this.news('', 'Repair kit aboard', 1.6);
  }
  dock(e) {
    if (!this.mine(e)) return;
    const { me } = this;
    this.play('dock', 1);
    if (me.hp < me.maxHp * 0.98 && !me.relics)
      this.news('', `${e.port.name}: safe for 15 seconds while you repair.`, 2.6);
  }
  firstPlace() {
    this.play('bank', 1);
    this.news('First place!', 'Whoever sinks you now earns a bounty.', 3.4);
  }

  /* ---------- The sea ---------- */

  warn() {
    this.play('warn', 1);
    this.news('The whirlpool is waking', 'The pull grows in 12 seconds. Treasure wrecks will rise.', 5);
  }
  surge() {
    this.play('warn', 1);
    this.news('Surge!', 'Treasure wrecks are up near the middle.', 4);
  }
  calm() {
    this.news('', 'The whirlpool settles.', 2.5);
  }

  growl() {
    this.play('growl', 0.6);
    this.news('', 'A deep growl rolls out of the hole. It smells the gold.', 4);
  }
  stir() {
    this.play('growl', 1);
    this.news('The kraken is waking', 'Leave the middle, or load your guns.', 5);
  }
  wake() {
    this.play('growl', 1);
    this.news('The kraken hunts!', 'Get off the red water. Cut its arms for gold.', 4.5);
  }
  windup() {
    this.play('growl', this.v * 0.25);
  }
  slam() {
    this.play('slam');
  }
  cut(e) {
    this.play('growl', this.v * 0.7);
    if (this.v > 0.2) this.news('Arm cut!', e.left > 0 ? `${e.left} to go` : '', 2);
  }
  rest() {
    this.news('', 'The kraken sinks back into the dark.', 3);
  }
  beaten() {
    this.play('win', 1);
    this.news('The kraken is beaten!', 'Its hoard is floating where the last arm fell. Go!', 5);
  }

  /* ---------- Matches ---------- */

  tide(e) {
    const { me } = this;
    if (!e.win) return this.news('A drawn tide', 'Both teams earned the same. A new tide begins.', 4);
    const won = me && me.team === e.win;
    this.play(won ? 'win' : 'dock', 1);
    this.news(
      `${TEAMS[e.win].name} wins the tide!`,
      won ? 'Your team did it. A new tide begins.' : 'A new tide begins. Get them back.',
      5,
    );
  }
  go() {
    this.app.results.close();
    this.play('warn', 1);
    this.news('Last ship floating wins', 'One life. Stay inside the storm ring.', 5);
  }
  storm() {
    this.play('thunder', 0.8);
    this.news('The storm is closing in', 'Get inside the dashed ring on the map.', 3.4);
  }
  win(e) {
    if (!e.s) return this.news('Nobody made it', 'The sea wins this one.', 5);
    if (this.mine(e)) {
      this.play('win', 1);
      this.news('Last ship floating!', 'The sea is yours.', 6);
      this.app.won();
    } else this.news(`${e.s.name} wins`, 'Last ship floating.', 6);
  }

  /** Coins that arrive in the middle of a voyage. */
  coins({ n, streak, total }) {
    this.app.profile.me.coins = total;
    this.play('coins', 1);
    this.news(`+${n} coins`, streak > 1 ? `${streak} tides won in a row!` : 'For winning the tide', 4);
  }

  /** The kraken's ink runs over the screen. */
  inked() {
    this.play('crack', 1);
    this.app.hud.ink = 2.4;
    $('ink').style.setProperty('--turn', Math.random() * 360 + 'deg');
  }
}
