// The title page: who you are, how to play, the top 10 and today's goals.
import { MODES } from '../../shared/modes.js';
import { STAMPS, dayOf, rankOf } from '../../shared/rewards.js';
import { COLORS, COLOR_NAMES } from '../../shared/rules.js';
import { SHIPS } from '../../shared/ships.js';
import { count } from '../presence.js';
import { load, save } from '../store.js';
import { $, button, el, num, show, text } from './dom.js';

const PARADE = ['manowar', 'tempest', 'leviathan', 'ghost', 'galleon', 'juggernaut', 'frigate', 'flagship', 'admiral'],
  EVERY = 22; // seconds each ship is on show
const SIGN = {
  ffa: '<path d="M4 27h24l-4 6H8z"/><path d="M15 5h2v20h-2z"/><path d="M18 7c6 3 8 9 8 16h-8zM14 10c-5 3-7 8-7 13h7z"/>',
  teams:
    '<path class="r" d="M5 5h3v28H5z"/><path class="r" d="M8 6h10l-4 6 4 6H8z"/><path class="b" d="M24 9h3v24h-3z"/><path class="b" d="M24 10H15l3 5-3 6h9z"/>',
  royale:
    '<path fill-rule="evenodd" d="M16 3a15 15 0 1 0 0 30 15 15 0 0 0 0-30m0 4a11 11 0 1 1 0 22 11 11 0 0 1 0-22"/><path d="M18 9l-7 10h4l-1 8 7-11h-4z"/>',
};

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
    $('name').value = profile.name;
    $('name').oninput = () => profile.setName($('name').value);
    COLORS.forEach((color, i) => {
      const b = button('', el('i'), () => {
        profile.setColor(color);
        this.flags();
        this.cast();
      });
      b.ariaLabel = COLOR_NAMES[i] + ' sails';
      b.firstChild.style.background = color;
      $('flags').append(b);
    });
    for (const m of Object.values(MODES)) {
      const b = button('', el('span', '', m.name), () => this.pick(m.id));
      b.role = 'radio';
      b.dataset.mode = m.id;
      b.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 32 36" aria-hidden="true">${SIGN[m.id]}</svg>`);
      $('modes').append(b);
    }
    this.flags();
    this.pick(this.mode);
    $('papers').onsubmit = e => {
      e.preventDefault();
      count('tapped');
      app.sail(this.mode);
    };
    // The first time there is only one button, see client/start.js.
    $('toAll').onclick = () => {
      document.body.classList.remove('new');
      this.label();
      this.place();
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
    [...$('flags').children].forEach((b, i) => (b.ariaPressed = COLORS[i] === this.app.profile.color));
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
    const { top } = this.app.profile;
    if (top && !top.week.length) this.list = 'top';
    this.news();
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

  /** A friend's score to beat. The first time it takes the place of the words about the game. */
  dare(rival) {
    show('dare', !!rival);
    if (!rival) return;
    const { name, gold, kind, back } = rival,
      ship = SHIPS[kind] ? ` with the ${SHIPS[kind].name}` : '',
      ask = back ? 'Take it back?' : 'Can you beat that?';
    text($('dareHead'), back ? `${name} beat your score!` : 'You have been challenged');
    text($('dareText'), `${name} got ${num(gold)} gold. ${ask}`);
    text($('pitch'), `${name} got ${num(gold)} gold${ship}. ${ask}`);
  }

  label() {
    const first = document.body.classList.contains('new');
    text($('play'), this.app.profile.reachable === false ? 'Try to connect' : first ? 'Play now' : 'Set sail');
  }

  topList() {
    const { me, top, reachable } = this.app.profile,
      rows = top?.[this.list] || [];
    for (const b of $('topWhich').children) b.ariaPressed = b.dataset.v === this.list;
    text($('topMine'), me.best ? `Your best: ${num(me.best)}` : '');
    $('topList').replaceChildren(
      ...rows.map((r, i) =>
        el('li', '', el('span', 'num', i + 1), el('b', '', r.name), el('span', 'num', num(r.gold))),
      ),
    );
    if (!rows.length)
      $('topList').append(
        el(
          'p',
          'dim',
          reachable === false
            ? 'The harbor cannot be reached right now. You can still practice with bots.'
            : top
              ? 'Nobody yet. The first name here could be yours.'
              : 'Reading the log…',
        ),
      );
  }

  /** The seven-day card. Today's stamp comes with the first voyage of a minute or more. */
  stamps({ n, day }) {
    const done = day === dayOf(Date.now()),
      have = done ? n : n % STAMPS.length; // a full card starts over the day after
    $('stamps').replaceChildren(
      ...STAMPS.map((coins, i) =>
        el('span', i < have ? 'on' : i === have && !done ? 'next' : '', i < have ? '✓' : String(coins)),
      ),
      el('p', 'dim', done ? 'Stamped today. Come back tomorrow for more.' : `Sail today for ${STAMPS[have]} coins.`),
    );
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
      above = Math.max(box('logo').bottom, box('top').bottom), // the menu is not there the first time
      panel = box(this.app.yard.isOpen ? 'yard' : 'papers'),
      boards = box('boards'), // empty when it is hidden
      wide = panel.left + panel.right < w * 0.8; // the panel is on the left, not in the middle
    stage.middle = wide
      ? [(panel.right + (boards.width ? boards.left : w)) / 2 / w, 0.52]
      : [0.5, (above + panel.top) / 2 / h];
  }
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
