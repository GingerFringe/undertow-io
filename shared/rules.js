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
export const STAT_MAX = 7;
export const MAX_LEVEL = 45;
export const RELICS = 3; // the most one ship can carry

/** Gold needed to reach a level. */
export const need = level => Math.round(8 * Math.pow(level - 1, 2.1));
/** Upgrade points a level gives: 33 in all. */
export const gives = level => (level > 1 && (level <= 28 || level % 3 === 0) ? 1 : 0);
export const relicGold = level => 140 + 24 * level;
/** After sinking you start again at half your level, at most 22. */
export const headStart = level => {
  const l = Math.min(22, level >> 1);
  return l > 1 ? need(l) : 0;
};

// hp 0 means you just sail over it. Anything else has to be broken by shot, ram or boat.
export const BARREL = 0,
  CRATES = 1,
  WRECK = 2,
  HULK = 3,
  RELIC = 4;
export const LOOT = [
  { name: 'barrel', gold: 9, hp: 0, r: 1.2 },
  { name: 'crates', gold: 26, hp: 26, r: 2.4 },
  { name: 'wreck', gold: 130, hp: 125, r: 4.4 },
  { name: 'hulk', gold: 560, hp: 480, r: 7.5 },
  { name: 'relic', gold: 0, hp: 0, r: 1.6 },
];

export const COLORS = ['#e8452f', '#f2a71b', '#2f7de1', '#8a4bd6', '#1fa67a', '#e0568f', '#e9e2d0', '#2b2f3a'];
export const COLOR_NAMES = ['Red', 'Gold', 'Blue', 'Purple', 'Green', 'Pink', 'Sand', 'Black'];
export const TEAMS = [null, { name: 'Red', color: '#ff4a36' }, { name: 'Blue', color: '#3b8cff' }];

export const PORTS = ['Port Mercy', 'Gullhaven', 'Saltmarket', 'Lantern Cove', 'Brigg End', 'Tern Quay'];
export const BOT_NAMES = (
  'Saltbeard,Mo,Barnacle Bea,kelpking,Rusty,Captain Oops,Nix,tidepool,Old Finn,Squid Ho,Juno,Plank Sinatra,brinebaby,' +
  'Hook,Lady Gale,soggy,Marlow,Zee,Gull,Driftwood,Inky,Bosun Bob,Pearl,no anchor,Shanty,Reef,Cutlass Kate,Moby Nick,' +
  'wavey,Tar,Coral,Fathom,Keelhaul,Bilge Rat,Echo,Sir Sinks,Marooned,ahoy,Low Tide,Biscuit'
).split(',');
