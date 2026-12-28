// Coins, daily goals and medals. Only voyages on public seas count.

/** What one voyage pays. v is the log the server kept; see Sim.makeShip and Room.finish. */
export function coinsFor(v, best) {
  const parts = [],
    add = (why, n) => n >= 1 && parts.push([why, Math.round(n)]);
  add('Gold earned', 4.2 * Math.pow(v.gold / 100, 0.55));
  add('Captains sunk', Math.min(150, v.people * 6));
  add('Bots sunk', Math.min(40, v.bots * 2));
  add('Kraken arms cut', v.arms * 6);
  add('Relics delivered', Math.min(45, v.relics * 3));
  if (v.level >= 45) add('Reached level 45', 40);
  if (v.mode === 'royale') add(placeName(v.place), placeCoins(v.place, v.field, v.rivals));
  else if (v.total > 1500 && v.total > best) add('New personal best', 25);
  return parts;
}

/** Beating people pays more than beating bots. */
function placeCoins(place, field, rivals) {
  if (place === 1) return Math.min(160, 60 + 10 * rivals);
  if (place <= 3) return Math.min(75, 30 + 5 * rivals) - (place === 3 ? 10 : 0);
  return place <= field / 2 ? 12 : 0;
}
const placeName = n => (n === 1 ? 'Last ship floating' : n <= 3 ? `Finished number ${n}` : 'Top half');

export const TIDE_COINS = 30;
/** Extra coins for winning again and again. */
export const streakCoins = wins => Math.min(50, Math.max(0, wins - 1) * 10);

// key: which number of a voyage counts toward the goal. most: the best single voyage counts, not the sum.
const GOALS = [
  { id: 'gold', key: 'gold', n: 6000, coins: 45, text: 'Earn 6,000 gold' },
  { id: 'sink', key: 'sinks', n: 6, coins: 45, text: 'Sink 6 ships' },
  { id: 'arms', key: 'arms', n: 2, coins: 50, text: 'Help cut 2 kraken arms' },
  { id: 'relic', key: 'relics', n: 3, coins: 45, text: 'Deliver 3 relics' },
  { id: 'break', key: 'breaks', n: 50, coins: 35, text: 'Break 50 crates and wrecks' },
  { id: 'royale', key: 'royales', n: 2, coins: 40, text: 'Play 2 battle royales' },
  { id: 'top5', key: 'top5', n: 1, coins: 50, text: 'Finish in the top 5 of a battle royale' },
  { id: 'level', key: 'level', n: 30, coins: 55, most: true, text: 'Reach level 30' },
  { id: 'time', key: 'minutes', n: 15, coins: 35, text: 'Spend 15 minutes at sea' },
  { id: 'teams', key: 'teamGold', n: 3000, coins: 45, text: 'Earn 3,000 gold for your team' },
];
export const dayOf = ms => Math.floor(ms / 864e5);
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
  { id: 'first', key: 'sinks', n: 1, coins: 20, name: 'First Blood', text: 'Sink a ship' },
  { id: 'hunter', key: 'sinks', n: 50, coins: 60, name: 'Privateer', text: 'Sink 50 ships' },
  { id: 'terror', key: 'sinks', n: 500, coins: 250, name: 'Terror of the Seas', text: 'Sink 500 ships' },
  { id: 'duel', key: 'people', n: 10, coins: 80, name: 'Duelist', text: 'Sink 10 real captains' },
  { id: 'arm', key: 'arms', n: 1, coins: 30, name: 'Arm Wrestler', text: 'Help cut a kraken arm' },
  { id: 'kraken', key: 'arms', n: 25, coins: 200, name: 'Kraken Slayer', text: 'Cut 25 kraken arms' },
  { id: 'relic', key: 'relics', n: 25, coins: 100, name: 'Relic Runner', text: 'Deliver 25 relics' },
  { id: 'rich', key: 'gold', n: 100000, coins: 150, name: 'Treasure Hold', text: 'Earn 100,000 gold in all' },
  { id: 'top', key: 'tops', n: 1, coins: 100, name: 'Admiral', text: 'Reach level 45' },
  { id: 'win', key: 'wins', n: 1, coins: 100, name: 'Last One Floating', text: 'Win a battle royale' },
  { id: 'wins', key: 'wins', n: 10, coins: 300, name: 'Storm King', text: 'Win 10 battle royales' },
  { id: 'tide', key: 'tides', n: 10, coins: 120, name: 'Tide Turner', text: 'Win 10 tides with your team' },
];
