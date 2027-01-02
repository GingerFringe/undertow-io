// Starts everything and runs the loop. One App: the title page with a sea behind it, or a voyage.
/* global PORTAL */
import { clamp } from '../shared/math.js';
import { MODES } from '../shared/modes.js';
import { STATS } from '../shared/rules.js';
import { SHIPS } from '../shared/ships.js';
import { Sim } from '../shared/sim/index.js';
import { shipModel } from './models/ship.js';
import { foundAhead, lineTo } from './ahead.js';
import { Input } from './input.js';
import { Portal } from './portal.js';
import { announce, count, waited } from './presence.js';
import { Profile } from './profile.js';
import { Reporter } from './reporter.js';
import { OnlineSea } from './sea/online.js';
import { PracticeSea } from './sea/practice.js';
import { Sharpness } from './sharpness.js';
import { Sound } from './sound.js';
import { FROM } from './source.js';
import { load, save } from './store.js';
import { Account } from './ui/account.js';
import { Choose } from './ui/choose.js';
import { Contest } from './ui/contest.js';
import { Crew } from './ui/crew.js';
import { Deal } from './ui/deal.js';
import { $, button, num, openDialog, show, text } from './ui/dom.js';
import { Home } from './ui/home.js';
import { Guide } from './ui/guide.js';
import { Hud } from './ui/hud.js';
import { Maiden } from './ui/maiden.js';
import { Results } from './ui/results.js';
import { Settings } from './ui/settings.js';
import { ABILITY, KINDS_SHOWN, Studio } from './ui/ships.js';
import { Speech } from './ui/speech.js';
import { Title } from './ui/title.js';
import { Shop } from './ui/shop.js';
import { Yard } from './ui/yard.js';
import { View } from './view/index.js';

const THUMBS = matchMedia('(pointer: coarse)').matches,
  DEFAULTS = {
    volume: 70,
    music: 45,
    quality: 'auto',
    shake: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    tips: true,
    meter: false,
    autofire: THUMBS,
    spend: false, // upgrade points spend themselves
    steering: 50, // how far the ship turns for a small push of the stick or mouse
    looking: 40,
    stick: 'follow', // or 'fixed'
    left: false, // buttons for the left thumb
    buttons: 'medium',
  },
  TIER = { low: 0, medium: 1, high: 2 },
  LEAST_FRAME = 10.5, // milliseconds. Screens faster than 90 Hz draw every second frame: as smooth, half the power
  STILL = 250, // a paused sea only needs a new picture this often
  tierOf = options => TIER[options.quality] ?? (THUMBS ? 1 : 2),
  A_WHILE = 60, // seconds at the wheel. Who stays that long really plays
  LONG_ENOUGH = 1, // after this many seconds of it, a tap or a key goes straight to the results
  LAST_LOOK = { kraken: 4.6, other: 2.7, win: 4 }; // seconds between the end of a voyage and its results

const WHY = {
  old: ['There is a newer version', 'Reload the page to get it.'],
  badcode: ['The harbor does not know you', 'Reload the page and try again.'],
  twice: ['You are sailing somewhere else', 'This captain just joined from another window or device.'],
  idle: ['Your ship drifted off', 'You were away for a while, so someone else got your place.'],
  flood: ['The harbor cut the line', 'Your browser sent too much at once. Reload the page.'],
  banned: ['You cannot sail here', 'You were sent away from this sea.'],
  restart: ['The harbor is being updated', 'Give it a few seconds, then set sail again.'],
  lost: ['The connection is gone', 'Your ship could not be reached any more.'],
  error: ['This sea ran into trouble', 'Set sail again to find another one.'],
};

class App {
  constructor(view, demo) {
    this.options = { ...DEFAULTS, ...load('options', {}) };
    this.phase = 'title'; // title, join, play, dead, won, watch, again
    this.sea = null; // OnlineSea or PracticeSea while you play
    this.watching = null;
    this.maiden = null; // the first voyage of somebody who followed a link, see client/ui/maiden.js
    this.steered = 0; // seconds at the wheel, online
    this.demo = demo;
    this.profile = new Profile();
    this.sound = new Sound();
    this.view = view;
    this.view.sound = (name, x, z) => this.noise(name, x, z);
    this.studio = new Studio(this.view.renderer);
    this.sharp = new Sharpness(this.view);
    this.input = new Input(this);
    this.reporter = new Reporter(this);
    this.speech = new Speech(this);
    this.hud = new Hud(this);
    this.choose = new Choose(this);
    this.results = new Results(this);
    this.deal = new Deal(this);
    this.portal = new Portal(this);
    this.guide = new Guide(this);
    this.settings = new Settings(this);
    this.crew = new Crew(this);
    this.account = new Account(this);
    this.contest = new Contest(this);
    this.yard = new Yard(this);
    this.shop = new Shop(this);
    this.title = new Title(this);
    this.listen();
    this.apply();
  }

  /** The sea on screen. */
  get sim() {
    return this.sea?.sim || this.demo;
  }
  get tier() {
    return tierOf(this.options);
  }
  get look() {
    const { skin, trail, boom } = this.profile.me;
    return { color: this.profile.color, skin, trail, boom };
  }
  /** You are at the wheel. */
  get steering() {
    return this.phase === 'play' && !!this.sim.player?.alive;
  }
  /** A friend's score to beat. It only counts where voyages count. */
  get rival() {
    return this.paid && !this.sim.storm ? this.profile.rival : null;
  }
  /** Voyages on public seas pay coins. */
  get paid() {
    return !!this.sea?.online && !this.sea.secret;
  }
  /** Practice waits while you read something. An online sea never does. */
  get paused() {
    return (
      !!this.sea &&
      !this.sea.online &&
      (this.portal.held || !!document.querySelector('dialog[open]') || this.choose.isOpen)
    );
  }

  listen() {
    $('resume').onclick = () => $('pause').close();
    $('quit').onclick = () => this.quit();
    $('pauseSettings').onclick = () => this.settings.open();
    $('pauseSpeak').onclick = () => {
      $('pause').close();
      this.speech.toggle(true);
    };
    $('pauseGuide').onclick = () => this.guide.open(this.sim.player?.kind || 'rowboat');
    $('invite').onclick = async () => text($('invite'), (await this.crew.invite(this.sea.code)) || 'Invite friends');
    addEventListener('resize', () => {
      this.view.resize();
      this.choose.fit();
      if (this.phase === 'title') this.title.place();
    });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.sleep() : this.wakeUp()));
    if (PORTAL && PORTAL !== 'gamepix') {
      // The page around the game is not ours. Someone who clicks there is not steering any more. (GamePix wants it to go on.)
      addEventListener('blur', () => this.sleep());
      for (const back of ['focus', 'pointerdown']) addEventListener(back, () => this.asleep && this.wakeUp(), true);
    }
    addEventListener('pagehide', () => this.sea?.close());
    // A browser only lets a page make noise once somebody has touched it, and fingers count when they let go.
    for (const touched of ['pointerup', 'keydown'])
      addEventListener(touched, () => this.sea && !this.asleep && this.sound.start(), true);
  }

  /* ---------- Settings ---------- */

  set(key, value) {
    this.options[key] = value;
    save('options', this.options);
    if (key === 'tips' && value) this.hud.tips.again();
    this.apply(key);
  }

  apply(key) {
    const o = this.options;
    if (!key || key === 'volume' || key === 'music') this.sound.setVolume(o.volume / 100, o.music / 100);
    if (key === 'volume') {
      this.sound.start();
      this.sound.play('pick', 1);
    }
    if (key === 'quality') {
      this.view.quality(this.tier);
      this.sharp.reset();
    }
    if (key === 'autofire') this.input.setAuto(o.autofire);
    if (!key || key === 'left' || key === 'buttons') {
      document.body.classList.toggle('lefty', o.left);
      document.body.dataset.buttons = o.buttons;
    }
    this.view.rig.calm = !o.shake;
    show('meter', o.meter);
  }

  /* ---------- Setting sail ---------- */

  /** Find a sea with other people. */
  async sail(mode, { secret = false, tries = 3 } = {}) {
    this.sound.start();
    this.leave();
    this.phase = 'join';
    this.asked = performance.now();
    const ticket = (this.ticket = {}), // changes when you cancel
      stop = () => this.quit();
    if (!this.maiden)
      this.notice(secret ? 'Opening a private sea' : 'Looking for a sea', MODES[mode].name, [['Cancel', stop]]);
    try {
      const sea = (!secret && (await foundAhead(mode))) || (await this.profile.ask('match', { mode, secret }));
      if (this.ticket !== ticket) return sea.line?.close();
      if (sea.error) throw new Error(sea.error);
      this.hosting = secret && !this.portal.site?.instant;
      this.board(sea, () => this.sail(mode, { secret, tries: tries - 1 }), tries);
    } catch (err) {
      console.warn('No sea:', err);
      if (this.ticket === ticket) this.noServer(mode);
    }
  }

  /** Go aboard a sea with this code. retry: what to do when somebody else took the last place. */
  board({ code, mode, line }, retry, tries = 1) {
    this.leave();
    this.phase = 'join';
    this.sound.start();
    if (!this.maiden) this.notice('Going aboard', MODES[mode].name, [['Cancel', () => this.quit()]]);
    const { token, captain, color } = this.profile;
    this.sea = new OnlineSea(
      lineTo(code),
      { token, name: captain, color, from: load('from', '') || FROM, dare: load('dare', ''), looking: !!this.maiden },
      this.hooks({
        no: why => {
          if (why === 'full' && retry && tries > 1) return retry();
          if (why === 'connect') return this.noServer(mode);
          this.quit();
          const [head, words] =
            why === 'full'
              ? ['This sea is full', 'Or its match has already started. Try again in a minute.']
              : WHY[why] || WHY.error;
          this.notice(head, words, [['All right', () => $('notice').close()]]);
        },
        lost: () =>
          this.notice('Reconnecting', 'A bot is looking after your ship.', [['Quit to title', () => this.quit()]]),
        back: late => {
          $('notice').close();
          if (late) this.hud.news('You were gone too long', 'Your last voyage was counted. This is a new ship.', 5);
        },
        coins: m => this.reporter.coins(m),
      }),
      line,
    );
  }

  practice(mode) {
    this.asked = performance.now();
    this.sound.start();
    this.leave();
    this.sea = new PracticeSea(mode, { name: this.profile.captain, ...this.look }, this.hooks());
    // The sea calls back while it is being made, so this.sea was still empty then.
    this.arrive(this.sea.sim, true);
  }

  /** Somebody quick can find a sea before everything in it can be drawn. On a first voyage that comes bit by bit. */
  arrive(sim, fresh) {
    const { sea, view } = this;
    if (view.whole || this.maiden) return this.enter(sim, fresh);
    this.phase = 'join';
    view.finish().then(() => sea === this.sea && this.enter(sim, fresh));
  }

  hooks(more) {
    return {
      sea: (sim, fresh) => this.sea && this.arrive(sim, fresh),
      over: over => {
        this.over = over;
        this.offer = null;
        this.deal.close();
        this.grudge = over.by?.i;
        if (!this.sim.player?.alive) this.sunk(over.how); // already told, unless the connection was gone at the time
      },
      deal: d => {
        if (!d.price && !(d.ad && this.portal.hasAds)) return this.sea.raise(false); // too poor, and no ads here
        this.offer = { ...d, until: performance.now() + (d.seconds || 0) * 1000 };
        this.sunk(d.how); // already told, unless the connection was gone at the time
      },
      watch: m => this.watchShip(this.sim.ships.find(s => s.id === m.id)),
      ...more,
    };
  }

  /** Your ship is on the water. fresh: it is another sea than before. */
  enter(sim, fresh) {
    const first = this.phase === 'join' || this.phase === 'title';
    if (first) {
      $('notice').close();
      const took = performance.now() - this.asked;
      if (this.maiden) this.maiden.arrive(took);
      else count(this.sea.online ? 'sailed' : 'practiced', took);
      if (this.sea.online) this.profile.sailed();
    }
    if (sim.player && !sim.player.alive) return this.enterSunk(sim);
    // Nobody can get hurt while a royale warms up, so there is time to finish reading what the last one paid.
    if (sim.storm?.state === 'lobby') show('resWatch', false);
    else this.results.close();
    if (fresh) this.view.show(sim);
    this.phase = 'play';
    this.portal.playing(true);
    this.over = this.offer = this.watching = null;
    this.deal.close();
    this.view.stage.on = false;
    this.view.focus = sim.player;
    this.view.rig.reset();
    show('title', false);
    show('hud', true);
    this.choose.reset();
    this.speech.toggle(false);
    this.input.reset();
    this.maiden?.hold();
    this.hud.reset();
    this.reporter.reset();
    this.portal.room();
    if (this.sea.secret) history.replaceState(null, '', '#' + this.sea.code);
    if (!this.results.isOpen) $('sea').focus({ preventScroll: true });
    this.greet(sim, first);
  }

  /** Back after a lost connection, and your ship is still at the bottom. The server says what comes next. */
  enterSunk(sim) {
    this.view.show(sim);
    this.view.focus = sim.player;
    this.watching = null;
    if (this.phase === 'again') this.sea.again(); // the question got lost on the way
    if (this.phase === 'watch' && sim.storm?.state === 'fight') this.sea.watchNext();
  }

  greet(sim, first) {
    const { rival } = this,
      p = sim.player;
    if (this.maiden?.waits) return; // first things first: how to steer
    if (sim.storm?.state === 'lobby') this.hud.news('Warm up', 'The match starts soon. Nobody can get hurt yet.', 5);
    else if (sim.storm)
      return; // the start of the match says enough
    else if (sim.team)
      this.hud.news(
        `You sail for ${p.team === 1 ? 'Red' : 'Blue'}`,
        'All the gold you earn counts for your team.',
        4.5,
      );
    else if (rival) this.hud.news(`Beat ${rival.name}!`, `That takes more than ${num(rival.gold)} gold.`, 4.5);
    else if (first) this.hud.news('Set sail!', 'Break things to earn gold. Gold makes your ship grow.');
    else this.hud.news('Back at sea', p.level > 1 ? `Your last voyage gave you a head start: level ${p.level}.` : '');
    if (first && this.hosting) this.pause(); // a sea of your own is empty: the button to invite friends is right there
    this.hosting = false;
  }

  /** The end of your ship. how: guns, kraken or storm. */
  sunk(how) {
    if (this.phase !== 'play') return;
    this.phase = 'dead';
    this.left = how === 'kraken' ? LAST_LOOK.kraken : LAST_LOOK.other;
    this.endVoyage();
  }
  won() {
    this.phase = 'won';
    this.left = LAST_LOOK.win;
    this.endVoyage();
  }
  endVoyage() {
    this.looked = 0;
    this.portal.playing(false);
    this.choose.close();
    this.speech.toggle(false);
    this.input.release();
    this.input.setAuto(false);
    this.closeMenus();
    this.hud.controls();
  }
  closeMenus() {
    for (const id of ['pause', 'guide', 'settings']) $(id).close();
  }

  /** Watch the ship go down for a moment, then show what the voyage was worth. */
  wait(sec) {
    if (this.phase !== 'dead' && this.phase !== 'won') return;
    if (this.deal.isOpen) return this.deal.frame((this.offer.until - performance.now()) / 1000);
    this.looked += sec;
    if (this.results.isOpen || (this.left -= sec) > 0) return;
    if (this.maiden?.waits) return this.quit(); // they never touched anything
    this.closeMenus(); // one may have been opened while the ship went down
    if (this.over) this.results.open(this.over);
    else if (this.offer) this.deal.open(this.offer);
    else if (this.left < -5) this.quit(); // the server never answered
  }

  /** Seen it before: on to the results. */
  hurry() {
    if ((this.phase === 'dead' || this.phase === 'won') && this.looked > LONG_ENOUGH)
      this.left = Math.min(this.left, 0);
  }

  /** You paid the sea, and your ship is back. */
  raised() {
    const { price, by } = this.offer || {};
    this.offer = null;
    this.deal.close();
    this.phase = 'play';
    this.grudge = by?.i;
    this.portal.playing(true);
    this.view.focus = this.sim.player;
    this.view.rig.reset();
    this.input.reset();
    this.hud.controls();
    $('sea').focus({ preventScroll: true });
    this.sound.play('win', 0.7);
    this.hud.news('Back from the deep!', price ? `The sea keeps ${num(price)} gold.` : '', 4);
  }

  async again() {
    const { sim, sea } = this;
    if (!sea) return;
    this.results.close();
    await this.portal.between();
    if (sea !== this.sea) return; // left meanwhile
    if (sim.storm && sea.online && this.phase !== 'play') {
      // In a private sea, or right after a match, the next one starts by itself.
      if (sea.secret || sim.storm.state === 'over') return this.watch();
      return this.sail(sea.mode);
    }
    if (this.phase === 'play') return; // already in the next match
    this.phase = 'again';
    sea.again();
  }

  /** Stay and see how the match ends. */
  watch() {
    this.results.close();
    this.phase = 'watch';
    this.hud.controls();
    if (this.sim.storm.state === 'fight') this.sea.watchNext();
    else this.watching = null;
  }
  watchShip(s) {
    if (this.phase !== 'watch' || !s) return;
    this.watching = this.view.focus = s;
    this.view.rig.reset();
  }
  /** Online, the server picks someone else to watch. */
  watchedSunk() {
    if (this.phase === 'watch' && !this.sea.online) this.nextWatch = 1.5;
  }

  /** Close the sea without touching the page. */
  leave() {
    this.portal.playing(false);
    this.sea?.close();
    this.sea = null;
    this.portal.room();
    this.ticket = null;
  }

  quit() {
    const early = this.sea?.online && this.phase === 'play'; // the server still has to count this voyage
    this.leave();
    this.maiden?.end();
    this.maiden = null;
    this.phase = 'title';
    this.watching = null;
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    show('hud', false);
    show('touch', false);
    this.input.release();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    this.view.show(this.demo);
    this.view.stage.on = true;
    this.title.open();
    if (early) setTimeout(() => this.phase === 'title' && this.title.refresh(), 1500);
  }

  /* ---------- What the captain does ---------- */

  ability() {
    if (!this.steering) return;
    const { sim } = this,
      p = sim.player;
    if (!SHIPS[p.kind].ability || p.cd > 0) return;
    if (!this.sea.ability()) this.hud.news('', sim.locked(p) ? 'Leave the harbor first.' : 'No ship in reach.', 1.6);
  }
  upgrade(i) {
    if (this.steering && this.sim.player.points > 0 && i < STATS.length) this.sea.upgrade(i);
  }
  /** Number keys mean different things depending on what is open. */
  digit(i) {
    if (this.speech.isOpen) this.speech.say(i);
    else if (this.choose.isOpen) this.choose.key(i);
    else this.upgrade(i);
  }
  /** Escape closes the topmost thing, or opens the menu. */
  back() {
    if (this.speech.isOpen) this.speech.toggle(false);
    else if (this.choose.isOpen) this.choose.close();
    else this.pause();
  }

  pause() {
    if (!this.sea || this.results.isOpen) return;
    const { online, secret, code, mode } = this.sea,
      invite = secret || (!PORTAL && online && mode !== 'royale'); // nobody can join a battle royale that has begun
    this.input.release();
    text($('pauseHead'), online ? 'Menu' : 'Paused');
    text($('pauseNote'), online ? 'The sea does not wait: your ship sails straight on.' : '');
    show('invite', invite);
    show('pauseSpeak', this.input.touch && this.steering && online);
    text($('invite'), secret ? `Invite friends to ${code}` : 'Invite friends');
    openDialog('pause', () => $('sea').focus({ preventScroll: true }));
  }

  /** New ship. */
  became() {
    const S = SHIPS[this.sim.player.kind],
      { touch } = this.input;
    this.sound.play('bank', 1);
    this.hud.controls();
    this.hud.news(
      S.name + '!',
      !S.ability
        ? S.tip
        : touch
          ? `New button: ${ABILITY[S.ability]}.`
          : `Press E for ${ABILITY[S.ability].toLowerCase()}.`,
    );
  }

  /* ---------- Messages ---------- */

  notice(head, words, buttons) {
    text($('noticeHead'), head);
    text($('noticeText'), words);
    $('noticeRow').replaceChildren(...buttons.map(([label, go], i) => button(i ? 'alt' : 'main', label, go)));
    const d = openDialog('notice');
    d.oncancel = e => e.preventDefault();
  }

  /** A friend's link ends with the code of their sea. */
  followLink() {
    const code = /^#([A-Za-z]{5})$/.exec(location.hash)?.[1]?.toUpperCase();
    if (code) this.crew.open(code);
    return code;
  }

  noServer(mode) {
    this.quit();
    const close = () => $('notice').close();
    this.notice('The online seas cannot be reached', 'Check your connection, or sail with bots meanwhile.', [
      ['Try again', () => (close(), this.sail(mode))],
      ['Practice with bots', () => (close(), this.practice(mode))],
      ['Back', close],
    ]);
  }

  /** The tab is hidden: nothing is drawn, so let go of the wheel. */
  sleep() {
    if (this.asleep) return;
    this.asleep = true;
    this.input.release();
    this.sound.sleep(true);
    if (!this.sea) return;
    if (!this.sea.online) return this.steering && this.pause();
    this.sea.drift();
    if (this.steering && !document.hidden) this.hud.news('Click to sail on', 'Your ship drifts while you are away.', 5);
  }
  wakeUp() {
    this.asleep = false;
    this.last = 0;
    this.sound.sleep(false);
    if (this.sea?.online) this.sea.wakeUp();
  }

  takeFocus() {
    focus();
    $('sea').focus({ preventScroll: true });
    if (document.hasFocus()) this.wakeUp();
  }

  /** Noises the picture asks for. */
  noise(name, x, z) {
    if (this.phase === 'title' && name !== 'thunder' && name !== 'firework') return;
    const f = this.view.focus,
      v =
        name === 'thunder' || name === 'firework' || !f ? 0.35 : clamp(1.15 - Math.hypot(x - f.x, z - f.z) / 230, 0, 1);
    if (name === 'crack' && f && f === this.sim.player && !f.alive) this.reporter.inked();
    else this.sound.play(name, v);
  }

  /* ---------- Every frame ---------- */

  /** early: what was tapped before this code was here, see client/start.js. */
  async start(early) {
    this.home = new Home(this, early);
    const code = this.followLink(),
      straight = early.waiting && !code; // no time for the title page
    if (early.straight) this.maiden = new Maiden(this, early);
    addEventListener('hashchange', () => this.phase === 'title' && this.followLink()); // pasted into this very tab
    this.last = this.drawn = 0;
    this.dt = 0.016;
    this.covered = true; // by the picture of the sea
    const shown = new Promise(done => (this.uncovered = done));
    this.portal.open();
    if (straight) {
      this.title.refresh();
      this.sail(this.title.mode);
      this.asked = early.waiting;
    } else this.title.open();
    this.frame(await new Promise(requestAnimationFrame));
    // On a first voyage, nothing may hold up the first picture of the ship.
    this.complete = (this.maiden ? shown : Promise.resolve()).then(() => {
      count('ready', waited());
      return this.view.finish();
    });
    early.tapped?.classList.remove('asked');
    if (straight) return;
    if (early.waiting) this.crew.join(code);
    else early.tapped?.click();
  }

  /** Build every ship while nothing else is going on, so a new kind never causes a hitch in a fight. */
  prepare() {
    const kinds = [...KINDS_SHOWN, 'trader'],
      idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 120),
      next = () => {
        const kind = kinds.shift();
        if (!kind) return;
        shipModel(kind);
        idle(next);
      };
    setTimeout(() => idle(next), 500);
  }

  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    if (this.last && now - this.last < LEAST_FRAME) return;
    // Somebody waits to set sail: no time for the title page. And if they cancel that, it may not be ready yet.
    if (this.phase === 'join' && (this.covered || !this.view.whole)) return;
    if (this.covered && this.view.coming.length) return;
    const took = this.last ? now - this.last : 16,
      began = performance.now();
    this.last = now;
    if (this.options.quality === 'auto') this.sharp.frame(took, now);
    // Smooth out small differences between frames, so motion looks even.
    const real = Math.min(0.12, took / 1000);
    this.dt += (real - this.dt) * (Math.abs(real - this.dt) > 0.02 ? 1 : 0.2);
    if (!this.covered) this.studio.work();
    if (this.paused) {
      if (now - this.drawn > STILL) this.draw(now, 0, 0);
    } else {
      this.advance(this.dt, Math.min(took, 500) / 1000);
      this.draw(now, this.dt, Math.min(took, 500) / 1000);
    }
    this.sharp.work += (performance.now() - began - this.sharp.work) * 0.06;
  }

  /** Move the sea on. sec: real seconds, also when the game cannot keep up. */
  advance(dt, sec) {
    const { sea } = this;
    if (sea?.sim) {
      if (this.steering) {
        const want = this.input.want();
        if (!this.asleep && !this.portal.held) sea.steer(this.maiden ? this.maiden.steer(want) : want);
        this.input.frame(dt);
        if (sea.online && !this.maiden?.waits && this.steered < A_WHILE && (this.steered += sec) >= A_WHILE)
          count('stayed');
      }
      sea.step(dt);
      this.wait(sec);
      this.maiden?.wait(sec);
      if (this.nextWatch > 0 && (this.nextWatch -= sec) <= 0) sea.watchNext();
    } else {
      this.demo.step(Math.min(dt, 0.05));
      this.title.frame(dt);
    }
    const { sim } = this,
      events = sim.events.splice(0);
    for (const e of events) {
      this.view.event(e);
      if (this.phase !== 'title' && this.phase !== 'join') this.reporter.tell(e);
    }
  }

  draw(now, dt, sec) {
    this.drawn = now;
    this.view.frame(dt);
    const { sim } = this,
      p = this.view.focus;
    if (p && !this.view.stage.on) this.hud.frame(sim, p, sec);
    this.hum(sim, dt ? p : null);
    if (this.options.meter) this.meter();
    if (!this.covered) return;
    this.covered = false;
    $('still').ontransitionend = e => e.currentTarget.remove(); // it has faded, and nothing in it has to move any more
    document.body.classList.remove('wait', 'eager'); // the real sea takes over from the picture
    this.uncovered();
  }

  /** Waves, wind, the roar of the hole, and music. */
  hum(sim, p) {
    this.sound.bed(
      p && !this.view.stage.on
        ? {
            danger: clamp(1 - (Math.hypot(p.x, p.z) - 60) / 420, 0, 1) ** 1.8,
            speed: (p.fwd || 0) / 30,
            storm: clamp(1 + sim.stormDepth(p.x, p.z) / 120, 0, 1),
            rain: this.view.storm.wet,
            fight: clamp(1.4 - (p.sinceHit ?? 99) / 8, 0, 1),
            dread: sim.kraken.state === 'sleep' ? '' : sim.kraken.state,
          }
        : { danger: 0.1, title: true },
    );
  }

  meter() {
    const { sea, sharp } = this;
    text($('meter'), `${Math.round(1000 / sharp.avg)} fps${sea?.online ? `, ${num(sea.ping)} ms` : ''}`);
  }
}

/** Build the game behind the title page. early: see start(). */
export async function open(early) {
  const demo = new Sim({ mode: 'ffa' }), // the battle behind the title page
    [view] = await Promise.all([
      View.open($('sea'), demo, tierOf(load('options', {})), {
        hurry: () => early.waiting && !location.hash,
        straight: early.straight,
      }),
      document.fonts.load('400 20px "Lilita One"').catch(() => {}),
    ]),
    app = new App(view, demo);
  if (new URLSearchParams(location.search).has('debug')) window.undertow = app;
  await app.start(early);
  announce(app.profile);
  if (!PORTAL && load('dev', false)) (await import('./owner/panel.js')).start(app);
  await app.complete; // waiting here puts its errors on the page
  app.prepare();
}
