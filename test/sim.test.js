// The rules of the game, played by bots.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLORS, DUCK, LOOT, PEARL_WORTH, gives, grown, need, ransom, relicGold, statCap } from '../shared/rules.js';
import { SHIPS, TIERS, next } from '../shared/ships.js';
import { KRAKEN } from '../shared/sim/kraken.js';
import { pointGap } from '../shared/sim/hulls.js';
import { Sim } from '../shared/sim/index.js';
import { BOLT, EDDY } from '../shared/sim/weather.js';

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
  for (const level of TIERS.slice(1)) {
    sim.gain(me, need(level) - me.xp + 1);
    assert.ok(sim.canChoose(me), `a choice at level ${level}`);
    sim.become(me, next(me.kind)[0]);
  }
  assert.equal(SHIPS[me.kind].tier, 4);
  assert.equal(sim.canChoose(me), false);
  const before = me.points;
  sim.upgrade(me, 'hull');
  assert.equal(me.points, before - 1);
  assert.equal(me.stats.hull, 1);
});

test('levels never end, but points come slower and slower', () => {
  const points = (from, to) => {
    let n = 0;
    for (let l = from + 1; l <= to; l++) n += gives(l);
    return n;
  };
  assert.ok(points(1, 28) === 27 && points(28, 45) < 17);
  assert.equal(points(45, 70), 8);
  assert.equal(points(90, 140), 10);
  for (let l = 1; l < 400; l++)
    assert.ok(need(l + 1) - need(l) > (l > 5 ? need(l) - need(l - 1) : 0), 'dearer each time');
  assert.ok(points(1, 200) < 72, 'even a legend cannot have every upgrade');
  assert.ok(grown(9999) < 65, 'health and pay level off');
  const sim = new Sim({ mode: 'ffa' }),
    me = sim.addCaptain('Climber', look);
  sim.gain(me, need(150) + 5);
  assert.equal(me.level, 150);
  assert.equal(me.points, points(1, 150));
  for (let i = 0; i < 40; i++) sim.upgrade(me, 'power');
  assert.equal(me.stats.power, statCap(150));
  assert.ok(sane(sim));
});

test('small ships hit giants harder, and giants earn little from small ones', () => {
  const sim = new Sim({ mode: 'ffa' }),
    [small, giant] = ['Small', 'Giant'].map(n => sim.addCaptain(n, look));
  sim.gain(small, need(20) + 1);
  sim.gain(giant, need(90) + 1);
  assert.equal(sim.underdog(small, giant), 1.5);
  assert.equal(sim.underdog(giant, small), 1);
  giant.shield = 0;
  const { hp } = giant;
  sim.hurt(giant, 10, small);
  assert.equal(Math.round(hp - giant.hp), 15);
  const before = giant.xp;
  sim.leader = null;
  sim.payKill(giant, small);
  assert.ok(giant.xp - before < (25 + small.xp * 0.3) * sim.rules.goldRate * 0.6);
});

test('a rich captain can buy the ship back, and each time it costs more', () => {
  const sim = new Sim({ mode: 'ffa' }),
    me = sim.addCaptain('Croesus', look);
  sim.gain(me, 9000);
  sim.become(me, next(me.kind)[0]);
  const { kind, level } = me,
    gold = me.xp,
    price = ransom(gold, me.raised);
  assert.ok(price > gold / 2 && price < gold, 'it hurts');
  me.shield = 0;
  sim.sink(me, 'kraken');
  sim.raise(me, price);
  assert.ok(me.alive && me.kind === kind && me.level === level && me.shield > 0);
  assert.equal(Math.round(me.xp), Math.round(gold - price));
  assert.ok(ransom(gold, 1) > price);
  assert.equal(ransom(100, 0), 0, 'beginners are not asked');
  assert.ok(sane(sim));
});

test('sinking the captain who sank you pays extra', () => {
  const sim = new Sim({ mode: 'ffa' }),
    [a, b, c] = ['A', 'B', 'C'].map(n => sim.addCaptain(n, look)),
    pay = grudge => {
      for (const s of [b, c]) Object.assign(s, { shield: 0, xp: 5000 });
      a.grudge = grudge;
      const e = grudge || c;
      sim.events.length = 0;
      sim.hurt(e, 1e6, a);
      return sim.events.find(q => q.t === 'kill');
    };
  assert.ok(!pay(null).revenge);
  assert.ok(pay(b).revenge);
  assert.equal(a.grudge, null);
});

test('the pearl: floats up, can be taken, stolen and brought home', () => {
  const sim = new Sim({ mode: 'ffa' }),
    me = sim.addCaptain('Diver', look),
    far = sim.ports[0];
  sim.ships = [me];
  sim.pearl.t = 0;
  assert.ok(run(sim, 0.1).some(e => e.t === 'pearl'));
  const fetch = () => {
    Object.assign(me, { x: sim.pearl.x, z: sim.pearl.z, shield: 9 });
    return run(sim, 1, () => me.pearl);
  };
  assert.ok(fetch().some(e => e.t === 'pearlgot'));
  assert.equal(sim.pearl.own, me);
  Object.assign(me, { x: 300, z: 0 });
  sim.losePearl(me);
  assert.equal(sim.pearl.state, 'afloat');
  fetch();
  const before = me.xp,
    { level } = me;
  Object.assign(me, { x: far.x, z: far.z, vx: 0, vz: 0 });
  const seen = run(sim, 4, () => !me.pearl);
  assert.ok(seen.some(e => e.t === 'pearlhome'));
  assert.ok(me.xp - before >= PEARL_WORTH * relicGold(level));
  assert.equal(sim.pearl.state, 'none');
});

test('weather: lightning warns before it strikes, small whirlpools pull, and the sky clears again', () => {
  const sim = new Sim({ mode: 'ffa' }),
    me = sim.addCaptain('Sailor', look),
    hold = (x, z) => Object.assign(me, { x, z, vx: 0, vz: 0, shield: 0, hp: me.maxHp });
  sim.ships = [me];
  sim.turnSky('thunder');
  hold(400, 0);
  sim.bolts = [{ x: 400, z: 0, t: BOLT.warn }];
  sim.sky.next = 99;
  assert.ok(!run(sim, BOLT.warn - 0.2).some(e => e.t === 'strike'));
  hold(400, 0);
  assert.ok(run(sim, 0.3).some(e => e.t === 'strike'));
  assert.ok(me.hp < me.maxHp && me.alive);
  sim.turnSky('rough');
  assert.ok(sim.eddies.length > 1);
  run(sim, 6);
  const [e] = sim.eddies,
    toward = () => -sim.current(e.x + EDDY.r / 2, e.z, {}).tx;
  const pull = toward();
  sim.eddies = [];
  assert.ok(pull > toward() + 5, 'it pulls');
  sim.eddies = [e];
  hold(e.x, e.z);
  run(sim, 0.4);
  assert.ok(me.hp < me.maxHp, 'the middle breaks ships');
  sim.sky.t = 0;
  run(sim, 0.1);
  assert.equal(sim.sky.kind, 'clear');
  assert.equal(new Sim({ mode: 'royale' }).sky.kind, 'clear');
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

test('sinking the same friend again and again does not count as sinking captains', () => {
  const sim = new Sim({ mode: 'ffa', ships: 0 }),
    me = sim.addCaptain('Ada'),
    friend = sim.addCaptain('Bo', {}, 5000);
  sim.payKill(me, friend);
  assert.deepEqual([me.log.people, me.log.bots], [0, 1]);
  sim.gain(friend, 300, 0, 0); // earned at sea, not a head start
  sim.payKill(me, friend);
  assert.deepEqual([me.log.people, me.log.bots], [1, 1]);
});

test('every sea has one duck: it quacks, pays when it pops, and comes back', () => {
  for (const mode of ['ffa', 'teams', 'royale']) {
    const sim = new Sim({ mode });
    sim.fillLoot();
    const ducks = sim.loot.filter(l => l.k === DUCK);
    assert.equal(ducks.length, 1, mode);
  }
  const sim = new Sim({ mode: 'ffa' });
  sim.fillLoot();
  const s = sim.addCaptain('Ann', look),
    d = sim.loot.find(l => l.k === DUCK),
    gold = s.xp;
  sim.events.length = 0;
  sim.hurtLoot(d, 10, s);
  assert.ok(sim.events.some(e => e.t === 'quack'));
  d.hp = d.maxHp;
  let shots = 0;
  while (!(d.wait > 0)) sim.hurtLoot(d, SHIPS.rowboat.guns[0].dmg, s, ++shots);
  assert.equal(shots, 5, 'a rowboat can pop it');
  assert.equal(Math.round(s.xp - gold), LOOT[DUCK].gold);
  for (let t = 0; t < 215 && d.wait > 0; t += 0.05) sim.moveLoot(0.05);
  assert.ok(
    sim.loot.some(l => l.k === DUCK && !(l.wait > 0)),
    'a new one floats up',
  );
});

test('ships bounce off the duck, and it hardly moves', () => {
  const sim = new Sim({ mode: 'ffa' }),
    s = sim.addCaptain('Ann', look);
  sim.addLoot(DUCK, 300, 0);
  const d = sim.loot.at(-1);
  Object.assign(s, { x: 290, z: 0, shield: 9 });
  for (let i = 0; i < 20; i++) sim.touchLoot(d, 0.05);
  assert.ok(pointGap(s, d.x, d.z) - s.wid > d.wid - 0.3, 'the ship is outside');
  assert.ok(Math.hypot(d.x - 300, d.z) < 2, 'the duck stayed');
});
