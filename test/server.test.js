// The server: joining, cheating, coins, skins, scores, and people coming and going.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { C, VERSION } from '../shared/protocol.js';
import { goalsFor } from '../shared/rewards.js';
import { SKINS } from '../shared/skins.js';
import { Harbor } from '../server/harbor.js';
import { cleanName } from '../server/names.js';
import { Room } from '../server/room.js';
import { allow, sameSite } from '../server/web.js';

const token = n => String(n).padStart(20, 'A').toUpperCase();
const later = () => new Promise(done => setTimeout(done, 5));

function harborAt(clock = { now: 1.8e12 }) {
  const db = new DatabaseSync(':memory:');
  return new Harbor(
    (q, ...a) => db.prepare(q).all(...a),
    () => clock.now,
  );
}
/** A room with its own clock, and people made of memory. */
function seaport(mode = 'ffa', secret = false) {
  const clock = { now: 1.8e12 },
    harbor = harborAt(clock),
    { code } = harbor.match(mode, secret),
    room = new Room({ ...harbor.sea(code), harbor, now: () => clock.now });
  const pass = seconds => {
    for (let i = 0; i < seconds * 20; i++) {
      clock.now += 50;
      room.tick();
    }
  };
  const join = async (n, more = {}) => {
    const mail = [],
      socket = { send: m => typeof m === 'string' && mail.push(JSON.parse(m)), close: () => (socket.closed = true) },
      seat = await room.join(socket, { v: VERSION, token: token(n), name: `Cap ${n}`, ...more });
    return { seat, mail, socket, got: t => mail.filter(m => m.t === t) };
  };
  return { clock, harbor, room, pass, join };
}
const voyage = more => ({
  mode: 'ffa',
  name: 'Ada',
  total: 0,
  gold: 0,
  level: 5,
  seconds: 60,
  people: 0,
  bots: 0,
  arms: 0,
  relics: 0,
  breaks: 0,
  place: 0,
  field: 0,
  rivals: 0,
  ...more,
});

test('people join the same sea until it is full, and bots make room', async () => {
  const { harbor, room, join } = seaport();
  for (let i = 0; i < 20; i++) assert.ok((await join(i)).seat);
  const late = await join(99);
  assert.equal(late.seat, null);
  assert.equal(late.got('no')[0].why, 'full');
  assert.ok(room.sim.ships.filter(s => !s.npc).length <= 25);
  assert.ok(room.sim.events.length < 100, 'arriving bots are quiet');
  assert.notEqual(harbor.match('ffa').code, room.code);
});

test('old pages and made-up codes are turned away', async () => {
  const { join } = seaport();
  assert.equal((await join(1, { v: VERSION - 1 })).got('no')[0].why, 'old');
  assert.equal((await join(1, { token: 'x' })).got('no')[0].why, 'badcode');
});

test('nonsense from a browser changes nothing', async () => {
  const { room, join, pass } = seaport(),
    { seat } = await join(1),
    s = seat.ship;
  for (const m of [
    [],
    [C.UPGRADE, 250],
    [C.CHOOSE, 255],
    [C.CHOOSE, 9],
    [C.EMOTE, 99],
    [C.INPUT, 1, 127, 255],
    [C.INPUT],
    [77, 1, 2, 3],
  ])
    room.receive(seat, new Uint8Array(m).buffer);
  for (const m of ['{', '[]', 'null', '{"t":"again"}', '{"t":"constructor"}']) room.receive(seat, m);
  pass(1);
  assert.equal(s.kind, 'rowboat');
  assert.equal(s.points, 0);
  assert.ok(Math.abs(s.input.steer) <= 1);
  assert.equal(seat.ship, s, 'a living captain cannot start over');
});

test('someone who floods the server is dropped', async () => {
  const { room, join } = seaport(),
    { seat, got } = await join(1);
  for (let i = 0; i < 900; i++) room.receive(seat, new Uint8Array([C.INPUT, i & 255, 0, 0]).buffer);
  assert.equal(got('no')[0].why, 'flood');
  assert.equal(room.seats.length, 0);
});

test('a lost connection gets the same ship back', async () => {
  const { room, join, pass } = seaport(),
    a = await join(1),
    ship = a.seat.ship;
  room.lose(a.seat);
  assert.ok(ship.bot, 'a bot steers meanwhile');
  pass(3);
  const b = await join(1, { key: a.got('welcome')[0].key });
  assert.equal(b.seat, a.seat);
  assert.equal(b.seat.ship, ship);
  assert.equal(ship.bot, null);
});

test('someone who stays away loses the seat, and the voyage still counts', async () => {
  const { harbor, room, join, pass } = seaport(),
    { seat } = await join(1);
  room.sim.gain(seat.ship, 900);
  room.lose(seat);
  pass(60);
  await later();
  assert.equal(room.seats.length, 0);
  assert.ok((await harbor.me(token(1))).best >= 900);
});

test('the same captain twice: the newer one stays', async () => {
  const { room, join } = seaport(),
    a = await join(1),
    b = await join(1);
  assert.equal(a.got('no')[0].why, 'twice');
  assert.deepEqual(room.seats, [b.seat]);
});

test('sinking pays coins once, and sailing again starts with a head start', async () => {
  const { harbor, room, join, pass } = seaport(),
    a = await join(1);
  room.sim.gain(a.seat.ship, 6000);
  a.seat.ship.shield = 0;
  room.sim.sink(a.seat.ship, 'kraken');
  pass(0.2);
  await later();
  const [over] = a.got('over');
  assert.equal(a.got('over').length, 1);
  assert.equal(over.how, 'kraken');
  assert.ok(over.pay.coins > 0);
  assert.equal((await harbor.me(token(1))).coins, over.pay.coins);
  room.receive(a.seat, '{"t":"again"}');
  assert.ok(a.seat.ship.alive && a.seat.ship.level > 5);
});

test('private seas pay nothing and stay off the list', async () => {
  const { harbor, room, join, pass } = seaport('ffa', true),
    a = await join(1);
  assert.notEqual(harbor.match('ffa').code, room.code);
  room.sim.gain(a.seat.ship, 6000);
  room.sim.sink(a.seat.ship, 'kraken');
  pass(0.2);
  await later();
  assert.equal(a.got('over')[0].pay, null);
  assert.equal((await harbor.me(token(1))).coins, 0);
});

test('battle royale: warm up, fight, winner, next round', async () => {
  const { room, join, pass } = seaport('royale'),
    a = await join(1),
    b = await join(2);
  assert.equal(room.sim.storm.state, 'lobby');
  assert.equal(room.open, true);
  pass(25);
  assert.equal(room.sim.storm.state, 'fight');
  assert.equal(room.open, false);
  assert.equal(room.sim.field, 20);
  for (const s of [...room.sim.ships]) if (s !== a.seat.ship && s.alive) room.sim.sink(s, 'storm');
  pass(1);
  await later();
  assert.equal(a.got('over')[0].voyage.place, 1);
  assert.ok(a.got('over')[0].pay.parts.some(([why]) => why === 'Last ship floating'));
  assert.ok(b.got('over')[0].voyage.place > 1);
  pass(12);
  assert.equal(room.sim.storm.state, 'lobby');
  assert.ok(a.seat.ship.alive && b.seat.ship.alive);
});

test('the winning team is paid at the turn of the tide', async () => {
  const { room, join, pass } = seaport('teams'),
    a = await join(1),
    b = await join(2);
  assert.notEqual(a.seat.ship.team, b.seat.ship.team);
  a.seat.ship.log.gold = b.seat.ship.log.gold = 50;
  room.sim.team.score[a.seat.ship.team] = 1e6;
  room.sim.team.t = 0.01;
  pass(0.2);
  await later();
  assert.equal(a.got('coins')[0].n, 30);
  assert.equal(b.got('coins').length, 0);
});

test('skins: too dear, bought, worn, earned', async () => {
  const harbor = harborAt(),
    id = await harbor.idFor(token(1)),
    skin = SKINS.find(s => s.price > 0),
    earned = SKINS.find(s => s.earn);
  assert.equal((await harbor.wear(token(1), skin.id, true)).error, 'coins');
  assert.equal((await harbor.wear(token(1), earned.id, true)).error, 'locked');
  assert.equal((await harbor.wear(token(1), '__proto__', true)).error, 'badskin');
  harbor.save(id, { ...harbor.load(id), coins: skin.price + 5, stats: { [earned.earn]: earned.need } });
  assert.equal((await harbor.wear(token(1), skin.id, false)).error, 'locked', 'looking is not buying');
  assert.equal((await harbor.wear(token(1), skin.id, true)).coins, 5);
  assert.equal((await harbor.wear(token(1), skin.id, true)).coins, 5, 'paid only once');
  assert.equal((await harbor.wear(token(1), earned.id)).skin, earned.id);
  assert.equal((await harbor.enter(token(1), 'Ada')).skin, earned.id);
});

test('the top 10 keeps the best voyage of each captain', () => {
  const harbor = harborAt();
  for (let i = 0; i < 14; i++) harbor.finish('id' + i, voyage({ name: 'C' + i, total: 100 * i, gold: 100 * i }));
  harbor.finish('id13', voyage({ name: 'C13', total: 5, gold: 5 }));
  const { top } = harbor.best10();
  assert.equal(top.length, 10);
  assert.deepEqual([top[0].name, top[0].gold], ['C13', 1300]);
});

test('daily goals pay once a day and start over', async () => {
  const clock = { now: 1.8e12 },
    harbor = harborAt(clock),
    big = voyage({
      gold: 1e5,
      total: 1e5,
      level: 45,
      bots: 90,
      people: 9,
      arms: 9,
      relics: 9,
      breaks: 99,
      seconds: 9999,
    }),
    paid = v => harbor.finish('me', v).goals.length;
  const first = paid(big) + paid({ ...big, mode: 'teams' }) + paid({ ...big, mode: 'royale', place: 1, field: 20 });
  assert.ok(first >= 2);
  paid({ ...big, mode: 'royale', place: 1, field: 20 });
  assert.equal(paid(big), 0);
  clock.now += 864e5;
  assert.deepEqual(harbor.load('me').goals.got, [0, 0, 0]);
  for (let day = 0; day < 400; day++) assert.equal(new Set(goalsFor(day)).size, 3);
});

test('names', () => {
  assert.equal(cleanName('  Ada   Lovelace '), 'Ada Lovelace');
  assert.equal(cleanName(''), 'Captain');
  assert.equal(cleanName(null), 'Captain');
  assert.ok([...cleanName('🏴‍☠️'.repeat(40))].length <= 16);
  assert.ok(cleanName('<img src=x onerror=alert(1)>').length <= 16);
  for (const bad of ['fuck', 'f u c k', 'F.u.c.k you', 'sh1t']) assert.notEqual(cleanName(bad), bad);
  for (const good of ['Scunthorpe', 'Cockburn', 'Dickens', 'Essex']) assert.equal(cleanName(good), good);
});

test('only this site may connect, and nobody too often', () => {
  assert.equal(sameSite('https://a.example', 'a.example'), true);
  assert.equal(sameSite('https://b.example', 'a.example'), false);
  assert.equal(sameSite('nonsense', 'a.example'), false);
  for (let i = 0; i < 5; i++) assert.equal(allow('1.2.3.4', 5, 60), true);
  assert.equal(allow('1.2.3.4', 5, 60), false);
});
