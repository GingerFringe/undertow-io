// The rules of the game, played by bots.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLORS, need } from '../shared/rules.js';
import { SHIPS, next } from '../shared/ships.js';
import { KRAKEN } from '../shared/sim/kraken.js';
import { Sim } from '../shared/sim/index.js';

const STEP = 0.05;
const look = { color: COLORS[0], skin: '' };
/** Run for some seconds and return everything that happened. */
function run(sim, seconds, until = () => false) {
  const seen = [];
  for (let t = 0; t < seconds; t += STEP) {
    sim.step(STEP);
    seen.push(...sim.events.splice(0));
    if (until()) break;
  }
  return seen;
}
const sane = sim => sim.ships.every(s => [s.x, s.z, s.h, s.hp, s.xp, s.wind].every(Number.isFinite));

for (const mode of ['ffa', 'teams', 'royale'])
  test(`${mode}: four minutes of bots leave no broken numbers`, () => {
    const sim = new Sim({ mode });
    if (mode === 'royale') sim.startRoyale();
    const seen = run(sim, 240);
    assert.ok(sane(sim));
    assert.ok(
      seen.some(e => e.t === 'sink'),
      'somebody sinks',
    );
    assert.ok(sim.balls.length < 600 && sim.loot.length < 600);
  });

test('a battle royale always ends with one winner', () => {
  for (let i = 0; i < 3; i++) {
    const sim = new Sim({ mode: 'royale' });
    sim.startRoyale();
    const seen = run(sim, 600, () => sim.storm.state === 'over'),
      win = seen.find(e => e.t === 'win');
    assert.ok(win, 'there is an end');
    assert.equal(sim.afloat(), win.s ? 1 : 0);
    const places = seen.filter(e => e.t === 'sink').map(e => e.s.place);
    assert.deepEqual(
      places,
      places.toSorted((a, b) => b - a),
      'places count down',
    );
  }
});

test('nobody gets hurt in the warm up', () => {
  const sim = new Sim({ mode: 'royale' });
  const [a, b] = sim.ships;
  sim.hurt(a, 9999, b);
  run(sim, 5);
  assert.ok(sim.ships.every(s => s.alive));
});

test('a new captain who does nothing is not swallowed at once', () => {
  for (let i = 0; i < 12; i++) {
    const sim = new Sim({ mode: 'ffa' }),
      me = sim.addCaptain('New', look);
    run(sim, 45);
    assert.ok(me.how !== 'kraken');
  }
});

test('team mates cannot hurt each other, and both teams stay even', () => {
  const sim = new Sim({ mode: 'teams' });
  const [a, b] = sim.ships.filter(s => s.team === 1 && !s.npc);
  a.shield = b.shield = 0;
  const hp = b.hp;
  sim.hurt(b, 50, a);
  assert.equal(b.hp, hp);
  const [, red, blue] = sim.teamSizes();
  assert.ok(Math.abs(red - blue) <= 1);
});

test('a tide goes to the team with more gold and starts over', () => {
  const sim = new Sim({ mode: 'teams' });
  sim.team.score = [0, 500, 90];
  sim.team.t = 0.01;
  sim.events.length = 0;
  sim.step(STEP);
  assert.equal(sim.events.find(e => e.t === 'tide').win, 1);
  assert.ok(sim.team.score[1] < 200);
});

test('the kraken wakes, can be beaten, and leaves relics', () => {
  const sim = new Sim({ mode: 'ffa' }),
    me = sim.addCaptain('Hero', look);
  sim.wakeKraken();
  run(sim, KRAKEN.stir + 1);
  assert.equal(sim.kraken.state, 'awake');
  const seen = [];
  for (let i = 0; i < 60 && sim.kraken.state === 'awake'; i++) {
    seen.push(...run(sim, 0.5));
    for (const a of sim.kraken.arms) if (sim.canHitArm(a)) sim.hurtArm(a, 1e5, me);
  }
  seen.push(...sim.events);
  assert.ok(seen.some(e => e.t === 'beaten'));
  assert.ok(me.log.arms >= KRAKEN.arms - 1);
});

test('the hole in the middle takes any ship', () => {
  const sim = new Sim({ mode: 'ffa' }),
    me = sim.addCaptain('Brave', look);
  Object.assign(me, { x: 20, z: 5, shield: 0 });
  run(sim, 8, () => !me.alive);
  assert.equal(me.how, 'kraken');
});

test('levels, ship choices and upgrades', () => {
  const sim = new Sim({ mode: 'ffa' }),
    me = sim.addCaptain('Climber', look);
  for (const level of [8, 18, 30]) {
    sim.gain(me, need(level) - me.xp + 1);
    assert.ok(sim.canChoose(me), `a choice at level ${level}`);
    sim.become(me, next(me.kind)[0]);
  }
  assert.equal(SHIPS[me.kind].tier, 3);
  assert.equal(sim.canChoose(me), false);
  const before = me.points;
  sim.upgrade(me, 'hull');
  assert.equal(me.points, before - 1);
  assert.equal(me.stats.hull, 1);
});

test('every ship can be reached and has sound numbers', () => {
  const seen = new Set(['rowboat']);
  for (const k of seen) for (const n of next(k)) seen.add(n);
  for (const [k, s] of Object.entries(SHIPS)) {
    if (k !== 'trader') assert.ok(seen.has(k), `${k} can be reached`);
    assert.ok(s.hp > 0 && s.speed > 0 && s.tip && s.name);
    for (const g of s.guns) assert.ok(g.dmg > 0 && g.reload > 0, k);
  }
});
