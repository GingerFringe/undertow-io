// The title page: who you are, how to play, the top 10 and today's goals.
import { MODES } from '../../shared/modes.js';
import { STAMPS, dayOf, rankOf } from '../../shared/rewards.js';
import { count } from '../presence.js';
import { load, save } from '../store.js';
import { $, el, num, show, text } from './dom.js';

const PARADE = ['manowar', 'tempest', 'leviathan', 'ghost', 'galleon', 'juggernaut', 'frigate', 'flagship', 'admiral'],
  EVERY = 22; // seconds each ship is on show

export class Title {
  constructor(app) {
    this.app = app;
    this.mode = load('mode', 'ffa');
    if (!MODES[this.mode]) this.mode = 'ffa';
    this.list = 'week';
    this.shown = 0; // the ship in the picture that is there first, see #still
    this.build();
  }

  build() {
    const { app } = this,
      { profile } = app;
    // From here on the page does its work itself, and no longer client/start.js.
    $('name').oninput = () => profile.setName($('name').value);
    for (const b of $('flags').children)
      b.onclick = () => {
        profile.setColor(b.dataset.color);
        this.flags();
        this.cast();
      };
    for (const b of $('modes').children) b.onclick = () => this.pick(b.dataset.mode);
    this.flags();
    this.pick(this.mode);
    $('papers').onsubmit = e => {
      e.preventDefault();
      count('tapped');
      app.sail(this.mode);
    };
    for (const b of $('topWhich').children)
      b.onclick = () => {
        this.list = b.dataset.v;
        this.topList();
      };
    $('practice').onclick = () => app.practice(this.mode);
    $('toYard').onclick = () => app.yard.open();
    $('toGuide').onclick = () => app.guide.open(app.view.stage.ship.kind);
    $('toSettings').onclick = () => app.settings.open();
    $('toCrew').onclick = () => app.crew.open();
    $('toBoards').onclick = () => $('boards').classList.add('open');
    $('boardsX').onclick = () => $('boards').classList.remove('open');
    $('dareX').onclick = () => {
      show('dare', false);
      this.place();
      app.profile.drop().catch(() => {}); // it comes back the next time, no harm done
    };
  }

  flags() {
    for (const b of $('flags').children) b.ariaPressed = b.dataset.color === this.app.profile.color;
  }

  pick(mode) {
    this.mode = mode;
    save('mode', mode);
    for (const b of $('modes').children) b.ariaChecked = b.dataset.mode === mode;
    text($('modeTip'), MODES[mode].tip);
  }

  open() {
    this.app.view.stage.wantClose = 0;
    show('title', true);
    this.cast();
    this.place();
    this.refresh();
  }

  async refresh() {
    this.news();
    await this.app.account.arrive();
    await this.app.profile.refresh();
    // What this captain wears is only known now
    const { ship } = this.app.view.stage,
      { skin, trail } = this.app.look;
    if (ship && !this.app.yard.isOpen && (ship.skin !== skin || ship.trail !== trail)) this.cast();
    this.news();
    this.app.contest.news();
  }

  /** Fill in everything the server knows. */
  news() {
    const { profile } = this.app,
      { me, top } = profile,
      r = rankOf(me.fame),
      n = top?.online || 0;
    text($('coins'), num(me.coins));
    this.app.shop.signs();
    this.app.account.signs();
    text($('rankName'), `Rank ${r.n} ${r.title}`);
    text($('rankNext'), `${num(r.to - me.fame)} fame to go`);
    $('rankLine').lastElementChild.style.setProperty('--v', ((me.fame - r.from) / (r.to - r.from)) * 100 + '%');
    this.dare(profile.rival);
    this.topList();
    show('goals', profile.goals.length > 0);
    $('goalList').replaceChildren(...profile.goals.map(goalRow));
    this.stamps(me.stamps);
    this.label();
    $('play').dataset.note = n > 1 ? `${num(n)} captains at sea` : '';
    for (const b of $('modes').children) {
      const here = top?.modes?.[b.dataset.mode] || 0;
      b.dataset.here = here ? num(here) : '';
      b.title = here ? `${num(here)} at sea right now` : '';
    }
  }

  /** A friend's score to beat. Who follows the friend's link finds it on the page already, see dress() in server/web.js. */
  dare(rival) {
    if (!rival && this.app.profile.reachable === null) return;
    show('dare', !!rival);
    if (!rival) return;
    const { name, gold, back } = rival,
      ask = back ? 'Take it back?' : 'Can you beat that?';
    text($('dareHead'), back ? `${name} beat your score!` : 'You have been challenged');
    text($('dareText'), `${name} got ${num(gold)} gold. ${ask}`);
  }

  label() {
    text($('play'), this.app.profile.reachable === false ? 'Try to connect' : 'Set sail');
  }

  /** This week's contest, or the best of all time. */
  topList() {
    const { me, top, reachable } = this.app.profile,
      { contest } = this.app,
      week = this.list === 'week',
      rows = (top?.[this.list] || []).slice(0, week ? 5 : 10), // the prize needs some of the room
      won = (week && top?.won) || [];
    for (const b of $('topWhich').children) b.ariaPressed = b.dataset.v === this.list;
    text($('topHead'), week ? 'Weekly contest' : 'Highest gold ever');
    show('contest', week);
    if (week) contest.board();
    $('topList').classList.toggle('week', week);
    $('topList').replaceChildren(
      ...rows.map((r, i) =>
        el('li', '', el('span', 'num', i + 1), el('b', '', r.name), el('span', 'num', num(r.gold))),
      ),
    );
    if (!top)
      $('topList').append(
        el(
          'p',
          'dim',
          reachable === false
            ? 'The harbor cannot be reached right now. You can still practice with bots.'
            : 'Reading the log…',
        ),
      );
    text($('topMine'), week ? top && contest.standing() : me.best ? `Your best: ${num(me.best)}` : '');
    text($('topWon'), won.length ? `Last week: ${won.map(w => w.name).join(', ')}` : '');
  }

  /** The seven-day card. Today's stamp comes with the first voyage of a minute or more. */
  stamps(card) {
    $('stamps').replaceChildren(...stampCard(card));
  }

  cast() {
    const { view } = this.app;
    this.since = 0;
    view.stage.cast(PARADE[this.shown], this.app.look);
  }

  /** Every frame while the title page is up. */
  frame(dt) {
    if ((this.since += dt) < EVERY) return;
    this.shown = (this.shown + 1) % PARADE.length;
    const { ship } = this.app.view.stage;
    this.app.view.effects.spray(ship.x, ship.z, 2.6);
    this.cast();
  }

  /** Tell the camera which part of the window the ship can use, so nothing covers it. */
  place() {
    const { stage, w, h } = this.app.view,
      box = id => $(id).getBoundingClientRect(),
      above = Math.max(box('logo').bottom, box('top').bottom), // on upright phones the menu is below the logo
      panel = box(this.app.yard.isOpen ? 'yard' : 'papers'),
      boards = box('boards'), // empty when it is hidden
      wide = panel.left + panel.right < w * 0.8; // the panel is on the left, not in the middle
    stage.middle = wide
      ? [(panel.right + (boards.width ? boards.left : w)) / 2 / w, 0.52]
      : [0.5, (above + panel.top) / 2 / h];
  }
}

/** When the next day begins for the game, which is not midnight for most people. */
function nextDay() {
  const next = new Date((dayOf(Date.now()) + 1) * 864e5);
  return next.getDate() === new Date().getDate()
    ? `after ${next.toLocaleTimeString([], { hour: 'numeric', minute: next.getMinutes() ? '2-digit' : undefined })}`
    : 'tomorrow';
}

/** The seven-day card: what you have, and what the next day brings. */
export function stampCard({ n, day }) {
  const done = day === dayOf(Date.now()),
    have = done ? n : n % STAMPS.length, // a full card starts over the day after
    next = STAMPS[have % STAMPS.length];
  return [
    ...STAMPS.map((coins, i) =>
      el('span', i < have ? 'on' : i === have && !done ? 'next' : '', i < have ? '✓' : String(coins)),
    ),
    el('p', 'dim', done ? `Come back ${nextDay()} for ${next} coins.` : `Sail today for ${next} coins.`),
  ];
}

/** One daily goal with how far along it is. */
export function goalRow(g) {
  const done = g.got >= g.n,
    bar = el('i');
  bar.style.setProperty('--v', (g.got / g.n) * 100 + '%');
  return el(
    'li',
    done ? 'done' : '',
    el('span', '', g.text),
    el('span', 'pay', done ? 'Done' : el('i', 'coin'), done ? null : g.coins),
    bar,
  );
}
