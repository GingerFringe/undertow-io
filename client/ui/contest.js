// The weekly contest on the page: the prize, how long it takes, how you are doing, and the news that you won.
import { PLACES, PRIZE_COINS, endOf, prizeFor } from '../../shared/contest.js';
import { weekOf } from '../../shared/rewards.js';
import { SKIN } from '../../shared/skins.js';
import { load, save } from '../store.js';
import { $, el, num, openDialog, text } from './dom.js';

const MINUTE = 60e3,
  HOUR = 60 * MINUTE,
  many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`,
  PLACE = ['', 'first', 'second', 'third'];

/** How long something still takes, in words. */
function timeLeft(ms) {
  if (ms < HOUR) return many(Math.max(1, Math.round(ms / MINUTE)), 'minute');
  const hours = Math.floor(ms / HOUR);
  return hours < 48 ? many(hours, 'hour') : `${Math.floor(hours / 24)} days`;
}

export class Contest {
  constructor(app) {
    this.app = app;
    $('prizeGo').onclick = () => {
      $('prize').close();
      if (this.skin) app.yard.open(this.skin);
    };
    $('prizeX').onclick = () => $('prize').close();
  }

  get week() {
    return weekOf(Date.now());
  }
  /** What this captain would win, or nothing when they have it all. */
  get prize() {
    return prizeFor(this.app.profile.me, this.week);
  }

  picture(skin) {
    return skin
      ? this.app.studio.picture('frigate', { color: this.app.profile.color, skin: skin.id })
      : el('i', 'coin');
  }

  /** Above this week's list. */
  board() {
    const { prize } = this;
    $('contest').replaceChildren(
      this.picture(prize),
      el(
        'p',
        '',
        `The top ${PLACES} win `,
        el('b', '', prize ? prize.name : `${PRIZE_COINS} coins`),
        prize ? ', a skin nobody can buy.' : '.',
      ),
      el('p', 'dim', `Ends in ${timeLeft(endOf(this.week) - Date.now())}.`),
    );
  }

  /** Below it: where you are. */
  standing() {
    const { me, top } = this.app.profile,
      free = PLACES - (top?.week.length || 0);
    if (!me.race)
      return free > 0
        ? `${free === PLACES ? `All ${PLACES} places are` : many(free, 'place') + (free > 1 ? ' are' : ' is')} still free. Set sail!`
        : 'Your best voyage of the week counts.';
    const { place, beat } = me.race;
    return `You are number ${place}. ${beat ? `Beat ${num(beat)} to win.` : 'Stay there to win!'}`;
  }

  /** At the end of a voyage. */
  row() {
    const { race } = this.app.profile.me,
      { prize } = this;
    if (!race) return '';
    const bar = el('i'),
      what = prize ? `the ${prize.name} skin` : `${PRIZE_COINS} coins`;
    bar.style.setProperty('--v', (race.beat ? Math.min(99, (race.gold / race.beat) * 100) : 100) + '%');
    return el(
      'div',
      'saving',
      this.picture(prize),
      el(
        'span',
        '',
        race.beat
          ? `Number ${race.place} this week. Beat ${num(race.beat)} gold in one voyage to win ${what}`
          : `Number ${race.place} this week! Stay in the top ${PLACES} to win ${what}`,
      ),
      bar,
    );
  }

  /** You won last week. Said once on every device. */
  news() {
    const { won } = this.app.profile.me;
    if (!won || this.app.phase !== 'title' || load('won', 0) >= won.week || document.querySelector('dialog[open]'))
      return;
    save('won', won.week);
    this.skin = won.skin;
    const name = won.skin && SKIN[won.skin].name;
    $('prizePic').replaceChildren(this.picture(SKIN[won.skin]));
    text($('prizeHead'), won.place === 1 ? 'You won the week!' : `You came ${PLACE[won.place]}!`);
    text(
      $('prizeText'),
      `Your voyage of ${num(won.gold)} gold was ${won.place === 1 ? 'the best' : `number ${won.place}`} of last week. ${
        name ? `${name} is yours, and nobody can buy it.` : `That brings ${won.coins} coins.`
      }`,
    );
    text($('prizeGo'), name ? 'Put it on' : 'All right');
    openDialog('prize');
    this.app.sound.play('bank');
  }
}
