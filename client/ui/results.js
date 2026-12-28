// The end of a voyage: what happened, what it paid, and what to do next.
import { MEDALS } from '../../shared/rewards.js';
import { headStart } from '../../shared/rules.js';
import { SHIPS } from '../../shared/ships.js';
import { nextSkin } from '../../shared/skins.js';
import { $, clock, el, num, openDialog, show, text } from './dom.js';
import { goalRow } from './title.js';

const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

export class Results {
  constructor(app) {
    this.app = app;
    $('results').addEventListener('cancel', e => e.preventDefault()); // Escape would leave you with nothing to press
    $('resAgain').onclick = () => app.again();
    $('resQuit').onclick = () => app.quit();
    $('resWatch').onclick = () => app.watch();
  }

  get isOpen() {
    return $('results').open;
  }

  /** over: { voyage, how, by, pay, practice, lost }. */
  open(over) {
    const v = over.voyage,
      royale = v.mode === 'royale',
      won = royale && v.place === 1,
      { app } = this;
    text($('resHead'), won ? 'Last ship floating!' : this.reason(over));
    text($('resText'), this.story(over, royale, won));
    $('results').classList.toggle('won', won);
    $('resStats').replaceChildren(
      ...[
        royale ? ['place', ordinal(v.place)] : ['gold', num(v.total)],
        ['level', v.level],
        ['ships sunk', v.people + v.bots],
        ['at sea', clock(v.seconds)],
      ].map(([label, value]) => el('div', '', el('b', 'num', value), label)),
    );
    this.pay(over);
    text($('resAgain'), royale ? (app.sea.secret ? 'Wait for the next match' : 'Next match') : 'Sail again');
    show('resWatch', royale && !won && app.sim.storm?.state === 'fight' && !app.sea.secret);
    openDialog('results');
    $('resAgain').focus({ preventScroll: true });
    $('results').scrollTop = 0;
  }

  close() {
    $('results').close();
  }

  reason({ how, by }) {
    if (how === 'kraken') return 'The kraken took you';
    if (how === 'storm') return 'The storm took you';
    return by ? `Sunk by ${by.n}` : 'Your ship is lost';
  }

  story({ voyage, by, pay }, royale, won) {
    if (won) return `You outlasted ${voyage.field - 1} other ships.`;
    const lines = [];
    if (royale) lines.push(`You finished ${ordinal(voyage.place)} of ${voyage.field}.`);
    if (by) lines.push(`They sailed a level ${by.l} ${SHIPS[by.k].name}.`);
    if (pay?.record) lines.push('Your best voyage yet!');
    if (!royale && headStart(voyage.level)) lines.push(`You start again at level ${Math.min(22, voyage.level >> 1)}.`);
    return lines.join(' ');
  }

  pay({ pay, practice, lost }) {
    const box = $('resPay'),
      { app } = this;
    if (!pay) {
      const why = practice
        ? 'Practice does not pay coins. Set sail online to earn some.'
        : lost
          ? 'The harbor lost this voyage in the fog. No coins this time, sorry.'
          : app.sea.secret
            ? 'Private seas do not pay coins.'
            : '';
      box.replaceChildren(el('p', 'dim', why));
      return;
    }
    app.profile.me = pay.me;
    const medals = MEDALS.filter(m => pay.medals.includes(m.id)),
      total = el('b', 'num', 0);
    box.replaceChildren(
      el('div', 'total', el('i', 'coin'), total, el('span', 'dim', `${num(pay.me.coins)} in your purse`)),
      this.saving(pay.me),
      el('ul', 'parts', ...pay.parts.map(([why, n]) => el('li', '', el('span', '', why), el('b', 'num', '+' + n)))),
      ...(medals.length
        ? [el('div', 'medals', ...medals.map(m => el('div', '', el('b', '', m.name), el('span', '', m.text))))]
        : []),
      el('ul', 'goals', ...app.profile.goals.map(goalRow)),
    );
    this.count(total, pay.coins);
    if (pay.coins) app.sound.play('coins');
  }

  /** How close the next skin is. */
  saving(me) {
    const skin = nextSkin(me);
    if (!skin) return '';
    const short = skin.price - me.coins,
      bar = el('i');
    bar.style.setProperty('--v', Math.min(100, (me.coins / skin.price) * 100) + '%');
    return el(
      'div',
      'saving',
      this.app.studio.picture('frigate', { color: this.app.profile.color, skin: skin.id }),
      el(
        'span',
        '',
        short > 0 ? `${num(short)} coins to go for ${skin.name}` : `You can buy ${skin.name} in the shipyard`,
      ),
      bar,
    );
  }

  /** Roll the number up. */
  count(e, n) {
    const began = performance.now(),
      step = now => {
        const k = Math.min(1, (now - began) / 900);
        text(e, '+' + num(n * (1 - (1 - k) ** 3)));
        if (k < 1 && e.isConnected) requestAnimationFrame(step);
      };
    step(began);
  }
}
