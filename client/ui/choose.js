// Picking your next ship. The cards stay out of the way of steering, and always all fit on the screen.
// With a mouse one click takes a ship. On a phone there is no room for words on every card: a tap shows what a ship
// is like, and a second tap takes it.
import { SHIPS, next } from '../../shared/ships.js';
import { $, button, el, show, text } from './dom.js';
import { bars } from './ships.js';

const LAYOUTS = [
  // style, narrowest and widest card. Roomiest first.
  ['tall', 170, 230],
  ['wide', 250, 380],
  ['slim', 200, 380],
  ['thin', 170, 380],
  ['tiny', 118, 260],
];
const PHONE = [['mini', 84, 124]];

export class Choose {
  constructor(app) {
    this.app = app;
    this.offered = 0; // the ship tier already shown, so "decide later" is respected until the next one
    $('later').onclick = () => this.close();
    $('pick').onclick = () => this.open();
    $('chooseGo').onclick = () => this.take(this.kind);
    $('chooseGuide').onclick = () => app.guide.open(app.sim.player.kind);
  }

  get isOpen() {
    return !$('choose').hidden;
  }

  reset() {
    this.offered = 0;
    this.close();
  }

  /** Offer by itself once per tier, and only when nobody is shooting at you. */
  offer(p) {
    show('pick', !!p.choose && p.alive && !this.isOpen);
    if (p.choose) text($('pick'), this.app.input.touch ? 'New ship' : 'New ship ready (C)');
    if (!p.choose || !p.alive) return this.close();
    if (this.isOpen || this.offered > SHIPS[p.kind].tier || p.sinceHit < 4) return;
    const { sim } = this.app,
      near = o => Math.hypot(o.x - p.x, o.z - p.z) < 110,
      foe = s => s !== p && s.alive && !s.npc && !sim.allies(s, p) && near(s);
    if (!sim.ships.some(foe) && !sim.kraken.arms.some(near)) this.open();
  }

  open() {
    const p = this.app.sim.player,
      { touch } = this.app.input;
    if (!p.choose) return;
    this.at = performance.now();
    this.offered = SHIPS[p.kind].tier + 1;
    $('paths').replaceChildren(
      ...next(p.kind).map((kind, i) => {
        const S = SHIPS[kind],
          b = button('', this.app.studio.picture(kind, this.app.look), () =>
            touch && kind !== this.kind ? this.look(kind) : this.take(kind),
          );
        b.dataset.kind = kind;
        b.append(el('b', '', touch ? '' : el('kbd', '', i + 1), S.name), el('p', '', S.tip), bars(kind));
        return b;
      }),
    );
    show('choose', true);
    document.body.classList.add('choosing');
    this.look(touch ? next(p.kind)[0] : null);
    this.fit();
  }

  /** On a phone: say what a ship is like. */
  look(kind) {
    this.kind = kind;
    text($('chooseHead'), kind ? SHIPS[kind].name : 'Pick your next ship');
    text($('chooseTip'), kind ? SHIPS[kind].tip : '');
    show('chooseGo', !!kind);
    for (const b of $('paths').children) b.ariaPressed = b.dataset.kind === kind;
  }

  close() {
    show('choose', false);
    document.body.classList.remove('choosing');
  }

  take(kind) {
    if (performance.now() - this.at < 350) return; // a click meant for the sea
    this.app.sea.choose(kind);
    this.close();
  }

  /** Number keys. */
  key(n) {
    $('paths').children[n]?.click();
  }

  /** Few rows first, then the roomiest cards, until every ship fits without scrolling. */
  fit() {
    if (!this.isOpen) return;
    const box = $('choose'),
      list = $('paths'),
      n = list.children.length,
      room = box.clientWidth - 24;
    const ways = [];
    for (let cols = n; cols > 0; cols--)
      for (const l of this.app.input.touch ? PHONE : LAYOUTS) ways.push([cols, ...l]);
    ways.sort((a, b) => (a[1] === 'tiny') - (b[1] === 'tiny')); // names alone are the last resort
    for (const [cols, style, min, max] of ways) {
      const w = Math.floor(Math.min(max, (room - 8 * (cols - 1)) / cols));
      if (w < min) continue;
      list.className = style;
      list.style.setProperty('--w', w + 'px');
      list.style.width = w * cols + 8 * (cols - 1) + 'px';
      const cut = [...list.children].some(b => b.scrollWidth > b.clientWidth + 1);
      if (!cut && box.scrollHeight <= box.clientHeight + 1) return;
    }
  }
}
