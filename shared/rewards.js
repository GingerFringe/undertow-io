// Coins, fame, daily goals and medals. Only voyages on public seas count.
import { SHIPS } from './ships.js';

/** What one voyage pays. v is the log the server kept; see Sim.makeShip and Room.finish. */
export function coinsFor(v, best) {
  const parts = [],
    add = (why, n) => n >= 1 && parts.push([why, Math.round(n)]);
  add('Gold earned', 2.1 * Math.pow(v.gold / 100, 0.55));
  add('Captains sunk', Math.min(80, v.people * 4));
  add('Bots sunk', Math.min(15, v.bots * 0.5));
  add('Kraken arms cut', Math.min(40, v.arms * 3));
  add('Relics delivered', Math.min(20, v.relics));
  add('Pearls delivered', Math.min(45, v.pearls * 15));
  if (v.level >= 60) add('Reached level 60', 20);
  if (v.mode === 'royale') add(placeName(v.place), placeCoins(v.place, v.field, v.rivals));
  else if (v.total > 3000 && v.total > best) add('New personal best', 15);
  return parts;
}

/** Beating people pays more than beating bots. */
function placeCoins(place, field, rivals) {
  if (place === 1) return Math.min(100, 30 + 7 * rivals);
  if (place <= 3) return Math.min(45, 15 + 3 * rivals) - (place === 3 ? 5 : 0);
  return place <= field / 2 ? 5 : 0;
}
const placeName = n => (n === 1 ? 'Last ship floating' : n <= 3 ? `Finished number ${n}` : 'Top half');

export const TIDE_COINS = 15;
/** Extra coins for winning again and again. */
export const streakCoins = wins => Math.min(25, Math.max(0, wins - 1) * 5);

/* ---------- Fame: it never goes down, and it makes your rank ---------- */

const TITLES = [
  [1, 'Deckhand'],
  [3, 'Sailor'],
  [6, 'Bosun'],
  [10, 'Gunner'],
  [15, 'First Mate'],
  [20, 'Corsair'],
  [27, 'Buccaneer'],
  [35, 'Commodore'],
  [45, 'Vice Admiral'],
  [55, 'Admiral'],
  [70, 'Pirate Lord'],
  [85, 'Sea Legend'],
  [100, 'Equal of the Kraken'],
];
export const fameFor = v =>
  Math.round(
    v.gold / 50 +
      v.people * 20 +
      v.bots * 6 +
      v.arms * 15 +
      v.relics * 10 +
      v.pearls * 50 +
      (v.mode === 'royale' && v.place === 1 ? 150 : 0),
  );
/** Fame needed for a rank. */
const fameNeed = rank => Math.round(60 * Math.pow(rank - 1, 1.6));
/** { n, title, from, to }: the rank, and the fame where it began and where the next one waits. */
export function rankOf(fame) {
  let n = 1;
  while (fameNeed(n + 1) <= fame) n++;
  return { n, title: TITLES.findLast(([from]) => from <= n)[1], from: fameNeed(n), to: fameNeed(n + 1) };
}
const rankCoins = n => Math.min(60, 8 + 2 * n);
/** Coins for every rank between two amounts of fame. */
export function rankPay(before, after) {
  const out = [];
  for (let n = rankOf(before).n + 1; fameNeed(n) <= after; n++) out.push([`Rank ${n}`, rankCoins(n)]);
  return out;
}

/* ---------- Seven days: a stamp for each day you sail. Missing a day costs nothing ---------- */

export const STAMPS = [10, 12, 15, 18, 22, 26, 50];

/* ---------- The logbook: every kind of ship you have sailed ---------- */

export const LOGBOOK = Object.keys(SHIPS).filter(k => SHIPS[k].tier > 0 && k !== 'trader');
export const logCoins = kind => [0, 2, 3, 6, 15][SHIPS[kind].tier];

/* ---------- Daily goals ---------- */

// key: which number of a voyage counts toward the goal. most: the best single voyage counts, not the sum.
const GOALS = [
  { id: 'gold', key: 'gold', n: 8000, coins: 22, text: 'Earn 8,000 gold' },
  { id: 'sink', key: 'sinks', n: 8, coins: 24, text: 'Sink 8 ships' },
  { id: 'arms', key: 'arms', n: 2, coins: 28, text: 'Help cut 2 kraken arms' },
  { id: 'relic', key: 'relics', n: 4, coins: 24, text: 'Deliver 4 relics' },
  { id: 'pearl', key: 'pearls', n: 1, coins: 35, text: "Bring home the Kraken's Pearl" },
  { id: 'break', key: 'breaks', n: 60, coins: 18, text: 'Break 60 crates and wrecks' },
  { id: 'royale', key: 'royales', n: 2, coins: 20, text: 'Play 2 battle royales' },
  { id: 'top5', key: 'top5', n: 1, coins: 26, text: 'Finish in the top 5 of a battle royale' },
  { id: 'level', key: 'level', n: 30, coins: 28, most: true, text: 'Reach level 30' },
  { id: 'time', key: 'minutes', n: 15, coins: 18, text: 'Spend 15 minutes at sea' },
  { id: 'teams', key: 'teamGold', n: 4000, coins: 22, text: 'Earn 4,000 gold for your team' },
];
export const dayOf = ms => Math.floor(ms / 864e5);
/** Weeks begin on Monday. */
export const weekOf = ms => Math.floor((dayOf(ms) + 3) / 7);
/** Three goals a day, the same for everyone. */
export function goalsFor(day) {
  const out = [];
  let seed = (day * 2654435761) >>> 0;
  while (out.length < 3) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const g = GOALS[(seed >>> 8) % GOALS.length];
    if (!out.includes(g)) out.push(g);
  }
  return out;
}

export const MEDALS = [
  { id: 'first', key: 'sinks', n: 1, coins: 10, name: 'First Blood', text: 'Sink a ship' },
  { id: 'hunter', key: 'sinks', n: 50, coins: 30, name: 'Privateer', text: 'Sink 50 ships' },
  { id: 'terror', key: 'sinks', n: 500, coins: 150, name: 'Terror of the Seas', text: 'Sink 500 ships' },
  { id: 'duel', key: 'people', n: 10, coins: 40, name: 'Duelist', text: 'Sink 10 real captains' },
  { id: 'arm', key: 'arms', n: 1, coins: 15, name: 'Arm Wrestler', text: 'Help cut a kraken arm' },
  { id: 'kraken', key: 'arms', n: 25, coins: 100, name: 'Kraken Slayer', text: 'Cut 25 kraken arms' },
  { id: 'relic', key: 'relics', n: 25, coins: 50, name: 'Relic Runner', text: 'Deliver 25 relics' },
  { id: 'pearl', key: 'pearls', n: 5, coins: 80, name: 'Pearl Diver', text: 'Bring home 5 pearls' },
  { id: 'rich', key: 'gold', n: 250000, coins: 100, name: 'Treasure Hold', text: 'Earn 250,000 gold in all' },
  { id: 'top', key: 'tops', n: 1, coins: 80, name: 'Living Legend', text: 'Reach level 60' },
  { id: 'log', key: 'ships', n: 20, coins: 60, name: 'Old Salt', text: 'Sail 20 kinds of ship' },
  { id: 'logs', key: 'ships', n: LOGBOOK.length, coins: 400, name: 'Sailed Them All', text: 'Sail every kind of ship' },
  { id: 'win', key: 'wins', n: 1, coins: 50, name: 'Last One Floating', text: 'Win a battle royale' },
  { id: 'wins', key: 'wins', n: 10, coins: 200, name: 'Storm King', text: 'Win 10 battle royales' },
  { id: 'tide', key: 'tides', n: 10, coins: 60, name: 'Tide Turner', text: 'Win 10 tides with your team' },
];
