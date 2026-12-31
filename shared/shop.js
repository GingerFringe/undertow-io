// What real money buys: rubies, and what rubies buy. Only looks and quiet, never anything that helps to win.
// The shop stays closed, and invisible to everyone but the owner, until the server has its payment keys (server/till.js).
export const PACKS = [
  { id: 'handful', name: 'A handful', credits: 200, cents: 199 },
  { id: 'pouch', name: 'A pouch', credits: 550, cents: 499, extra: '10% extra' },
  { id: 'chest', name: 'A chest', credits: 1200, cents: 999, extra: '20% extra' },
];
export const PACK = Object.fromEntries(PACKS.map(p => [p.id, p]));

/** Switches off every ad that starts by itself, for good. For sale once the website has ads: nobody should pay for nothing. */
export const NO_ADS = { cost: 500, ready: false };

export const dollars = cents => `$${(cents / 100).toFixed(2)}`;
/** What something for rubies comes to in money, at the price of the smallest pack. */
export const inDollars = credits => dollars(Math.round((credits * PACKS[0].cents) / PACKS[0].credits));
