// Tips for new captains: one at a time, seven seconds each, never shown twice.
import { STATS } from '../../shared/rules.js';
import { load, save } from '../store.js';
import { $, show, text } from './dom.js';

const spent = p => STATS.reduce((n, s) => n + p.stats[s.id], 0);
// when: it helps now. known: the captain clearly knows it already. say: the words, different for thumbs.
const TIPS = [
  {
    id: 'steer',
    say: t => `${t ? 'Drag your thumb' : 'Move the mouse left or right'} to steer. Sail over barrels to grab them.`,
    known: p => p.log.gold > 40,
  },
  {
    id: 'fire',
    say: t =>
      t
        ? 'Your cannons fire by themselves. Pull up beside a crate raft.'
        : 'Hold click beside a crate raft. The arc turns red when you can hit something.',
    known: p => p.log.gold > 200,
  },
  {
    id: 'spend',
    when: p => p.points > 0,
    say: t =>
      t ? 'Tap Upgrade at the top to make your ship stronger.' : 'Spend your points on the left, or press 1 to 8.',
    known: p => spent(p) > 0,
  },
  {
    id: 'storm',
    when: (p, sim) => sim.storm?.state === 'fight',
    say: () => 'Stay inside the storm ring. The dashed circle on the map shows where it stops next.',
  },
  {
    id: 'tide',
    when: (p, sim) => !!sim.team,
    say: () => 'All gold you earn counts for your team. When the timer ends, the richer team wins coins.',
  },
  {
    id: 'ring',
    when: p => Math.hypot(p.x, p.z) < 260,
    say: () => 'Never cross the white ring in the middle. The pull there is stronger than any ship.',
  },
  {
    id: 'pearl',
    when: (p, sim) => sim.pearl.state !== 'none' && p.level > 7,
    say: () => "The Kraken's Pearl is worth three relics, but everyone can see who carries it.",
  },
  {
    id: 'giant',
    when: p => p.level > 9,
    say: () => 'Small ships hit giants harder: up to half as much damage again. Gang up on the leader.',
  },
  {
    id: 'bolt',
    when: (p, sim) => sim.sky.kind === 'thunder',
    say: () => 'Lightning strikes where the water glows. Steer off the ring in time.',
  },
  {
    id: 'eddy',
    when: (p, sim) => sim.sky.kind === 'rough',
    say: () => 'Small whirlpools have opened. There is good loot around them, but the middle breaks ships.',
  },
  {
    id: 'kraken',
    when: (p, sim) => sim.kraken.state === 'awake' && Math.hypot(p.x, p.z) < 380,
    say: () => 'Get off the red water before an arm comes down. Shoot the arms: cut all five and it drops its hoard.',
  },
  {
    id: 'relic',
    when: (p, sim) => p.level > 9 && !sim.storm,
    say: () => 'Glowing relics float near the ring. Carry one to an island for a big reward.',
    known: p => p.log.relics > 0,
  },
];

export class Tips {
  constructor(app) {
    this.app = app;
    this.seen = new Set(load('seen', []));
    this.tip = null;
    this.left = 0;
    this.gap = 2;
    $('tipX').onclick = () => this.end();
  }

  /** No need to say it any more. */
  learned(id) {
    this.seen.add(id);
    save('seen', [...this.seen]);
  }

  end() {
    if (!this.tip) return;
    this.learned(this.tip.id);
    this.tip = null;
    this.gap = 9;
    show('tip', false);
  }

  /** Forget what was shown, when someone turns tips back on. */
  again() {
    this.seen.clear();
    save('seen', []);
  }

  /** sec is real time, so a slow computer does not keep a tip up longer. busy: something else is talking. */
  frame(p, sec, busy) {
    const { sim, options, input } = this.app;
    if (this.tip) {
      if ((this.left -= sec) <= 0 || this.tip.known?.(p) || !p.alive || !options.tips) this.end();
      else show('tip', !busy);
      return;
    }
    if ((this.gap -= sec) > 0 || busy || !options.tips || !p.alive) return;
    this.tip = TIPS.find(t => !this.seen.has(t.id) && !t.known?.(p) && (!t.when || t.when(p, sim))) || null;
    if (!this.tip) return;
    this.left = 7;
    text($('tipText'), this.tip.say(input.touch));
    show('tip', true);
  }
}
