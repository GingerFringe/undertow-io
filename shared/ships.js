// Every ship. Levels 5, 16, 30 and 60 each open a new choice; "from" says which ships lead to it.
// Damage tuning per ship, set by running thousands of bot fights (tools/balance.js).
const BAL = {
  rammer: 0.88,
  brig: 0.78,
  smuggler: 1.01,
  cutter: 1.07,
  longshot: 0.98,
  firebrand: 0.55,
  commodore: 0.67,
  bombard: 0.88,
  hornet: 0.91,
  gunboat: 0.87,
  galleon: 0.82,
  minelayer: 1.2,
  frigate: 1.24,
  raider: 1.23,
  hunter: 1.14,
  harpooner: 1.02,
  corsair: 1.22,
  sharpshooter: 1.28,
  privateer: 1.56,
  ironclad: 1.53,
  admiral: 0.56,
  ghostcaptain: 0.76,
  manowar: 0.95,
  blunderbuss: 0.77,
  dreadnought: 0.92,
  earthshaker: 0.96,
  tempest: 1.04,
  hellship: 0.98,
  ghost: 1.66,
  predator: 1.37,
  whaler: 1.2,
  leviathan: 0.95,
  thunderer: 1.09,
  minefield: 1.34,
  flagship: 1.39,
  juggernaut: 1.53,
  wasp: 1.26,
  longnine: 1.33,
  widowmaker: 1.76,
  ironturtle: 2.31,
  fortress: 1.88,
  octopus: 1.92,
  sovereign: 1.31,
  hurricane: 1.19,
  ragnarok: 1.29,
  oblivion: 2.13,
  cataclysm: 1.06,
  behemoth: 1.93,
  dragonking: 1.3,
  krakenbane: 1.43,
  phantomfleet: 0.62,
};
const SIZE = [
  { len: 4.6, wid: 2, mass: 1, hp: 170 },
  { len: 7.4, wid: 2.7, mass: 1.7, hp: 235 },
  { len: 9.8, wid: 3.2, mass: 2.4, hp: 305 },
  { len: 12, wid: 3.9, mass: 3.4, hp: 375 },
  { len: 13.4, wid: 4.4, mass: 4.6, hp: 470 },
];
export const SHIPS = {};
// A mount: where it sits, how many guns, seconds between shots, and damage per second for the whole mount.
const gun = (at, n, reload, dps, o = {}) =>
  Object.assign(
    {
      at,
      n,
      reload,
      dmg: (dps * reload) / (o.alt ? 1 : n),
      range: 100,
      spd: 92,
      size: 1,
      spread: 0.045,
      arc: { side: 0.72, bow: 0.34, stern: 0.5, top: Math.PI }[at],
      kind: 'ball',
    },
    o,
  );
const side = (...a) => gun('side', ...a),
  bow = (...a) => gun('bow', ...a),
  stern = (...a) => gun('stern', ...a),
  top = (...a) => gun('top', ...a);
const rapid = { alt: 1, size: 0.55, spread: 0.075, range: 84, spd: 105 };
const fire = { kind: 'fire', alt: 1, range: 40, spd: 62, size: 1.5, spread: 0.13, pierce: 9 };
const mines = (reload, dmg, max) => gun('stern', 1, reload, dmg / reload, { kind: 'mine', max, arc: 0, range: 0 });
const skiffs = (max, reload, dmg) => gun('top', 1, reload, dmg / reload, { kind: 'skiff', max, range: 135 });
function ship(id, name, tier, from, role, guns, tip, o = {}) {
  const z = SIZE[tier],
    k = o.big || 1;
  SHIPS[id] = Object.assign(
    { id, name, tier, from: from ? from.split(' ') : [], role, guns, tip, speed: 28, turn: 1.3, ram: 1, look: {} },
    o,
    {
      hp: Math.round(z.hp * (o.hp || 1)),
      len: z.len * k,
      wid: z.wid * Math.pow(k, 0.8) * (o.beam || 1),
      mass: z.mass * k * k * (o.heavy || 1),
      bal: BAL[id] || 1,
    },
  );
}

ship('rowboat', 'Rowboat', 0, '', 'broad', [side(1, 1.3, 13)], 'One little cannon on each side.', {
  speed: 27,
  turn: 1.6,
});

// Level 5
ship('cutter', 'Cutter', 1, 'rowboat', 'broad', [side(2, 0.32, 20, rapid)], 'Fires fast. Each shot is light.', {
  speed: 29.5,
  turn: 1.55,
  look: { rig: 'gaff', hull: '#8a5630' },
});
ship('brig', 'Brig', 1, 'rowboat', 'broad', [side(3, 1.9, 23)], 'Three cannons a side, all at once.', {
  hp: 1.1,
  speed: 27,
  turn: 1.2,
  look: { rig: 'square', hull: '#7a4527', cabin: 1 },
});
ship(
  'longshot',
  'Longshot',
  1,
  'rowboat',
  'bow',
  [bow(1, 1.7, 22, { range: 165, spd: 150, size: 0.9, spread: 0.01, arc: 0.24 })],
  'One long gun on the bow. Aim with your nose.',
  { hp: 0.85, speed: 29, turn: 1.45, look: { rig: 'lateen', hull: '#3f5560', slim: 1 } },
);
ship('rammer', 'Rammer', 1, 'rowboat', 'ram', [side(1, 1.8, 7)], 'An iron beak. Crates you ram pay half again.', {
  hp: 1.4,
  speed: 30.5,
  turn: 1.4,
  ram: 2.3,
  ability: 'charge',
  cd: 8,
  look: { rig: 'square1', hull: '#5a2f24', beak: 1 },
});
ship(
  'smuggler',
  'Smuggler',
  1,
  'rowboat',
  'mine',
  [side(1, 1.5, 12), mines(2.6, 42, 5)],
  'Leaves floating mines behind it.',
  { speed: 30, turn: 1.5, ability: 'smoke', cd: 14, look: { rig: 'lateen', hull: '#34443f' } },
);

// Level 16
ship(
  'hornet',
  'Hornet',
  2,
  'cutter',
  'turret',
  [top(1, 0.15, 27, rapid)],
  'A spinning deck gun that shoots any way it likes.',
  { hp: 0.95, speed: 30, turn: 1.5, look: { rig: 'gaff', hull: '#a5742a' } },
);
ship(
  'gunboat',
  'Gunboat',
  2,
  'cutter',
  'bow',
  [bow(3, 0.17, 38, { ...rapid, range: 96, arc: 0.36 })],
  'Three bow guns that never stop.',
  { speed: 29, turn: 1.4, look: { rig: 'square1', hull: '#54616a', cabin: 1 } },
);
ship(
  'privateer',
  'Privateer',
  2,
  'cutter brig',
  'broad',
  [side(2, 0.42, 22, rapid), bow(1, 0.42, 9, rapid), stern(1, 0.42, 9, rapid)],
  'Light guns on every side.',
  { speed: 29, turn: 1.4, look: { rig: 'square', hull: '#6d3f2b', cabin: 1 } },
);
ship('galleon', 'Galleon', 2, 'brig', 'broad', [side(5, 2.3, 34)], 'Five cannons a side and a thick hull.', {
  hp: 1.25,
  speed: 25.5,
  turn: 1,
  big: 1.14,
  ability: 'broadside',
  cd: 13,
  look: { rig: 'square', hull: '#96602f', cabin: 2, gallery: 1 },
});
ship(
  'frigate',
  'Frigate',
  2,
  'brig',
  'broad',
  [side(3, 1.8, 26), bow(2, 1.6, 15, { range: 118 })],
  'Broadsides, plus chase guns up front.',
  { speed: 28.5, turn: 1.25, look: { rig: 'square', hull: '#2f4f6b', cabin: 1 } },
);
ship(
  'bombard',
  'Bombard',
  2,
  'brig smuggler',
  'mortar',
  [top(1, 2.9, 23, { kind: 'shell', range: 150, spd: 58, size: 1.9, splash: 15, spread: 0.03 }), side(1, 1.6, 8)],
  'Lobs exploding shells over anything in the way.',
  { speed: 26, turn: 1.15, look: { rig: 'gaff', hull: '#5d5148', cabin: 1 } },
);
ship(
  'sharpshooter',
  'Sharpshooter',
  2,
  'longshot',
  'bow',
  [bow(1, 2.5, 31, { range: 235, spd: 210, size: 1.1, spread: 0.006, arc: 0.18 })],
  'Slow, heavy shots from very far away.',
  { hp: 0.8, speed: 28.5, turn: 1.4, look: { rig: 'lateen', hull: '#2f4149', slim: 1 } },
);
ship(
  'hunter',
  'Hunter',
  2,
  'longshot',
  'bow',
  [bow(2, 1.55, 33, { range: 165, spd: 145, spread: 0.02, arc: 0.26 })],
  'Double shots down the bow.',
  { hp: 0.9, speed: 29.5, turn: 1.45, look: { rig: 'lateen', hull: '#4c4034', slim: 1, cabin: 1 } },
);
ship(
  'corsair',
  'Corsair',
  2,
  'longshot brig',
  'broad',
  [side(2, 2.0, 28, { range: 158, spd: 135, spread: 0.02, arc: 0.55 })],
  'Long guns on the sides. Outrange other broadsides.',
  { hp: 0.95, speed: 29, turn: 1.3, look: { rig: 'lateen', hull: '#6a2c2c', cabin: 1 } },
);
ship('raider', 'Raider', 2, 'rammer', 'ram', [side(1, 1.6, 10)], 'Charges often, and hits like a wall.', {
  hp: 1.35,
  speed: 32,
  turn: 1.4,
  ram: 2.8,
  ability: 'charge',
  cd: 6,
  look: { rig: 'square', hull: '#4d2320', beak: 1.2 },
});
ship('ironclad', 'Ironclad', 2, 'rammer', 'ram', [], 'No guns. Spikes all over and enormous health.', {
  hp: 1.85,
  speed: 30.5,
  turn: 1.3,
  ram: 2.9,
  heavy: 1.8,
  beam: 1.1,
  look: { rig: 'square1', hull: '#474d55', iron: 1, spikes: 1, beak: 0.9 },
});
ship(
  'firebrand',
  'Firebrand',
  2,
  'rammer cutter',
  'flame',
  [bow(1, 0.09, 52, { ...fire, arc: 0.4 })],
  'Breathes fire at close range.',
  { hp: 1.3, speed: 31, turn: 1.45, ram: 1.4, look: { rig: 'square1', hull: '#702b1d', dragon: 1 } },
);
ship(
  'minelayer',
  'Minelayer',
  2,
  'smuggler',
  'mine',
  [side(1, 1.5, 13), mines(1.6, 52, 10)],
  'Fills the sea with mines.',
  { speed: 30.5, turn: 1.5, ability: 'smoke', cd: 12, look: { rig: 'lateen', hull: '#2c3a36', cabin: 1 } },
);
ship(
  'harpooner',
  'Harpooner',
  2,
  'smuggler rammer',
  'broad',
  [side(2, 1.7, 26)],
  'Hooks a ship and drags it, to you or to the whirlpool.',
  { hp: 1.1, speed: 29.5, turn: 1.4, ability: 'harpoon', cd: 7, look: { rig: 'gaff', hull: '#3b5a5c', cabin: 1 } },
);
ship(
  'commodore',
  'Commodore',
  2,
  'smuggler longshot',
  'skiff',
  [skiffs(4, 2.2, 24)],
  'Commands four small boats that attack for it.',
  { speed: 27.5, turn: 1.25, look: { rig: 'square', hull: '#2f5d4d', cabin: 1 } },
);

// Level 30
ship(
  'tempest',
  'Tempest',
  3,
  'hornet',
  'turret',
  [top(2, 0.1, 42, { ...rapid, spread: 0.12 })],
  'A storm of small shot in every direction.',
  { hp: 0.95, speed: 29.5, turn: 1.4, look: { rig: 'gaff', hull: '#8f5f1e', cabin: 1 } },
);
ship(
  'wasp',
  'Wasp',
  3,
  'hornet harpooner',
  'turret',
  [top(1, 0.14, 33, { ...rapid, range: 92 })],
  'The fastest ship on the water, with a deck gun.',
  { hp: 0.8, speed: 35, turn: 1.75, big: 0.85, look: { rig: 'lateen', hull: '#c08a1e', slim: 1 } },
);
ship(
  'thunderer',
  'Thunderer',
  3,
  'gunboat',
  'bow',
  [bow(5, 0.09, 58, { ...rapid, range: 100, arc: 0.38, spread: 0.1 })],
  'Five spinning bow guns. A wall of lead.',
  { speed: 28, turn: 1.3, look: { rig: 'square1', hull: '#3f4a54', cabin: 1, iron: 1 } },
);
ship(
  'blunderbuss',
  'Blunderbuss',
  3,
  'gunboat firebrand',
  'bow',
  [bow(9, 2.0, 66, { range: 66, spd: 100, size: 0.7, spread: 0.2, arc: 0.4, burst: 1 })],
  'One huge close-range blast.',
  { hp: 1.15, speed: 30, turn: 1.4, look: { rig: 'square1', hull: '#59402c', cabin: 1 } },
);
ship(
  'octopus',
  'Octopus',
  3,
  'privateer',
  'broad',
  [side(3, 0.4, 28, rapid), bow(2, 0.4, 16, rapid), stern(2, 0.4, 16, rapid)],
  'Ten light guns. No blind spots.',
  { speed: 28.5, turn: 1.35, look: { rig: 'square', hull: '#5b3566', cabin: 1 } },
);
ship(
  'flagship',
  'Flagship',
  3,
  'privateer frigate',
  'broad',
  [side(4, 1.9, 34), bow(2, 1.7, 18, { range: 118 }), stern(2, 1.7, 18, { range: 118 })],
  'Heavy cannons on every side.',
  { hp: 1.1, speed: 27.5, turn: 1.15, look: { rig: 'square', hull: '#24466b', cabin: 2, gallery: 1 } },
);
ship(
  'manowar',
  "Man o' War",
  3,
  'galleon frigate',
  'broad',
  [side(8, 2.5, 50)],
  'Eight cannons a side. Do not sit next to it.',
  {
    hp: 1.3,
    speed: 25,
    turn: 0.95,
    big: 1.16,
    ability: 'broadside',
    cd: 13,
    look: { rig: 'square', hull: '#7d4a24', cabin: 3, gallery: 2 },
  },
);
ship(
  'dreadnought',
  'Dreadnought',
  3,
  'galleon bombard',
  'broad',
  [side(1, 3.0, 44, { size: 2.7, spd: 74, range: 112, spread: 0.02, pierce: 2 })],
  'One cannon a side, and it is gigantic.',
  { hp: 1.2, speed: 26, turn: 1.1, big: 1.06, look: { rig: 'square', hull: '#2d2f36', cabin: 2, iron: 1 } },
);
ship(
  'earthshaker',
  'Earthshaker',
  3,
  'bombard',
  'mortar',
  [top(3, 3.1, 40, { kind: 'shell', range: 165, spd: 60, size: 1.8, splash: 16, spread: 0.09, burst: 1 })],
  'Three shells at a time. Stand far back.',
  { speed: 25.5, turn: 1.1, look: { rig: 'gaff', hull: '#4c443f', cabin: 1, iron: 1 } },
);
ship(
  'widowmaker',
  'Widowmaker',
  3,
  'sharpshooter',
  'bow',
  [bow(1, 3.0, 40, { range: 290, spd: 250, size: 1.35, spread: 0.004, arc: 0.16, pierce: 2 })],
  'The longest shot in the sea. It goes straight through.',
  { hp: 0.75, speed: 28, turn: 1.35, look: { rig: 'lateen', hull: '#1f2b33', slim: 1, cabin: 1 } },
);
ship(
  'ghost',
  'Ghost',
  3,
  'sharpshooter hunter',
  'bow',
  [bow(1, 2.3, 36, { range: 200, spd: 185, size: 1.1, spread: 0.008, arc: 0.2 })],
  'Fades from sight when it holds its fire.',
  { hp: 0.8, speed: 30, turn: 1.45, cloak: 1, look: { rig: 'lateen', hull: '#7f98a0', slim: 1, ghost: 1 } },
);
ship(
  'predator',
  'Predator',
  3,
  'hunter corsair',
  'bow',
  [bow(3, 1.7, 47, { range: 172, spd: 150, spread: 0.03, arc: 0.28 })],
  'Triple shots down the bow.',
  { hp: 0.95, speed: 29.5, turn: 1.4, look: { rig: 'lateen', hull: '#3a2a23', cabin: 1 } },
);
ship(
  'longnine',
  'Long Nine',
  3,
  'corsair',
  'broad',
  [side(4, 2.3, 42, { range: 185, spd: 155, spread: 0.02, arc: 0.5 })],
  'A whole broadside of long-range guns.',
  { hp: 0.95, speed: 28, turn: 1.2, look: { rig: 'square', hull: '#5c2323', cabin: 1 } },
);
ship(
  'juggernaut',
  'Juggernaut',
  3,
  'raider ironclad',
  'ram',
  [side(1, 1.5, 12)],
  'Charges every few seconds and barely slows down.',
  {
    hp: 1.5,
    speed: 32.5,
    turn: 1.35,
    ram: 3.4,
    heavy: 1.5,
    ability: 'charge',
    cd: 4.5,
    look: { rig: 'square', hull: '#3a1a1a', beak: 1.5, iron: 1 },
  },
);
ship(
  'leviathan',
  'Leviathan',
  3,
  'raider firebrand',
  'flame',
  [bow(1, 0.09, 56, { ...fire, arc: 0.4, range: 44 })],
  'Rams with fire pouring from its jaws.',
  {
    hp: 1.3,
    speed: 32,
    turn: 1.4,
    ram: 2.4,
    ability: 'charge',
    cd: 8,
    look: { rig: 'square', hull: '#254a35', dragon: 1.3 },
  },
);
ship(
  'ironturtle',
  'Iron Turtle',
  3,
  'ironclad',
  'ram',
  [],
  'A floating fist. The hardest ship to sink, and awful to bump into.',
  {
    hp: 2.1,
    speed: 30.5,
    turn: 1.25,
    ram: 3.4,
    heavy: 2.4,
    beam: 1.18,
    look: { rig: 'square1', hull: '#3c4a3f', iron: 1, spikes: 1.4 },
  },
);
ship(
  'fortress',
  'Fortress',
  3,
  'ironclad hornet',
  'turret',
  [top(1, 0.3, 24, { range: 96, size: 0.8, spread: 0.05 })],
  'Spikes, iron plates and a deck gun.',
  {
    hp: 1.75,
    speed: 28,
    turn: 1.2,
    ram: 2.4,
    heavy: 1.8,
    beam: 1.1,
    look: { rig: 'square1', hull: '#50565e', iron: 1, spikes: 1, cabin: 1 },
  },
);
ship(
  'hellship',
  'Hellship',
  3,
  'firebrand',
  'flame',
  [side(2, 0.09, 40, { ...fire, arc: 0.6 }), bow(1, 0.09, 44, { ...fire, arc: 0.4 })],
  'Fire from the front and both sides.',
  { hp: 1.3, speed: 31, turn: 1.4, ram: 1.4, look: { rig: 'square', hull: '#3f1712', dragon: 1 } },
);
ship(
  'minefield',
  'Minefield',
  3,
  'minelayer',
  'mine',
  [side(2, 1.6, 20), mines(1.0, 62, 18)],
  'Up to eighteen mines at once.',
  { speed: 30.5, turn: 1.45, ability: 'smoke', cd: 10, look: { rig: 'lateen', hull: '#1f2b29', cabin: 1 } },
);
ship(
  'whaler',
  'Whaler',
  3,
  'harpooner',
  'broad',
  [side(3, 1.7, 36)],
  'A stronger harpoon that is ready again in seconds.',
  {
    hp: 1.15,
    speed: 29.5,
    turn: 1.35,
    ability: 'harpoon',
    cd: 4.5,
    look: { rig: 'gaff', hull: '#2c4a50', cabin: 1 },
  },
);
ship(
  'admiral',
  'Admiral',
  3,
  'commodore',
  'skiff',
  [skiffs(8, 1.25, 26)],
  'Eight attack boats. Let them do the work.',
  { speed: 27.5, turn: 1.2, look: { rig: 'square', hull: '#1f4a3c', cabin: 2, gallery: 1 } },
);
ship(
  'ghostcaptain',
  'Ghost Captain',
  3,
  'commodore minelayer',
  'skiff',
  [skiffs(14, 6, 26), side(1, 1.4, 14)],
  'Everything it breaks rises again as a ghost boat.',
  { hp: 0.95, speed: 28.5, turn: 1.3, raise: 1, look: { rig: 'square', hull: '#5f7f7a', cabin: 1, ghost: 1 } },
);

// Level 60: one legend for every way to fight
ship(
  'sovereign',
  'Royal Sovereign',
  4,
  'manowar flagship dreadnought longnine octopus',
  'broad',
  [side(10, 2.4, 66), bow(2, 1.7, 14, { range: 118 }), stern(2, 1.7, 14, { range: 118 })],
  'Ten cannons a side. Whole fleets turn around when they see it.',
  {
    hp: 1.25,
    speed: 26,
    turn: 0.95,
    big: 1.12,
    ability: 'broadside',
    cd: 11,
    look: { rig: 'square', hull: '#8b1f2b', cabin: 3, gallery: 2 },
  },
);
ship(
  'hurricane',
  'Hurricane',
  4,
  'tempest wasp fortress',
  'turret',
  [top(3, 0.075, 58, { ...rapid, spread: 0.11, range: 92 })],
  'A deck gun that fires faster than you can count.',
  { hp: 1.05, speed: 31, turn: 1.45, look: { rig: 'gaff', hull: '#c2791a', cabin: 1, iron: 1 } },
);
ship(
  'ragnarok',
  'Ragnarok',
  4,
  'thunderer blunderbuss tempest predator',
  'bow',
  [
    bow(6, 0.075, 60, { ...rapid, range: 104, arc: 0.4, spread: 0.09 }),
    bow(7, 2.4, 26, { range: 74, spd: 100, size: 0.75, spread: 0.2, arc: 0.4, burst: 1 }),
  ],
  'Spinning guns, and a blast for whoever gets past them.',
  { hp: 1.1, speed: 29, turn: 1.35, look: { rig: 'square1', hull: '#343b47', cabin: 2, iron: 1 } },
);
ship(
  'oblivion',
  'Oblivion',
  4,
  'widowmaker ghost predator longnine',
  'bow',
  [bow(2, 2.9, 56, { range: 315, spd: 265, size: 1.45, spread: 0.005, arc: 0.17, pierce: 3 })],
  'Two giant guns. You sink them before they know your name.',
  { hp: 0.8, speed: 29, turn: 1.4, look: { rig: 'lateen', hull: '#141c26', slim: 1, cabin: 1 } },
);
ship(
  'cataclysm',
  'Cataclysm',
  4,
  'earthshaker dreadnought minefield',
  'mortar',
  [
    top(5, 3.2, 58, { kind: 'shell', range: 180, spd: 62, size: 1.8, splash: 17, spread: 0.13, burst: 1 }),
    side(2, 1.7, 12),
  ],
  'Five shells at a time. Nothing is left where they land.',
  { hp: 1.05, speed: 27, turn: 1.15, look: { rig: 'gaff', hull: '#5a3b2c', cabin: 2, iron: 1 } },
);
ship(
  'behemoth',
  'Behemoth',
  4,
  'juggernaut ironturtle leviathan fortress',
  'ram',
  [side(2, 1.5, 18)],
  'A mountain with a beak. Get out of its way.',
  {
    hp: 1.75,
    speed: 33,
    turn: 1.3,
    ram: 4,
    heavy: 2,
    beam: 1.1,
    ability: 'charge',
    cd: 4,
    look: { rig: 'square', hull: '#2a2e35', beak: 1.8, iron: 1, spikes: 1 },
  },
);
ship(
  'dragonking',
  'Dragon King',
  4,
  'leviathan hellship blunderbuss',
  'flame',
  [bow(1, 0.09, 62, { ...fire, arc: 0.45, range: 48 }), side(2, 0.09, 34, { ...fire, arc: 0.6 })],
  'Fire from the jaws and from both sides, and it charges too.',
  {
    hp: 1.3,
    speed: 32.5,
    turn: 1.4,
    ram: 2.4,
    ability: 'charge',
    cd: 7,
    look: { rig: 'square', hull: '#6b1410', dragon: 1.45, cabin: 1 },
  },
);
ship(
  'krakenbane',
  'Krakenbane',
  4,
  'whaler octopus',
  'broad',
  [side(5, 1.7, 48), bow(2, 1.6, 16, { range: 118 })],
  'Hooks anything that swims and does not let go.',
  {
    hp: 1.2,
    speed: 30.5,
    turn: 1.35,
    ability: 'harpoon',
    cd: 3.5,
    look: { rig: 'gaff', hull: '#1f5a63', cabin: 2 },
  },
);
ship(
  'phantomfleet',
  'Phantom Fleet',
  4,
  'admiral ghostcaptain minefield ghost',
  'skiff',
  [skiffs(12, 1.3, 28), side(2, 1.5, 16)],
  'Twelve boats, and whatever it breaks joins them.',
  { hp: 1.05, speed: 28.5, turn: 1.25, raise: 1, look: { rig: 'square', hull: '#486f6f', cabin: 2, ghost: 1 } },
);

ship('trader', 'Trader', 1, '', 'trader', [], 'An unarmed merchant. Easy gold.', {
  hp: 0.6,
  speed: 17,
  turn: 0.8,
  ram: 0.5,
  look: { rig: 'square1', hull: '#a87a48', cabin: 1, crates: 1 },
});

export const TIERS = [1, 5, 16, 30, 60]; // the level that opens each tier
export const KINDS = Object.keys(SHIPS);
/** The ships a captain can choose from next. */
const NEXT = Object.fromEntries(KINDS.map(id => [id, KINDS.filter(k => SHIPS[k].from.includes(id))]));
export const next = id => NEXT[id];
