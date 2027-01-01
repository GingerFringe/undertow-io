// The weekly contest: whoever has one of the three best voyages of the week wins a skin that nobody can buy.
// Every week has another prize. Voyages are ranked by their gold, like in the top 10.
import { weekOf } from './rewards.js';
import { SKINS } from './skins.js';

export const PLACES = 3;
export const PRIZES = SKINS.filter(s => s.earn === 'contest');
/** For a winner who has every prize already. */
export const PRIZE_COINS = 500;
/** The first week with a prize. Weeks before it had no contest. */
export const FIRST_WEEK = weekOf(Date.UTC(2027, 0, 1));

/** The prize of a week. */
export const prizeOf = week => PRIZES[(week - FIRST_WEEK) % PRIZES.length];
/** What a captain would win: that one, or the next one they do not have. Nothing once they have them all. */
export const prizeFor = (p, week) => PRIZES.map((_, i) => prizeOf(week + i)).find(s => !p.skins.includes(s.id));
/** The moment a week is over, as weekOf() in rewards.js counts them. */
export const endOf = week => (week * 7 + 4) * 864e5;
