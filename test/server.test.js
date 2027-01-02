// The server: joining, cheating, coins, skins, scores, and people coming and going.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { C, VERSION } from '../shared/protocol.js';
import { need } from '../shared/rules.js';
import { STAMPS, TIDE_COINS, goalsFor } from '../shared/rewards.js';
import { EXTRA, EXTRAS } from '../shared/extras.js';
import { ITEM, SKIN, SKINS } from '../shared/skins.js';
import { Harbor } from '../server/harbor.js';
import { cleanName } from '../server/names.js';
import { Room } from '../server/room.js';
import { HEADERS, aboard, allow, answer, dress, onPortal, sameSite, showsAds } from '../server/web.js';
import { byLink, countDay, isSource, plain, sourceOf } from '../shared/sources.js';

const token = n => String(n).padStart(20, 'A').toUpperCase();
const later = () => new Promise(done => setTimeout(done, 5));

function harborAt(clock = { now: 1.8e12 }, db = new DatabaseSync(':memory:'), owner) {
  return new Harbor(
    (q, ...a) => db.prepare(q).all(...a),
    () => clock.now,
    owner,
  );
}
/** A room with its own clock, and people made of memory. */
function seaport(mode = 'ffa', secret = false, owner) {
  const clock = { now: 1.8e12 },
    harbor = harborAt(clock, undefined, owner),
    { code } = harbor.match(mode, secret),
    room = new Room({ ...harbor.sea(code), harbor, now: () => clock.now });
  const pass = seconds => {
    for (let i = 0; i < seconds * 20; i++) {
      clock.now += 50;
      room.tick();
    }
  };
  const join = async (n, more = {}, ads = false) => {
    const mail = [],
      socket = { send: m => typeof m === 'string' && mail.push(JSON.parse(m)), close: () => (socket.closed = true) },
      seat = await room.join(socket, { v: VERSION, token: token(n), name: `Cap ${n}`, ...more }, ads);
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
  pearls: 0,
  sailed: [],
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

test('sinking again and again never empties the sea', async () => {
  for (const mode of ['ffa', 'teams']) {
    const { room, join, pass } = seaport(mode),
      a = await join(1),
      { sim } = room,
      bots = () => sim.ships.filter(s => !s.isPlayer && !s.npc).length,
      before = bots();
    for (let i = 0; i < 8; i++) {
      sim.sink(a.seat.ship, 'guns');
      pass(1);
      room.receive(a.seat, '{"t":"again"}');
      pass(12);
      assert.ok(a.seat.ship.alive);
    }
    assert.equal(bots(), before, mode);
    assert.equal(sim.ships.filter(s => s.isPlayer).length, 1);
    sim.sink(a.seat.ship, 'guns');
    room.receive(a.seat, '{"t":"leave"}');
    pass(12);
    assert.ok(!sim.ships.some(s => s.isPlayer), 'nobody is left behind');
    assert.equal(bots(), before + 1, 'a bot takes the place');
  }
});

test('coming back to a sunk ship: the results are waiting, and nobody steers a ghost', async () => {
  const { room, join, pass } = seaport(),
    a = await join(1),
    { key } = a.got('welcome')[0];
  room.sim.sink(a.seat.ship, 'guns');
  pass(1);
  await later();
  room.lose(a.seat);
  pass(5);
  const b = await join(1, { key }),
    [hello] = b.got('welcome');
  assert.equal(b.seat, a.seat);
  assert.ok(hello.ships.find(s => s.i === hello.you).sunk);
  assert.equal(b.got('over').length, 1);
  assert.deepEqual(b.got('over')[0], a.got('over')[0], 'the same results, not paid twice');
  room.receive(b.seat, '{"t":"again"}');
  assert.ok(b.seat.ship.alive);
  const c = await join(2);
  assert.ok(!c.got('welcome')[0].ships.some(s => s.p && s.sunk), 'the old wreck is gone');
});

test('sinking while the connection is down', async () => {
  const { room, join, pass } = seaport(),
    a = await join(1),
    { key } = a.got('welcome')[0];
  room.sim.gain(a.seat.ship, 6000);
  room.lose(a.seat);
  room.sim.sink(a.seat.ship, 'guns');
  pass(4);
  const b = await join(1, { key });
  assert.equal(b.got('deal').length, 1, 'there is still time to buy it back');
  room.receive(b.seat, '{"t":"raise"}');
  assert.ok(b.seat.ship.alive);
});

test('the same captain twice: the newer one stays', async () => {
  const { room, join } = seaport(),
    a = await join(1),
    b = await join(1);
  assert.equal(a.got('no')[0].why, 'twice');
  assert.deepEqual(room.seats, [b.seat]);
});

test('the title page knows how many people sail in each mode', () => {
  const harbor = harborAt();
  assert.deepEqual([harbor.best10().online, harbor.best10().modes], [0, {}]);
  const a = harbor.match('ffa').code,
    b = harbor.match('teams').code,
    c = harbor.match('ffa', true).code;
  harbor.report(a, 3, true);
  harbor.report(b, 2, true);
  harbor.report(c, 1, true);
  assert.deepEqual([harbor.best10().online, harbor.best10().modes], [6, { ffa: 3, teams: 2 }]);
});

test('sinking pays coins once, and sailing again starts with a head start', async () => {
  const { harbor, room, join, pass } = seaport(),
    a = await join(1);
  room.sim.gain(a.seat.ship, 6000);
  a.seat.ship.shield = 0;
  room.sim.sink(a.seat.ship, 'kraken');
  pass(0.2);
  assert.equal(a.got('over').length, 0, 'first the sea names a price');
  room.receive(a.seat, '{"t":"let go"}');
  room.receive(a.seat, '{"t":"let go"}');
  await later();
  const [over] = a.got('over');
  assert.equal(a.got('over').length, 1);
  assert.equal(over.how, 'kraken');
  assert.ok(over.pay.coins > 0);
  assert.equal((await harbor.me(token(1))).coins, over.pay.coins);
  room.receive(a.seat, '{"t":"again"}');
  assert.ok(a.seat.ship.alive && a.seat.ship.level > 5);
});

test('a sunk ship can be bought back, but not for long', async () => {
  const { room, join, pass } = seaport(),
    a = await join(1),
    s = a.seat.ship,
    sink = () => {
      s.shield = 0;
      room.sim.sink(s, 'kraken');
      pass(0.2);
    };
  room.sim.gain(s, 9000);
  room.receive(a.seat, '{"t":"raise"}');
  assert.equal(Math.round(s.xp), 9000, 'nothing to pay while afloat');
  sink();
  const [deal] = a.got('deal');
  assert.ok(deal.price > 4000 && deal.seconds > 5 && deal.how === 'kraken');
  room.receive(a.seat, '{"t":"raise"}');
  assert.ok(s.alive);
  assert.equal(Math.round(s.xp), 9000 - deal.price);
  assert.equal(a.got('over').length, 0);
  room.sim.gain(s, 9000);
  sink();
  assert.ok(a.got('deal')[1].price > deal.price);
  pass(20);
  await later();
  assert.equal(a.got('over').length, 1, 'too slow: the voyage is over');
  room.receive(a.seat, '{"t":"raise"}');
  assert.ok(!s.alive);
});

test('watching an ad brings a ship back once, and only where there are ads', async () => {
  const { room, join, pass } = seaport(),
    a = await join(1, {}, true),
    b = await join(2),
    sink = q => {
      q.seat.ship.shield = 0;
      room.sim.sink(q.seat.ship, 'kraken');
      pass(0.2);
    };
  for (const q of [a, b]) room.sim.gain(q.seat.ship, need(5)); // less than the sea asks for
  sink(b);
  assert.equal(b.got('deal').length, 0, 'too poor, and no ads on this page');
  sink(a);
  assert.ok(a.got('deal')[0].ad && a.got('deal')[0].price === 0);
  room.receive(a.seat, '{"t":"raise"}');
  assert.ok(!a.seat.ship.alive, 'free only with an ad');
  room.receive(a.seat, '{"t":"ad"}');
  pass(40);
  room.receive(a.seat, '{"t":"ad raise"}');
  assert.ok(a.seat.ship.alive);
  assert.equal(a.seat.ship.level, 5);
  sink(a);
  assert.equal(a.got('deal').length, 1, 'once per voyage');
});

test('the only code inside the page is the one the security rules know', async () => {
  const page = await readFile('dist/index.html', 'utf8'),
    rules = await readFile('dist/_headers', 'utf8'),
    inside = [...page.matchAll(/<script>(.*?)<\/script>/gs)].map(m => m[1]);
  assert.equal(inside.length, 1);
  assert.ok(rules.includes(`script-src 'self' 'sha256-${createHash('sha256').update(inside[0]).digest('base64')}'`));
});

test('game sites may show the game, strangers may not', async () => {
  assert.ok(onPortal('https://undertow.game-files.crazygames.com') && onPortal('https://html-classic.itch.zone'));
  for (const bad of [null, 'null', 'https://crazygames.com.evil.net', 'https://evilitch.io', 'http://x.itch.io'])
    assert.ok(!onPortal(bad), String(bad));
  const own = new URL('https://undertowio.com/play/ABCDE'),
    copy = new URL('https://undertowio.com/play/ABCDE?on=gamepix');
  for (const s of ['www.crazygames.com', 'storage.y8.com', 'games.builds.gamepix.com'])
    assert.ok(showsAds('https://' + s, own), s);
  assert.ok(!showsAds('https://x.itch.zone', own) && !showsAds('https://undertowio.com', own));
  assert.ok(showsAds('https://undertowio.com', copy), "GamePix's copy at our own address");
  assert.ok(HEADERS['content-security-policy'].includes('https://*.itch.zone'));
  // A list that only shows the page gets no say over the game itself.
  assert.ok(HEADERS['content-security-policy'].includes('https://gamesbyai.win'));
  assert.ok(!onPortal('https://www.gamesbyai.win'));
  const ask = origin => answer(new Request('http://x/api/top', { headers: { origin } }), harborAt(), origin);
  assert.equal(
    (await ask('https://a.crazygames.com')).headers.get('access-control-allow-origin'),
    'https://a.crazygames.com',
  );
  assert.equal((await ask('https://evil.net')).headers.get('access-control-allow-origin'), null);
});

test('private seas pay nothing and stay off the list', async () => {
  const { harbor, room, join, pass } = seaport('ffa', true),
    a = await join(1);
  assert.notEqual(harbor.match('ffa').code, room.code);
  room.sim.gain(a.seat.ship, 6000);
  room.sim.sink(a.seat.ship, 'kraken');
  pass(0.2);
  room.receive(a.seat, '{"t":"let go"}');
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

test('battle royale: watching the end keeps your place, a page nobody looks at does not', async () => {
  const { clock, room, join } = seaport('royale'),
    watcher = await join(1),
    silent = await join(2);
  // Battles of eight minutes. Both sink after one. A page in front of somebody talks every second while its ship sails.
  const minutes = n => {
    for (let t = 0; t < n * 60; t++) {
      clock.now += 1000;
      const sails = t % 480 < 60;
      for (const q of [watcher, silent]) q.seat.ship.alive = sails;
      if (sails) room.receive(watcher.seat, new Uint8Array([C.INPUT, 1, t % 2, 0]));
      room.lookAround();
    }
  };
  minutes(8);
  assert.ok(room.seats.includes(watcher.seat) && room.seats.includes(silent.seat));
  minutes(24);
  assert.ok(room.seats.includes(watcher.seat));
  assert.ok(!room.seats.includes(silent.seat));
  assert.ok(silent.socket.closed);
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
  assert.equal(a.got('coins')[0].n, TIDE_COINS);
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

test('trails and sinking effects are bought like skins, and worn next to them', async () => {
  const harbor = harborAt(),
    { id } = await harbor.enter(token(1), 'Ada'),
    skin = SKINS.find(s => s.price > 0);
  assert.equal(Object.keys(ITEM).length, SKINS.length + EXTRAS.length, 'no id is used twice');
  for (const x of EXTRAS)
    assert.ok(
      ['trail', 'boom'].includes(x.slot) &&
        x.name &&
        x.tip &&
        [x.price >= 0, x.cost > 0, x.need > 0].filter(Boolean).length === 1,
      x.id,
    );
  harbor.save(id, { ...harbor.load(id), coins: 2000 });
  assert.equal((await harbor.wear(token(1), 'bubbles', false)).error, 'locked');
  assert.equal((await harbor.wear(token(1), 'rainbow', true)).error, 'coins', 'rubies only');
  await harbor.wear(token(1), skin.id, true);
  await harbor.wear(token(1), 'bubbles', true);
  const me = await harbor.wear(token(1), 'confetti', true);
  assert.deepEqual([me.skin, me.trail, me.boom], [skin.id, 'bubbles', 'confetti']);
  assert.equal(me.coins, 2000 - skin.price - EXTRA.bubbles.price - EXTRA.confetti.price);
  const aboard = await harbor.enter(token(1), 'Ada');
  assert.deepEqual([aboard.skin, aboard.trail, aboard.boom], [skin.id, 'bubbles', 'confetti']);
  // The plain ones are free, for everyone and always
  assert.equal((await harbor.wear(token(1), 'foam', false)).trail, 'foam');
  assert.equal((await harbor.wear(token(1), 'planks', false)).coins, me.coins);
  // What is not theirs never reaches the sea, whatever the book says
  harbor.save(id, { ...harbor.load(id), trail: 'stars', boom: 'nonsense', skin: 'dragon' });
  const cheat = await harbor.enter(token(1), 'Ada');
  assert.deepEqual([cheat.skin, cheat.trail, cheat.boom], ['', '', '']);
  // A captain from before they existed
  const old = harbor.load(id);
  delete old.trail;
  delete old.boom;
  harbor.save(id, old);
  assert.deepEqual([harbor.load(id).trail, harbor.load(id).boom], ['', '']);
});

test('every skin has all of its colors, and the sails know its pattern', async () => {
  const sails = await readFile(new URL('../client/models/sails.js', import.meta.url), 'utf8');
  for (const s of SKINS.filter(s => s.look)) {
    for (const part of ['hull', 'deck', 'trim', 'sail', 'sail2'])
      assert.match(s.look[part] ?? '', /^#[0-9a-f]{6}$/, s.id);
    if (s.look.pattern) assert.ok(sails.includes(`\n  ${s.look.pattern}(g) {`), `${s.id}: ${s.look.pattern}`);
  }
  assert.ok(SKIN.shark && SKIN.lava);
});

test('the top 10 keeps the best voyage of each captain', () => {
  const harbor = harborAt();
  for (let i = 0; i < 14; i++) harbor.finish('id' + i, voyage({ name: 'C' + i, total: 100 * i, gold: 100 * i }));
  harbor.finish('id13', voyage({ name: 'C13', total: 5, gold: 5 }));
  const { top } = harbor.best10();
  assert.equal(top.length, 10);
  assert.deepEqual([top[0].name, top[0].gold], ['C13', 1300]);
});

test('a captain can be erased', async () => {
  const { harbor, join, room, pass } = seaport(),
    a = await join(1);
  room.sim.gain(a.seat.ship, 1500);
  pass(1);
  room.receive(a.seat, '{"t":"leave"}');
  await later();
  assert.equal((await harbor.api('me', { token: token(1) })).known, true);
  assert.equal(harbor.best10().top.length, 1);
  assert.deepEqual(await harbor.api('forget', { token: token(1) }), { gone: true });
  assert.equal((await harbor.api('me', { token: token(1) })).known, false);
  assert.equal(harbor.best10().top.length, 0);
  assert.equal(harbor.best10().week.length, 0);
});

test('the weekly list starts over on Monday', () => {
  const clock = { now: Date.UTC(2027, 0, 3, 12) }, // a Sunday
    harbor = harborAt(clock);
  harbor.finish('a', voyage({ name: 'Ada', total: 900, gold: 900 }));
  harbor.finish('a', voyage({ name: 'Ada', total: 400, gold: 400 }));
  assert.deepEqual(
    harbor.best10().week.map(r => [r.name, r.gold]),
    [['Ada', 900]],
  );
  clock.now += 864e5;
  assert.deepEqual(harbor.best10().week, []);
  assert.equal(harbor.best10().top.length, 1);
});

test('one stamp a day, new ships in the logbook once, and ranks', () => {
  const clock = { now: 1.8e12 },
    harbor = harborAt(clock),
    sail = more => harbor.finish('me', voyage({ gold: 100, total: 100, seconds: 90, ...more }));
  assert.equal(sail({ seconds: 20 }).stamp, 0, 'too short to count');
  assert.equal(sail().stamp, 1);
  assert.equal(sail().stamp, 0);
  clock.now += 3 * 864e5; // days off do not matter
  assert.equal(sail().stamp, 2);
  for (let i = 0; i < STAMPS.length; i++) {
    clock.now += 864e5;
    sail();
  }
  assert.equal(harbor.load('me').stamps.n, 2);
  assert.deepEqual(sail({ sailed: ['rowboat', 'brig', 'galleon', 'nonsense'] }).ships.sort(), ['brig', 'galleon']);
  assert.deepEqual(sail({ sailed: ['brig'] }).ships, []);
  const before = harbor.load('me').fame,
    big = sail({ gold: 60000, total: 60000 });
  assert.equal(big.me.fame, before + big.fame);
  assert.ok(big.parts.some(([why]) => why.startsWith('Rank ')));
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
      pearls: 2,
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
});

test('rude names are caught however they are written, and harmless ones are left alone', () => {
  const tricks =
    'fuck|f   u c  k|F.U.C.K|f-u-c-k|fuuuuck|f*ck|f**k|f_ck|fvck|fu ck|xXfuckXx|kcuf|f\u200buck|fúck|fuсk|𝓯𝓾𝓬𝓴|🅵🆄🅲🅺';
  const others =
    'sh1t|$hit|5hit|s h i t|b!tch|c_nt|@sshole|ass hole|f4g|f a g|fag69|r3tard|h1tler|H I T L E R|1488|8===D';
  const world =
    'puta|hijo de puta|maricón|enculé|Scheiße|vaffanculo|kurwa|сука|xуй|п и д о р|orospu|傻逼|씨발|まんこ|شرموطة|मादरचोद|lồn';
  for (const bad of `${tricks}|${others}|${world}`.split('|')) assert.notEqual(cleanName(bad), bad, bad);
  const mild = 'Hell Raiser|Damn Daniel|Badass|Holy Crap|Booty Hunter|Old Bastard';
  const near =
    'Scunthorpe|Cockburn|Dickens|Moby Dick|Essex|Pen Island|Was Hit|Go Ok|Disc Until|Yoshitomo|Therapist|Assassin|Titan|' +
    'Nigel|Nigeria|Montenegro|Pakistan|Japan|Spicy|Raccoon|Bob|Fukuoka|Hancock|Document|Peter|Anita|xXx_Slayer_xXx';
  const world2 = '李白|さくら|김철수|Наташа|محمد|कमल|ทราย|Đức|Trần';
  for (const good of `${mild}|${near}|${world2}`.split('|')) assert.equal(cleanName(good), good.normalize('NFKC'));
});

test('only this site may connect, and nobody too often', () => {
  assert.equal(sameSite('https://a.example', 'a.example'), true);
  assert.equal(sameSite('https://b.example', 'a.example'), false);
  assert.equal(sameSite('nonsense', 'a.example'), false);
  for (let i = 0; i < 5; i++) assert.equal(allow('1.2.3.4', 5, 60), true);
  assert.equal(allow('1.2.3.4', 5, 60), false);
});

test('the owner sees how many people visit and play, and nobody else does', async () => {
  const clock = { now: Date.UTC(2027, 0, 5, 18) },
    db = new DatabaseSync(':memory:'),
    owner = await harborAt().idFor(token(99)),
    harbor = harborAt(clock, db, owner),
    stats = () => harbor.api('stats', { key: token(99) }),
    { day } = await harbor.api('here', { page: 'aaaa', last: 0 });
  assert.deepEqual(await harbor.api('stats', { key: token(1) }), { error: 'locked' });
  assert.deepEqual(await harbor.api('stats', {}), { error: 'locked' });
  assert.deepEqual(await harbor.api('here', { page: '<b>', last: 0 }), { error: 'bad' });

  // The same device again, on the same page and in another tab, is still one visitor.
  await harbor.api('here', { page: 'aaaa', last: day });
  await harbor.api('here', { page: 'bbbb', last: day });
  await harbor.api('here', { page: 'cccc', last: day - 1 });
  await harbor.enter(token(1), 'Ada');
  await harbor.enter(token(1), 'Ada');
  await harbor.enter(token(2), 'Bo');
  let s = await stats();
  assert.deepEqual([s.here, s.sailing, s.ever, s.today], [3, 0, 2, day]);
  assert.deepEqual({ ...s.days[0] }, { day, visitors: 2, players: 2, fresh: 2 });

  await harbor.api('here', { page: 'cccc', gone: true });
  assert.equal((await stats()).here, 2);

  // Pages that stopped answering are gone. People at sea are here, whatever their page says.
  clock.now += 91e3;
  assert.equal((await stats()).here, 0);
  const { code } = harbor.match('ffa');
  harbor.report(code, 4, true);
  assert.deepEqual([(await stats()).here, (await stats()).sailing], [4, 4]);

  // The next day Ada is a player again, but not a new one.
  clock.now += 864e5;
  harbor.finish(await harbor.idFor(token(1)), voyage({ gold: 50, total: 50 }));
  await harbor.enter(token(1), 'Ada');
  s = await stats();
  assert.equal(s.ever, 2);
  assert.deepEqual({ ...s.days[0] }, { day: day + 1, visitors: 0, players: 1, fresh: 0 });
});

test('the owner sees what sent people here', async () => {
  const clock = { now: Date.UTC(2027, 0, 5, 18) },
    owner = await harborAt().idFor(token(99)),
    harbor = harborAt(clock, undefined, owner),
    sources = async () => {
      const { sources, today } = await harbor.api('stats', { key: token(99) });
      return Object.fromEntries(sources.filter(s => s.day === today).map(s => [s.source, [s.visitors, s.players]]));
    },
    first = await harbor.api('here', { page: 'aaaa', last: 0, from: 'tiktok-ad' });
  assert.equal(first.from, 'tiktok-ad');
  // Later the same day, by typing the address: still one visitor, and still from TikTok.
  await harbor.api('here', { page: 'bbbb', last: first.day, from: 'typed' });
  await harbor.enter(token(1), 'Ada', 'tiktok-ad');
  await harbor.enter(token(1), 'Ada', 'tiktok-ad');
  await harbor.api('here', { page: 'cccc', last: 0, from: '<script>' });
  await harbor.api('here', { page: 'dddd', last: 0 }); // a copy of the game from before this was counted
  await harbor.enter(token(2), 'Bo');
  assert.deepEqual(await sources(), { 'tiktok-ad': [1, 1], typed: [2, 1] });

  clock.now += 864e5;
  assert.equal((await harbor.api('here', { page: 'aaaa', last: first.day, from: 'typed' })).from, 'back');
  assert.equal((await harbor.api('here', { page: 'bbbb', last: first.day, from: 'reddit' })).from, 'reddit');
  assert.deepEqual(await sources(), { back: [1, 0], reddit: [1, 0] });
});

test('the owner sees how far people get, and how long they waited', async () => {
  const clock = { now: Date.UTC(2027, 0, 5, 18) },
    owner = await harborAt().idFor(token(99)),
    harbor = harborAt(clock, undefined, owner),
    steps = async () =>
      (await harbor.api('stats', { key: token(99) })).steps.map(s => [
        s.day - countDay(clock.now),
        s.source,
        s.step,
        s.n,
        s.ms,
      ]);
  assert.deepEqual(await harbor.api('here', { step: 'opened', from: 'tiktok-ad' }), { step: 'opened' });
  await harbor.api('here', { step: 'opened', from: '<script>' });
  await harbor.api('here', { step: 'ready', from: 'tiktok-ad', ms: 1800.4 });
  await harbor.api('here', { step: 'ready', from: 'typed', ms: 9e9 }); // a phone that fell asleep meanwhile
  await harbor.api('here', { step: 'ready', from: 'typed', ms: 'soon' });
  assert.deepEqual(await harbor.api('here', { step: 'flew' }), { error: 'bad' });
  assert.deepEqual(await steps(), [
    [0, 'tiktok-ad', 'opened', 1, 0],
    [0, 'tiktok-ad', 'ready', 1, 1800],
    [0, 'typed', 'opened', 1, 0],
    [0, 'typed', 'ready', 2, 60000],
  ]);
  clock.now += 864e5;
  await harbor.api('here', { step: 'sailed', from: 'back' });
  assert.deepEqual((await steps()).pop(), [0, 'back', 'sailed', 1, 0]);
  assert.equal((await harbor.api('stats', { key: token(99) })).here, 0, 'a step is not a page that stays open');
});

test('a copy on a game site is counted for that site', async () => {
  const asked = [],
    ask = (origin, body) =>
      answer(
        new Request('https://undertowio.com/api/here', {
          method: 'POST',
          headers: { origin },
          body: JSON.stringify(body),
        }),
        { api: (path, got) => asked.push(got.from) },
        origin,
      );
  await ask('https://storage.y8.com', { page: 'aaaa' });
  await ask('https://html5.gamepix.com', { page: 'aaaa', from: 'typed' });
  await ask('https://undertowio.com', { page: 'aaaa', from: 'search' });
  await ask('https://evil.example', { page: 'aaaa', from: 'y8' });
  assert.deepEqual(asked, ['y8', 'gamepix', 'search', 'y8']);
  const at = (origin, q = '') => aboard(origin, new URL('https://undertowio.com/play/BCDFG' + q));
  assert.deepEqual(at('https://games.crazygames.com'), { ads: true, from: 'crazygames' });
  assert.deepEqual(at('https://undertowio.com', '?on=gamepix'), { ads: true, from: 'gamepix' });
  assert.equal(at('https://undertowio.com').from, false);
});

test('the page knows where someone came from', () => {
  const at = (path, referrer, agent) => sourceOf({ url: 'https://undertowio.com/' + path, referrer, agent });
  const cases = [
    ['', '', '', 'typed'],
    ['?from=tiktok-ad', 'https://www.google.com/', '', 'tiktok-ad'],
    ['?from=nonsense', '', '', 'typed'],
    ['?from=__proto__', '', '', 'typed'],
    ['?ttclid=E.C.P.abc', 'https://www.tiktok.com/', '', 'tiktok-ad'],
    ['?ref=vibegamer.io', '', '', 'vibegamer'],
    ['?utm_source=some.site', '', '', 'other'],
    ['#BCDFG', 'https://discord.com/', '', 'friend'],
    ['', 'https://l.instagram.com/', '', 'instagram'],
    ['?fbclid=abc', '', 'Mozilla/5.0 (iPhone) Instagram 400.0', 'instagram'],
    ['', '', 'Mozilla/5.0 musical_ly_38 BytedanceWebview', 'tiktok'],
    ['', 'https://www.google.com/', '', 'search'],
    ['', 'android-app://com.google.android.googlequicksearchbox/', '', 'search'],
    ['', 'https://html-classic.itch.zone/', '', 'itch'],
    ['', 'https://notitch.io/', '', 'other'],
    ['', 'https://undertowio.com/how-to-play', '', 'typed'],
    ['', 'https://undertow-io.undertowgame.workers.dev/', '', 'typed'],
  ];
  for (const [path, referrer, agent, word] of cases) {
    assert.equal(at(path, referrer, agent), word, `${path} ${referrer} ${agent}`);
    assert.ok(isSource(word));
  }
  // Who followed a link about the game goes straight to sea. Everyone else, and every robot, gets the home page.
  for (const word of ['tiktok-ad', 'instagram', 'youtube', 'itch']) assert.ok(byLink(word), word);
  for (const word of ['typed', 'search', 'other', 'friend', 'challenge', 'back', 'home'])
    assert.ok(!byLink(word), word);
  assert.equal(
    plain('https://undertowio.com/?from=y8&debug&ttclid=1&utm_medium=x#BCDFG'),
    'https://undertowio.com/?debug=#BCDFG',
  );
  assert.equal(plain('https://undertowio.com/'), 'https://undertowio.com/');
});

test('captains from before the counting are part of the total', async () => {
  const db = new DatabaseSync(':memory:'),
    clock = { now: 1.8e12 },
    old = harborAt(clock, db),
    owner = await old.idFor(token(99));
  for (const n of [1, 2, 3]) old.finish(await old.idFor(token(n)), voyage());
  await old.api('skin', { token: token(4), skin: '' }); // looked at the skins, never sailed
  db.exec('DROP TABLE days');
  const harbor = harborAt(clock, db, owner);
  await harbor.enter(token(1), 'Ada');
  assert.equal((await harbor.api('stats', { key: token(99) })).ever, 3);
  await harbor.enter(token(5), 'Eve');
  const s = await harborAt(clock, db, owner).api('stats', { key: token(99) });
  assert.equal(s.ever, 4);
  assert.deepEqual({ ...s.days[0] }, { day: s.today, visitors: 0, players: 2, fresh: 1 });
});

test('a friend can be dared to beat a score, and gets dared back', async () => {
  const harbor = harborAt(),
    [ada, bob, eve] = ['A', 'B', 'E'].map(c => c.repeat(20)),
    { id: adaId } = await harbor.enter(ada, 'Ada');
  assert.deepEqual(await harbor.api('dare', { token: ada }), { error: 'gone' }, 'nothing to boast about yet');
  harbor.finish(adaId, voyage({ name: 'Ada', total: 4000, kind: 'frigate' }));
  const { id } = await harbor.api('dare', { token: ada });
  assert.match(id, /^[A-Z]{6}$/);
  assert.equal((await harbor.api('dare', { token: ada })).id, id, 'one voyage, one link');
  assert.deepEqual(await harbor.api('dare', { token: ada, id }), { error: 'gone' }, 'nobody dares themselves');
  assert.deepEqual(await harbor.api('dare', { token: bob, id }), {
    name: 'Ada',
    gold: 4000,
    kind: 'frigate',
    back: false,
  });

  const { id: bobId } = await harbor.enter(bob, 'Bob', null, id);
  assert.equal((await harbor.me(bob)).rival.name, 'Ada');
  const short = harbor.finish(bobId, voyage({ name: 'Bob', total: 3999 }));
  assert.deepEqual(short.rival, { name: 'Ada', gold: 4000, beat: false });
  assert.equal(short.me.rival.gold, 4000, 'still open');
  const over = harbor.finish(bobId, voyage({ name: 'Bob', total: 5000, kind: 'galleon' }));
  assert.equal(over.rival.beat, true);
  assert.equal(over.me.rival, null);
  assert.deepEqual((await harbor.me(ada)).rival, { name: 'Bob', gold: 5000, kind: 'galleon', back: true });

  // Somebody else beats the same score by less: Ada keeps the harder one.
  const { id: eveId } = await harbor.enter(eve, 'Eve', null, id);
  harbor.finish(eveId, voyage({ name: 'Eve', total: 4500 }));
  assert.equal((await harbor.me(ada)).rival.name, 'Bob');
  await harbor.api('dare', { token: ada, drop: true });
  assert.equal((await harbor.me(ada)).rival, null);

  await harbor.forget(ada);
  assert.deepEqual(await harbor.api('dare', { token: bob, id }), { error: 'gone' }, 'forgotten with the captain');
});

test('a link with a challenge says so in chats, and cannot carry code', () => {
  const page =
      '<head>\n<link rel="canonical" href="x" /><meta property="og:title" content="Undertow.io" /></head><div id="dare" hidden><b id="dareHead"></b><span id="dareText"></span></div>',
    out = dress(page, { name: '"><b>$&', gold: 12000 });
  assert.ok(out.includes('content="&#34;&#62;&#60;b&#62;$&#38; got 12,000 gold. Can you beat that?"'), out);
  assert.ok(out.includes('<div id="dare"><b id="dareHead">You have been challenged</b>'), out);
  assert.ok(
    out.includes('<span id="dareText">&#34;&#62;&#60;b&#62;$&#38; got 12,000 gold. Can you beat that?</span>'),
    out,
  );
  assert.ok(!out.includes('canonical') && out.includes('<base href="/" />'));
});

test('the owner may do anything at sea, and none of it counts', async () => {
  const owner = await harborAt().idFor(token(99)),
    { harbor, room, pass, join } = seaport('ffa', false, owner),
    dev = await join(99),
    ann = await join(1),
    { ship } = dev.seat,
    say = more => room.text(dev.seat, JSON.stringify({ t: 'dev', ...more }));
  assert.ok((await harbor.me(token(99))).dev);
  say({ do: 'level', v: 60 });
  assert.equal(ship.level, 60);
  say({ do: 'ship', v: 'leviathan' });
  assert.equal(ship.kind, 'leviathan');
  for (const v of ['trader', 'nonsense', '__proto__', 7, null]) say({ do: 'ship', v });
  assert.equal(ship.kind, 'leviathan');
  say({ do: 'stats' });
  assert.ok(Object.values(ship.stats).every(n => n > 0));
  say({ do: 'immortal', v: true });
  ship.shield = 0;
  room.sim.hurt(ship, 1e6, ann.seat.ship);
  assert.ok(ship.alive && ship.hp === ship.maxHp);
  say({ do: 'kraken', v: 'wake' });
  assert.equal(room.sim.kraken.state, 'stir');
  for (const what of ['heal', 'surge', 'pearl', 'loot', 'sweep', 'nonsense', undefined]) say({ do: what });
  for (const v of ['harbor', 'middle', 'leader', ann.seat.ship.id, 'nowhere', null]) say({ do: 'go', v });
  for (const v of ['rain', 'thunder', 'rough', 'clear', 'nonsense']) say({ do: 'sky', v });
  pass(3);
  assert.ok(Number.isFinite(ship.x + ship.z + ship.hp));
  say({ do: 'immortal', v: false });
  room.sim.sink(ship, 'storm');
  pass(1);
  room.text(dev.seat, JSON.stringify({ t: 'let go' }));
  await later();
  assert.deepEqual([dev.got('over')[0].pay, dev.got('over')[0].dev], [null, true]);
  const { top, week } = await harbor.api('top', {});
  assert.deepEqual([top.length, week.length, (await harbor.me(token(99))).coins], [0, 0, 0]);
  say({ do: 'ban', v: ann.seat.ship.id });
  assert.equal(ann.got('no')[0].why, 'banned');
  assert.equal((await join(1)).got('no')[0].why, 'banned');
});

test('nobody else has the powers of the owner', async () => {
  const owner = await harborAt().idFor(token(99)),
    { harbor, room, join } = seaport('ffa', false, owner),
    ann = await join(1, { dev: true, id: owner }),
    bob = await join(2),
    { level, kind } = ann.seat.ship;
  for (const m of [
    { do: 'level', v: 60 },
    { do: 'ship', v: 'leviathan' },
    { do: 'immortal', v: true },
    { do: 'ban', v: bob.seat.ship.id },
  ])
    room.text(ann.seat, JSON.stringify({ t: 'dev', dev: true, ...m }));
  assert.deepEqual([ann.seat.ship.level, ann.seat.ship.kind, ann.seat.ship.immortal], [level, kind, false]);
  assert.ok(bob.seat.ship.alive && !bob.got('no').length);
  assert.ok(!(await harbor.me(token(1))).dev);
  for (const key of [token(1), owner, undefined, null, {}, [token(99)], ''])
    for (const what of ['list', 'give', 'unlist', 'rename'])
      assert.deepEqual(await harbor.api('owner', { key, do: what, id: owner, to: token(1), coins: 9 }), {
        error: 'locked',
      });
  assert.equal((await harbor.me(token(1))).coins, 0);
});

test('the owner can clean up the top 10 and give coins', async () => {
  const owner = await harborAt().idFor(token(99)),
    harbor = harborAt(undefined, undefined, owner),
    ask = more => harbor.api('owner', { key: token(99), ...more });
  await harbor.finish(await harbor.idFor(token(1)), voyage({ name: 'Cheater', total: 9e6, gold: 9e6, seconds: 600 }));
  await harbor.finish(await harbor.idFor(token(2)), voyage({ name: 'Honest', total: 500, gold: 500, seconds: 600 }));
  let { list, week } = await ask({ do: 'list' });
  assert.deepEqual([list.map(r => r.name), week.length], [['Cheater', 'Honest'], 2]);
  await ask({ do: 'rename', id: list[0].id });
  ({ list, week } = await ask({ do: 'list' }));
  assert.ok(list[0].name !== 'Cheater' && week[0].name === list[0].name);
  ({ list, week } = await ask({ do: 'unlist', id: list[0].id }));
  assert.deepEqual([list.map(r => r.name), week.map(r => r.name)], [['Honest'], ['Honest']]);
  assert.deepEqual(
    (await harbor.api('top', {})).top.map(r => r.name),
    ['Honest'],
  );
  const { coins } = await harbor.me(token(2));
  assert.deepEqual(await ask({ do: 'give', to: token(2), coins: 1000 }), { coins: coins + 1000, credits: 0 });
  for (const to of [token(3), undefined, 'x'])
    assert.deepEqual(await ask({ do: 'give', to, coins: 5 }), { error: 'nobody' });
});
