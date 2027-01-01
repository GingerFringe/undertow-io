// The weekly contest: who wins what, when, and that it happens only once.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Harbor } from '../server/harbor.js';
import { FIRST_WEEK, PRIZES, PRIZE_COINS, endOf, prizeFor, prizeOf } from '../shared/contest.js';
import { STAMPS, weekOf } from '../shared/rewards.js';
import { SKINS, ownsSkin } from '../shared/skins.js';

const DAY = 864e5,
  token = n => String(n).padStart(20, 'A'),
  MONDAY = endOf(FIRST_WEEK + 4);

function start(now = MONDAY + DAY) {
  const clock = { now },
    db = new DatabaseSync(':memory:'),
    sql = (q, ...a) => db.prepare(q).all(...a),
    open = () => new Harbor(sql, () => clock.now),
    harbor = open(),
    ids = [];
  return {
    clock,
    sql,
    open,
    harbor,
    /** Captain n sails home with this much gold. */
    sail: async (n, gold, more = {}) => {
      ids[n] ||= (await harbor.enter(token(n), 'Cap ' + n)).id;
      return harbor.finish(ids[n], {
        ...{ mode: 'ffa', name: 'Cap ' + n, total: gold, gold, level: 9, seconds: 90, people: 1, bots: 0, arms: 0 },
        ...{ relics: 0, pearls: 0, sailed: [], breaks: 0, place: 0, field: 0, rivals: 0 },
        ...more,
      });
    },
    me: n => harbor.api('me', { token: token(n) }),
  };
}

test('a week ends when weekOf() says so, and every week has a prize that cannot be bought', async () => {
  for (const w of [FIRST_WEEK, FIRST_WEEK + 9]) {
    assert.equal(weekOf(endOf(w)), w + 1);
    assert.equal(weekOf(endOf(w) - 1), w);
  }
  assert.ok(PRIZES.length >= 3);
  assert.notEqual(prizeOf(FIRST_WEEK), prizeOf(FIRST_WEEK + 1));
  const { harbor } = start(),
    { id } = await harbor.enter(token(1), 'Ada');
  harbor.save(id, { ...harbor.load(id), coins: 1e6, credits: 1e6 });
  for (const s of PRIZES) {
    assert.ok(!s.price && !s.cost && !ownsSkin(harbor.load(id), s.id), s.id);
    for (const buy of [true, false])
      assert.equal((await harbor.wear(token(1), s.id, buy)).error, 'locked', `${s.id} is not for sale`);
  }
  assert.equal((await harbor.me(token(1))).coins, 1e6);
});

test('the three best voyages of the week win its skin, once', async () => {
  const s = start(),
    prize = prizeOf(FIRST_WEEK + 5);
  for (const [n, gold] of [
    [1, 500],
    [2, 900],
    [3, 700],
    [4, 300],
    [2, 100], // not their best
  ])
    await s.sail(n, gold);
  await s.sail(5, 9000, { mode: 'royale' }); // battle royale has its own rules
  assert.deepEqual((await s.me(4)).race, { place: 4, gold: 300, beat: 500 });
  assert.deepEqual((await s.me(2)).race, { place: 1, gold: 900, beat: 0 });
  assert.equal((await s.me(5)).race, null);
  assert.deepEqual(s.harbor.best10().won, []);
  s.clock.now = MONDAY + 7 * DAY - 1;
  assert.ok(!ownsSkin(await s.me(2), prize.id), 'not before the week is over');

  s.clock.now += 1;
  for (const [n, place, gold] of [
    [2, 1, 900],
    [3, 2, 700],
    [1, 3, 500],
  ]) {
    const me = await s.me(n);
    assert.ok(ownsSkin(me, prize.id));
    assert.deepEqual(me.won, { week: FIRST_WEEK + 5, place, gold, skin: prize.id });
    assert.equal(me.race, null, 'a new week');
  }
  const loser = await s.me(4);
  assert.ok(!ownsSkin(loser, prize.id) && loser.won === null);
  assert.deepEqual(
    s.harbor.best10().won.map(w => [w.place, w.name, w.gold]),
    [
      [1, 'Cap 2', 900],
      [2, 'Cap 3', 700],
      [3, 'Cap 1', 500],
    ],
  );
  assert.ok(!('id' in s.harbor.best10().won[0]), 'nobody else gets to see who they are');
  // A server that starts again does not give anything twice
  const before = JSON.stringify(s.sql('SELECT * FROM captains ORDER BY id'));
  s.open().best10();
  assert.equal(JSON.stringify(s.sql('SELECT * FROM captains ORDER BY id')), before);
  // They can wear it from now on, and take it out to sea
  assert.equal((await s.harbor.wear(token(2), prize.id, false)).skin, prize.id);
  assert.equal((await s.harbor.enter(token(2), 'Cap 2')).skin, prize.id);
});

test('who has the prize already gets the next one, and coins once they have them all', async () => {
  const s = start(),
    seen = [];
  for (let w = 0; w < PRIZES.length; w++) {
    await s.sail(1, 100 + w);
    s.clock.now += 7 * DAY;
    seen.push((await s.me(1)).won.skin);
  }
  assert.deepEqual([...new Set(seen)].length, PRIZES.length);
  assert.equal(prizeFor(await s.me(1), FIRST_WEEK + 99), undefined);
  await s.sail(1, 50);
  const { coins } = await s.me(1);
  s.clock.now += 7 * DAY;
  const me = await s.me(1);
  assert.equal(me.coins, coins + PRIZE_COINS);
  assert.deepEqual([me.won.place, me.won.coins, me.won.skin], [1, PRIZE_COINS, undefined]);
  // One ahead of the others: the same week brings them different ones
  const t = start();
  await t.sail(1, 100);
  t.clock.now += PRIZES.length * 7 * DAY; // nobody sailed for a while
  await t.sail(1, 100);
  await t.sail(2, 90);
  t.clock.now += 7 * DAY;
  const [a, b] = [(await t.me(1)).won.skin, (await t.me(2)).won.skin];
  assert.ok(a !== b && b === prizeOf(FIRST_WEEK + 5 + PRIZES.length).id);
});

test('weeks from before the contest have no winners', async () => {
  const s = start(endOf(FIRST_WEEK - 1) - DAY);
  await s.sail(1, 500);
  s.clock.now += 2 * DAY;
  assert.equal((await s.me(1)).won, null);
  assert.deepEqual(s.harbor.best10().won, []);
  await s.sail(1, 200);
  s.clock.now += 7 * DAY;
  assert.equal((await s.me(1)).won.week, FIRST_WEEK);
});

test('erased captains and new names disappear from the list of winners', async () => {
  const s = start();
  await s.sail(1, 500);
  await s.sail(2, 400);
  s.clock.now += 7 * DAY;
  assert.equal(s.harbor.best10().won.length, 2);
  await s.harbor.api('forget', { token: token(1) });
  assert.deepEqual(
    s.harbor.best10().won.map(w => w.name),
    ['Cap 2'],
  );
  assert.equal(s.sql('SELECT * FROM winners').length, 1);
});

test('a full seven-day card earns the lanterns, and nothing else does', async () => {
  const s = start();
  for (let i = 1; i <= STAMPS.length; i++) {
    const r = await s.sail(1, 50);
    assert.equal(r.stamp, i);
    assert.equal(ownsSkin(r.me, 'lanterns'), i === STAMPS.length);
    if (i < STAMPS.length) assert.equal((await s.harbor.wear(token(1), 'lanterns', true)).error, 'locked');
    s.clock.now += 3 * DAY; // days off do not matter
  }
  assert.equal((await s.harbor.wear(token(1), 'lanterns', false)).trail, 'lanterns');
  assert.equal(new Set(SKINS.map(x => x.name)).size, SKINS.length);
});
