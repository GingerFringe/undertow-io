// People who mean harm: nonsense in every field, far too much of everything, and somebody else's keys.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { C, VERSION } from '../shared/protocol.js';
import { Harbor } from '../server/harbor.js';
import { Room } from '../server/room.js';
import { answer, connect } from '../server/web.js';

const token = n => String(n).padStart(20, 'A'),
  NASTY = [
    null,
    undefined,
    true,
    false,
    0,
    -1,
    1e308,
    NaN,
    '',
    ' ',
    '\0',
    '𝕏'.repeat(50),
    'a'.repeat(1500),
    '__proto__',
    'constructor',
    'toString',
    "'; DROP TABLE captains; --",
    '" OR 1=1 --',
    '<img src=x onerror=alert(1)>',
    '../../etc/passwd',
    '%00',
    [],
    ['ffa'],
    ['royal'],
    [[]],
    {},
    { toString: 'x' },
    { length: 5 },
    { __proto__: null, a: 1 },
    token(1),
    token(2).toLowerCase(),
  ],
  PATHS = 'top here me stats forget dare pay quiet owner skin match paid nothing __proto__ constructor'.split(' '),
  FIELDS =
    'token key id to do skin buy mode secret code page last gone from step ms pack drop coins credits site'.split(' ');

function world() {
  const db = new DatabaseSync(':memory:'),
    harbor = new Harbor((q, ...a) => db.prepare(q).all(...a));
  return { db, harbor };
}
let ip = 0; // every request from somewhere else, so that the limits do not hide anything
const post = (harbor, path, body, from = `ip${ip++}`) =>
  answer(new Request(`https://undertowio.com/api/${path}`, { method: 'POST', body }), harbor, from);

test('nonsense in any field of any request is refused politely and changes nothing for others', async () => {
  const { db, harbor } = world(),
    quiet = console.error,
    errors = [];
  console.error = (...a) => String(a[0]).includes('ExperimentalWarning') || errors.push(a.map(String).join(' '));
  const id = await harbor.idFor(token(7)),
    p = harbor.load(id);
  harbor.save(id, { ...p, name: 'Ada', coins: 500, best: 900 });
  const before = JSON.stringify(harbor.view(id, harbor.load(id)));
  for (const path of PATHS)
    for (const field of FIELDS)
      for (const bad of NASTY)
        for (const base of [{}, { token: token(3), mode: 'ffa', skin: 'royal', page: 'abcdef', pack: 'pouch' }]) {
          const body = JSON.stringify({ ...base, [field]: bad }),
            r = await post(harbor, path, body);
          assert.ok(r.status < 500, `${path} ${body.slice(0, 120)} gave ${r.status}: ${errors.at(-1)}`);
          await r.json();
        }
  console.error = quiet;
  assert.deepEqual(errors, []);
  assert.equal(JSON.stringify(harbor.view(id, harbor.load(id))), before);
  assert.equal({}.a, undefined); // nothing leaked into every object
  // Whatever is kept about captains is still of the right kind
  for (const { data } of db.prepare('SELECT data FROM captains').all()) {
    const c = JSON.parse(data);
    assert.ok(
      typeof c.skin === 'string' && c.skins.every(s => typeof s === 'string') && Number.isFinite(c.coins),
      data,
    );
  }
});

test('broken and huge requests are cut off early', async () => {
  const { harbor } = world();
  for (const body of ['', '{', 'null', '[]', '1', '"x"', '\0\0', '{"token":1e999}'])
    assert.ok((await post(harbor, 'me', body)).status < 500);
  let read = 0;
  const endless = new ReadableStream({
    pull(c) {
      read += 65536;
      if (read > 5e7) return c.close();
      c.enqueue(new Uint8Array(65536));
    },
  });
  for (const path of ['me', 'paid']) {
    read = 0;
    const r = await answer(
      new Request(`https://undertowio.com/api/${path}`, { method: 'POST', body: endless, duplex: 'half' }),
      harbor,
      'big' + path,
    ).catch(() => ({ status: 0 }));
    assert.ok(r.status >= 400 && r.status < 500, path + r.status);
    assert.ok(read < 1e6, `${path} read ${read} bytes`);
    if (path === 'me') break; // a stream can be read only once
  }
});

test('one address cannot ask without end', async () => {
  const { harbor } = world(),
    all = [];
  for (let i = 0; i < 90; i++)
    all.push((await post(harbor, 'me', JSON.stringify({ token: token(1) }), 'flood')).status);
  assert.equal(all.filter(s => s === 200).length, 60);
  assert.ok(all.slice(60).every(s => s === 429));
});

test('nonsense over the game connection hurts nobody', async () => {
  const { harbor } = world(),
    { code } = harbor.match('ffa'),
    clock = { now: 1.8e12 },
    room = new Room({ ...harbor.sea(code), harbor, now: () => clock.now }),
    socket = () => {
      const on = {},
        ws = {
          readyState: 1,
          bufferedAmount: 0,
          got: [],
          send: d => ws.got.push(d),
          close: () => ((ws.readyState = 3), on.close?.()),
          addEventListener: (t, f) => (on[t] = f),
        };
      connect(ws, () => room, {});
      return { ws, say: data => on.message({ data }) };
    },
    errors = [],
    quiet = console.error;
  console.error = (...a) => errors.push(a.map(String).join(' '));
  const good = socket();
  await good.say(JSON.stringify({ t: 'join', v: VERSION, token: token(5), name: 'Ada' }));
  assert.equal(room.seats.length, 1);
  // Bad ways to come aboard
  for (const field of ['t', 'v', 'token', 'name', 'color', 'key', 'from', 'dare', 'exact'])
    for (const bad of NASTY) {
      const s = socket();
      await s.say(JSON.stringify({ t: 'join', v: VERSION, token: token(2), name: 'Bo', [field]: bad }));
      for (const q of room.seats) {
        assert.equal(typeof q.name, 'string');
        assert.ok(q.name.length > 0 && [...q.name].length <= 16, q.name);
        assert.ok(!q.dev);
      }
      s.ws.close();
      room.seats.filter(q => q.id !== room.seats[0].id).forEach(q => room.remove(q));
    }
  // Bad things to say once aboard
  const mate = socket();
  await mate.say(JSON.stringify({ t: 'join', v: VERSION, token: token(4), name: 'Bo' }));
  const seat = room.seats[1],
    ship = seat.ship,
    was = { level: ship.level, gold: ship.gold, points: ship.points, kind: ship.kind };
  for (let i = 0; i < 4000; i++) {
    seat.budget = 50;
    const n = (Math.random() * 7) | 0,
      bytes = Uint8Array.from({ length: n }, () => (Math.random() * 256) | 0);
    if (n && bytes[0] === C.WATCH) continue;
    await mate.say(bytes.buffer);
  }
  for (const t of ['dev', 'raise', 'ad', 'ad raise', 'let go', 'x', '__proto__'])
    for (const bad of NASTY) {
      seat.budget = 50;
      await mate.say(JSON.stringify({ t, do: 'level', v: bad, price: bad }));
    }
  await mate.say(JSON.stringify({ t: 'dev', do: 'level', v: 99 }));
  for (let i = 0; i < 40; i++) {
    clock.now += 50;
    room.tick();
  }
  assert.deepEqual(
    { level: ship.level, points: ship.points, kind: ship.kind },
    { level: was.level, points: was.points, kind: was.kind },
  );
  assert.ok([ship.x, ship.z, ship.h, ship.hp].every(Number.isFinite));
  // Far too many messages: out
  seat.budget = 0;
  for (let i = 0; i < 500; i++) await mate.say(new Uint8Array([C.INPUT, 1, 0, 0]).buffer);
  assert.equal(room.seats.length, 1);
  assert.equal(good.ws.readyState, 1);
  console.error = quiet;
  assert.deepEqual(errors, []);
});
