// Things to buy besides skins: what a ship leaves behind, and what happens when you sink someone. Only looks, like the
// skins, and with the same prices: "price" in coins, "cost" in rubies. slot: where a captain wears it, as in the profile.
// How they look is in client/view/flourish.js.
export const EXTRAS = [
  { id: 'foam', slot: 'trail', name: 'Plain Wake', price: 0, tip: 'Salt water, free of charge.' },
  { id: 'bubbles', slot: 'trail', name: 'Bubble Bath', price: 250, tip: 'The cleanest pirate on the sea.' },
  { id: 'blossom', slot: 'trail', name: 'Blossom Drift', price: 500, tip: 'Petals all the way home.' },
  { id: 'fire', slot: 'trail', name: 'Fire Wake', price: 900, tip: 'The water burns where you have been.' },
  { id: 'dust', slot: 'trail', name: 'Gold Dust', price: 1600, tip: 'So rich that it falls off.' },
  {
    id: 'lanterns',
    slot: 'trail',
    name: 'Lantern Trail',
    earn: 'cards',
    need: 1,
    tip: 'Fill a seven-day card to earn it. Days off do not matter.',
  },
  {
    id: 'rainbow',
    slot: 'trail',
    name: 'Rainbow Road',
    cost: 300,
    tip: 'Follow it to find the treasure. That is you.',
  },
  { id: 'stars', slot: 'trail', name: 'Stardust', cost: 400, tip: 'Somebody is making a wish on you.' },

  { id: 'planks', slot: 'boom', name: 'Plain Wreck', price: 0, tip: 'A bang, some planks, and that is that.' },
  { id: 'confetti', slot: 'boom', name: 'Confetti', price: 300, tip: 'Sink them like it is their birthday.' },
  { id: 'jolly', slot: 'boom', name: 'Jolly Roger', price: 800, tip: 'The last thing they see is a smile.' },
  { id: 'rockets', slot: 'boom', name: 'Fireworks', price: 1200, tip: 'Everyone for miles should know.' },
  {
    id: 'treasure',
    slot: 'boom',
    name: 'Treasure Burst',
    price: 1800,
    tip: 'It rains gold. You still get only your share.',
  },
  { id: 'bolt', slot: 'boom', name: 'Thunderbolt', cost: 300, tip: 'The sky finishes what you started.' },
  { id: 'vortex', slot: 'boom', name: 'Undertow', cost: 450, tip: 'The sea opens, and takes them down.' },
];
export const EXTRA = Object.fromEntries(EXTRAS.map(x => [x.id, x]));
