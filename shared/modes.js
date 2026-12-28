// The three ways to play. "ships" is how many are on the sea; bots fill whatever people do not.
export const MODES = {
  ffa: {
    id: 'ffa',
    name: 'Free for all',
    tip: 'Every captain for themselves, with no end.',
    ships: 22,
    people: 20,
    minBots: 4,
    traders: 5,
    goldRate: 1.4,
  },
  teams: {
    id: 'teams',
    name: 'Teams',
    tip: 'Red against Blue, no end. The richest team wins each tide.',
    ships: 24,
    people: 20,
    minBots: 4,
    traders: 4,
    goldRate: 1.15, // team mates share gold as well
    teams: true,
  },
  royale: {
    id: 'royale',
    name: 'Battle royale',
    tip: 'One life. A storm closes in. Last ship floating wins.',
    ships: 20,
    people: 20,
    minBots: 0,
    traders: 0,
    oneLife: true,
    startLevel: 8,
    goldRate: 2.8, // ships grow faster, because a match is short
  },
};
export const TIDE = 300; // seconds between team wins

// Battle royale storm: wait, then close to a smaller ring. Hurt is the share of health lost each second outside it.
export const STORM = [
  { wait: 55, close: 40, r: 500, hurt: 0.03 },
  { wait: 32, close: 35, r: 385, hurt: 0.04 },
  { wait: 28, close: 30, r: 290, hurt: 0.06 },
  { wait: 24, close: 28, r: 220, hurt: 0.09 },
  { wait: 18, close: 25, r: 170, hurt: 0.13 },
  { wait: 12, close: 35, r: 50, hurt: 0.2 },
];
