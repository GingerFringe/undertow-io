// The browser's side of an online sea, talking to a real room without any network in between.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OnlineSea } from '../client/sea/online.js';
import { Room } from '../server/room.js';
import { connect } from '../server/web.js';

const later = () => new Promise(done => setTimeout(done, 5));

/** A room, and browsers that reach it through sockets made of memory. */
function harbor(mode = 'ffa') {
  const quay = {
      enter: async (id, name) => ({ id, name, skin: '' }),
      finish: async () => ({ coins: 1 }),
      tide: async () => [],
      report() {},
    },
    clock = { now: 1e9 },
    room = new Room({ code: 'BCDFG', mode, secret: false, harbor: quay, now: () => clock.now });
  globalThis.WebSocket = class {
    readyState = 1;
    constructor() {
      const heard = { message: [], close: [], error: [] },
        call = (k, e) => heard[k].forEach(f => f(e));
      this.server = {
        readyState: 1,
        bufferedAmount: 0,
        addEventListener: (k, f) => heard[k].push(f),
        send: data => this.onmessage?.({ data: typeof data === 'string' ? data : data.slice().buffer }),
        close: () => this.cut(),
      };
      this.call = call;
      connect(this.server, () => room, false);
      queueMicrotask(() => this.onopen());
    }
    send(data) {
      this.call('message', { data: typeof data === 'string' ? data : data.buffer });
    }
    cut() {
      if (this.readyState === 3) return;
      this.readyState = this.server.readyState = 3;
      this.call('close');
      this.onclose?.();
    }
    close() {
      this.cut();
    }
  };
  const sail = async id => {
    const log = [],
      on =
        name =>
        (...a) =>
          log.push([name, ...a]),
      sea = new OnlineSea(
        '',
        { token: id, name: id },
        {
          ...Object.fromEntries(['sea', 'deal', 'over', 'coins', 'no', 'lost', 'back', 'watch'].map(k => [k, on(k)])),
        },
      );
    await later();
    return { sea, log, got: name => log.filter(l => l[0] === name) };
  };
  /** seconds of game time. Browsers that are asleep hear messages but do not move. */
  const pass = (seconds, ...awake) => {
    for (let i = 0; i < seconds * 20; i++) {
      clock.now += 50;
      room.tick();
      for (const b of awake) b.sea.step(0.05);
    }
  };
  return { room, sail, pass };
}

test('a captain who sinks while the page sleeps still hears about it', async () => {
  const { room, sail, pass } = harbor(),
    a = await sail('ada');
  pass(1, a);
  a.sea.sim.events.length = 0;
  room.sim.sink(room.seats[0].ship, 'guns');
  pass(8); // asleep
  a.sea.wakeUp();
  assert.deepEqual(
    a.sea.sim.events.map(e => [e.t, e.s === a.sea.sim.player]),
    [['sink', true]],
  );
  assert.equal(a.sea.sim.player.alive, false);
  a.sea.close();
});

test('everyone sees the same ships after sinking, leaving and coming back', async () => {
  const { room, sail, pass } = harbor(),
    a = await sail('ada'),
    b = await sail('bob');
  pass(2, a, b);
  room.sim.sink(room.seats[1].ship, 'guns');
  pass(2, a, b);
  await later();
  assert.equal(b.got('over').length, 1);
  b.sea.ws.cut();
  assert.equal(b.got('lost').length, 1);
  await new Promise(done => setTimeout(done, 260));
  assert.deepEqual(b.got('back'), [['back', false]]);
  assert.equal(b.sea.sim.player.alive, false, 'still at the bottom');
  assert.equal(b.got('over').length, 2, 'and the results are there again');
  b.sea.again();
  pass(12, a, b);
  const afloat = sim =>
      sim.ships
        .filter(s => s.alive)
        .map(s => s.id)
        .sort()
        .join(),
    agree = () => [a, b].every(q => afloat(q.sea.sim) === afloat(room.sim));
  let ticks = 0;
  while (!agree() && ticks++ < 20) pass(0.05, a, b); // a message may be on its way
  assert.ok(agree());
  assert.ok(b.sea.sim.player.alive);
  a.sea.close();
  b.sea.close();
});

test('a line that went dead is noticed', async () => {
  const { sail, pass } = harbor(),
    a = await sail('ada');
  pass(1, a);
  a.sea.told -= 8000;
  a.sea.step(0.05);
  assert.equal(a.got('lost').length, 1);
  await new Promise(done => setTimeout(done, 260));
  assert.equal(a.got('back').length, 1);
  assert.ok(a.sea.sim.player.alive);
  a.sea.close();
});

test('everyone counts the same arms cut off the kraken', async () => {
  const { room, sail, pass } = harbor(),
    a = await sail('ada'),
    K = room.sim.kraken;
  room.sim.wakeKraken();
  pass(13, a);
  assert.equal(K.state, 'awake');
  for (let n = 1; n < 4; n++) {
    let arm;
    for (let i = 0; i < 40 && !arm; i++) {
      pass(0.25, a);
      arm = K.arms.find(q => room.sim.canHitArm(q));
    }
    room.sim.hurtArm(arm, 1e6, null);
    pass(3, a); // a page far away never sees the arm, but still has to know
    assert.ok(K.cut >= n); // a bot may have cut one off as well
    assert.equal(a.sea.sim.kraken.cut, K.cut);
  }
  a.sea.close();
});
