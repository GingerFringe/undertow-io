// The end of a voyage: what happened, what it paid, and what to do next.
/* global PORTAL */
import { EXTRA } from '../../shared/extras.js';
import { MEDALS, STAMPS, rankOf } from '../../shared/rewards.js';
import { headStart } from '../../shared/rules.js';
import { SHIPS } from '../../shared/ships.js';
import { nextSkin, ownsSkin } from '../../shared/skins.js';
import { charm } from './charms.js';
import { $, button, clock, el, num, openDialog, show, text } from './dom.js';
import { goalRow, stampCard } from './title.js';

const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

const ENDS = {
  kraken: 'The kraken took you',
  storm: 'The storm took you',
  bolt: 'Struck by lightning',
  eddy: 'A whirlpool took you',
};
/** What ended a voyage, as a headline. */
export const reason = ({ how, by }) => ENDS[how] || (by ? `Sunk by ${by.n}` : 'Your ship is lost');

const DARE = 'Challenge a friend';

export class Results {
  constructor(app) {
    this.app = app;
    $('results').addEventListener('cancel', e => e.preventDefault()); // Escape would leave you with nothing to press
    $('resAgain').onclick = () => (app.maiden ? app.quit() : app.again());
    $('resQuit').onclick = () => app.quit();
    $('resWatch').onclick = () => app.watch();
    $('resDare').onclick = async () => text($('resDare'), (await app.crew.dare(this.voyage)) || DARE);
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
    text($('resHead'), won ? 'Last ship floating!' : reason(over));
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
    if (app.maiden) text($('resAgain'), 'Continue'); // to the home page, which they have not seen yet
    show('resQuit', !app.maiden);
    this.voyage = over.pay?.me.voyage;
    text($('resDare'), DARE);
    show('resDare', !PORTAL && !royale && this.voyage?.gold > 0);
    show('resWatch', royale && !won && app.sim.storm?.state === 'fight' && !app.sea.secret);
    openDialog('results');
    $('resAgain').focus({ preventScroll: true });
    $('results').scrollTop = 0;
  }

  close() {
    $('results').close();
  }

  story({ voyage, by, pay }, royale, won) {
    if (won) return `You outlasted ${voyage.field - 1} other ships.`;
    const lines = [];
    if (royale) lines.push(`You finished ${ordinal(voyage.place)} of ${voyage.field}.`);
    if (by) lines.push(`They sailed a level ${by.l} ${SHIPS[by.k].name}.`);
    const { rival } = pay || {};
    if (rival?.beat) lines.push(`You beat ${rival.name} by ${num(voyage.total - rival.gold)} gold!`);
    else if (rival) lines.push(`${num(rival.gold - voyage.total + 1)} more gold and you beat ${rival.name}.`);
    if (pay?.record) lines.push('Your best voyage yet!');
    else if (pay && !royale && voyage.total > pay.me.best * 0.7 && voyage.total < pay.me.best)
      lines.push(`Only ${num(pay.me.best - voyage.total)} gold short of your best.`);
    if (!royale && headStart(voyage.level)) lines.push(`You start again at level ${Math.min(22, voyage.level >> 1)}.`);
    return lines.join(' ');
  }

  pay({ pay, practice, lost, dev }) {
    const box = $('resPay'),
      { app } = this;
    if (!pay) {
      const why = practice
        ? 'Practice does not pay coins. Set sail online to earn some.'
        : lost
          ? 'The harbor lost this voyage in the fog. No coins this time, sorry.'
          : dev
            ? 'Dev voyages do not count.'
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
      app.contest.row(),
      this.saving(pay.me),
      this.keep(),
      this.tomorrow(pay.me),
      app.home.row(),
      rankRow(pay.me.fame, pay.fame),
      el('ul', 'parts', ...pay.parts.map(([why, n]) => el('li', '', el('span', '', why), el('b', 'num', '+' + n)))),
      ...(medals.length
        ? [el('div', 'medals', ...medals.map(m => el('div', '', el('b', '', m.name), el('span', '', m.text))))]
        : []),
      el('ul', 'goals', ...app.profile.goals.map(goalRow)),
    );
    this.count(total, pay.coins);
    if (pay.coins) app.sound.play('coins');
  }

  /** Guests can keep what they earned. */
  keep() {
    const { account } = this.app;
    if (!account.offers) return '';
    return el(
      'p',
      'keep',
      'These coins are only on this device.',
      button('', 'Sign in to keep them', () => account.open()),
    );
  }

  /** Why to come back: the seven-day card, and what a full one brings. */
  tomorrow(me) {
    const left = STAMPS.length - (me.stamps.n % STAMPS.length),
      gift = EXTRA.lanterns;
    return el(
      'div',
      'card',
      ...stampCard(me.stamps),
      ownsSkin(me, gift.id)
        ? ''
        : el('p', 'dim', charm(gift.id), `${left} more ${left === 1 ? 'day' : 'days'} for the ${gift.name}.`),
    );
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

/** Your captain's rank and the way to the next one. won: fame this voyage brought. */
function rankRow(fame, won) {
  const r = rankOf(fame),
    bar = el('i'),
    up = fame - won < r.from;
  bar.style.setProperty('--v', ((fame - r.from) / (r.to - r.from)) * 100 + '%');
  return el(
    'div',
    'rankup',
    el('b', '', `Rank ${r.n} ${r.title}`),
    el('span', '', up ? 'New rank!' : `+${num(won)} fame. ${num(r.to - fame)} to rank ${r.n + 1}`),
    bar,
  );
}
