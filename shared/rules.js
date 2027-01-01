// Numbers that decide how the game feels. Ship stats live in ships.js.
export const WORLD = {
  R: 715, // the sea ends here
  bowl: 590, // edge of the whirlpool; harbors sit just outside it
  core: 32, // the hole in the middle: nothing comes back
  port: 650, // how far out the harbors are
  harbor: 46, // size of a harbor ring
  harborGrace: 15, // seconds a harbor protects you
  surgeEvery: 150,
  surgeWarn: 12,
  surgeLen: 26,
};

export const STATS = [
  { id: 'hull', name: 'Hull', tip: 'More health' },
  { id: 'repair', name: 'Repair', tip: 'Heals faster at sea' },
  { id: 'ram', name: 'Ram', tip: 'Hits harder and hurts less when you collide' },
  { id: 'range', name: 'Range', tip: 'Shots fly farther and faster' },
  { id: 'power', name: 'Power', tip: 'Cannons, mines and boats do more damage' },
  { id: 'reload', name: 'Reload', tip: 'Fire more often' },
  { id: 'sails', name: 'Sails', tip: 'Sail faster' },
  { id: 'rudder', name: 'Rudder', tip: 'Turn sharper and resist the pull' },
];
const VETERAN = 45; // from here on upgrade points come slowly
export const RELICS = 3; // the most one ship can carry
export const PEARL_WORTH = 3; // the Kraken's Pearl pays this many relics

const STEEP = 28; // up to here every level gives a point; after it levels cost more and more
/** Gold needed to reach a level. There is no last level, but nobody gets far past 100 quickly. */
export const need = level => {
  const easy = 30 * Math.pow(level - 1, 1.72) + 25 * Math.min(4, level - 1); // the first ship has to be earned
  return Math.round(easy * (1 + Math.pow(Math.max(0, level - STEEP) / 30, 1.6)));
};
/** Upgrade points a level gives: one each at first, then one every 2, 3 and at last 5 levels. */
export const gives = level => {
  if (level <= STEEP) return level > 1 ? 1 : 0;
  const every = level <= VETERAN ? 2 : level <= 70 ? 3 : 5;
  return level % every === 0 ? 1 : 0;
};
/** Health and pay level off after that: no level is worth more than 20 above a veteran's. */
export const grown = level => {
  const more = Math.max(0, level - VETERAN);
  return Math.min(level, VETERAN) + (20 * more) / (more + 60);
};
/** How far one upgrade can go. */
export const statCap = level => (level > VETERAN ? 10 : 7);
export const relicGold = level => Math.round(140 + 24 * grown(level));
/** After sinking you start again at half your level, at most 22. */
export const headStart = level => {
  const l = Math.min(22, level >> 1);
  return l > 1 ? need(l) : 0;
};

const RANSOM = [0.7, 0.85, 0.95]; // share of your gold the sea wants, the first, second and third time
/** Gold it costs to raise a sunk ship. 0: the sea will not make a deal. */
export const ransom = (gold, times) => (gold >= 500 && times < RANSOM.length ? Math.round(gold * RANSOM[times]) : 0);

// hp 0 means you just sail over it. Anything else has to be broken by shot, ram or boat.
export const BARREL = 0,
  CRATES = 1,
  WRECK = 2,
  HULK = 3,
  RELIC = 4,
  PEARL = 5,
  DUCK = 6;
// wait: how much longer than usual it takes to come back.
export const LOOT = [
  { name: 'barrel', gold: 9, hp: 0, r: 1.2 },
  { name: 'crates', gold: 26, hp: 26, r: 2.4 },
  { name: 'wreck', gold: 130, hp: 125, r: 4.4 },
  { name: 'hulk', gold: 560, hp: 480, r: 7.5, wait: 2.5 },
  { name: 'relic', gold: 0, hp: 0, r: 1.6, wait: 2 },
  { name: 'pearl', gold: 0, hp: 0, r: 2.4 },
  { name: 'duck', gold: 777, hp: 80, r: 6.4, wait: 15 }, // five shots from a rowboat, so it is gone for a while
];

export const COLORS = ['#e8452f', '#f2a71b', '#2f7de1', '#8a4bd6', '#1fa67a', '#e0568f', '#e9e2d0', '#2b2f3a'];
export const COLOR_NAMES = ['Red', 'Gold', 'Blue', 'Purple', 'Green', 'Pink', 'Sand', 'Black'];
export const TEAMS = [null, { name: 'Red', color: '#ff4a36' }, { name: 'Blue', color: '#3b8cff' }];

export const PORTS = ['Port Mercy', 'Gullhaven', 'Saltmarket', 'Lantern Cove', 'Brigg End', 'Tern Quay'];
export const BOT_NAMES = (
  'Saltbeard,Mo,Barnacle Bea,kelpking,Rusty,Captain Oops,Nix,tidepool,Old Finn,Squid Kid,Juno,Plank Sinatra,brinebaby,' +
  'Hook,Lady Gale,soggy,Marlow,Zee,Gull,Driftwood,Inky,Bosun Bob,Pearl,no anchor,Shanty,Reef,Cutlass Kate,Moby Nick,' +
  'wavey,Tar,Coral,Fathom,Keelhaul,Bilge Rat,Echo,Sir Sinks,Marooned,ahoy,Low Tide,Biscuit'
).split(',');
