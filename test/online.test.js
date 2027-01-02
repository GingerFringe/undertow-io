// The browser's side of an online sea, talking to a real room without any network in between.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OnlineSea } from '../client/sea/online.js';
import { Reader, Writer, cargoByte, cargoKind } from '../shared/protocol.js';
import { DUCK, HULK, LOOT } from '../shared/rules.js';
import { Room } from '../server/room.js';
import { connect } from '../server/web.js';

const later = () => new Promise(done => setTimeout(done, 5));

/** A room, and browsers that reach it through sockets made of memory. */
function harbor(mode = 'ffa') {
  const counted = [],
    paid = [],
    quay = {
      enter: async (id, name) => ({ id, name, skin: '', ...(name === 'fay' && { trail: 'fire', boom: 'jolly' }) }),
      finish: async id => (paid.push(id), { coins: 1 }),
      takeWheel: async (...who) => void counted.push(who),
      tide: async () => [],
      report() {},
    },
    clock = { now: 1e9 },
    room = new Room({ code: 'BCDFG', mode, secret: false, harbor: quay, now: () => clock.now });
  globalThis.WebSocket = class {
    readyState = 0;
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
      queueMicrotask(() => {
        this.readyState = 1;
        this.onopen?.();
      });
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
  const sail = async (id, line, more) => {
    const log = [],
      on =
        name =>
        (...a) =>
          log.push([name, ...a]),
      sea = new OnlineSea(
        '',
        { token: id, name: id, ...more },
        {
          ...Object.fromEntries(['sea', 'deal', 'over', 'coins', 'no', 'lost', 'back', 'watch'].map(k => [k, on(k)])),
        },
        line,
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
  return { room, sail, pass, counted, paid };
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

test('your ship has its place from the very first picture', async () => {
  const { room, sail, pass } = harbor(),
    a = await sail('ada'),
    near = () => {
      const [me, real] = [a.sea.sim.player, room.seats[0].ship];
      return Math.hypot(me.x - real.x, me.z - real.z) < 1 && Math.abs(me.h - real.h) < 0.01;
    };
  assert.equal(a.got('sea').length, 1);
  assert.ok(near(), 'on arrival');
  pass(2, a);
  room.sim.sink(room.seats[0].ship, 'guns');
  pass(6, a);
  await later();
  a.sea.again();
  assert.equal(a.got('sea').length, 2);
  assert.ok(near(), 'with the next ship');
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

test('others see your trail, and your sinking effect when you sink them', async () => {
  const { room, sail, pass } = harbor(),
    a = await sail('ada'),
    f = await sail('fay');
  pass(1, a, f);
  const fay = a.sea.sim.ships.find(s => s.name === 'fay'),
    ada = f.sea.sim.ships.find(s => s.name === 'ada');
  assert.deepEqual([fay.trail, fay.boom, f.sea.sim.player.trail], ['fire', 'jolly', 'fire']);
  assert.ok(!ada.trail && !ada.boom);
  for (const q of [a, f]) q.sea.sim.events.length = 0;
  Object.assign(room.seats[0].ship, { lastBy: room.seats[1].ship, lastT: room.sim.t });
  room.sim.sink(room.seats[0].ship, 'guns');
  pass(0.2, a, f);
  for (const q of [a, f]) assert.equal(q.sea.sim.events.find(e => e.t === 'sink').by.boom, 'jolly');
  for (const q of [a, f]) q.sea.close();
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

test('shots point the same way on both sides, whatever the ship is facing', () => {
  const w = new Writer();
  for (let a = -6; a <= 6; a += 0.25) w.angle(a);
  const r = new Reader(w.done().buffer);
  for (let a = -6; a <= 6; a += 0.25) {
    const b = r.angle();
    assert.ok(Math.abs(Math.sin(a) - Math.sin(b)) < 0.001 && Math.abs(Math.cos(a) - Math.cos(b)) < 0.001, `${a}: ${b}`);
  }
});

test('your guns keep time with the server, and damage comes with a cannonball', async () => {
  const { room, sail, pass } = harbor(),
    { sea } = await sail('Ada'),
    { ship } = room.seats[0],
    foe = room.sim.ships.find(s => s.bot && !s.npc);
  let bare = 0,
    hits = 0;
  Object.assign(ship, { x: 420, z: 0, shield: 0 });
  pass(1, { sea });
  const { strike, land } = sea.sim;
  let ball = false;
  sea.sim.land = function (b) {
    ball = true;
    const gone = land.call(this, b);
    ball = false;
    return gone;
  };
  sea.sim.strike = function (word) {
    if (word.by === this.player) {
      hits++;
      if (!ball) bare++;
    }
    strike.call(this, word);
  };
  sea.steer({ steer: 0, boost: false, brake: false, fire: true });
  for (let i = 0; i < 4000 && hits < 60; i++) {
    // Side by side, for as long as it takes.
    ship.hp = ship.maxHp = foe.hp = foe.maxHp = 1e5;
    foe.shield = ship.shield = 0;
    Object.assign(foe, { x: ship.x + Math.cos(ship.h) * 35, z: ship.z - Math.sin(ship.h) * 35, h: ship.h, port: null });
    if (Math.abs(Math.hypot(ship.x, ship.z) - 450) > 150) Object.assign(ship, { x: 420, z: 0 }); // open water
    pass(0.05, { sea });
    if (i % 20 === 19) {
      const mine = sea.sim.player.mounts;
      ship.mounts.forEach((m, k) => {
        const reload = m.m.reload * ship.reloadK,
          off = Math.abs(m.t - mine[k].t);
        if (m.t > 0.2 && mine[k].t > 0.2) assert.ok(Math.min(off, reload - off) < 0.2, `gun ${k} is ${off} s off`);
      });
    }
  }
  assert.equal(hits, 60);
  assert.ok(bare <= hits * 0.15, `${bare} of ${hits} hits had no ball`);
});

test('pages from before the shots kept time are not sent what they cannot read', async () => {
  const { room, sail, pass } = harbor(),
    { sea } = await sail('Ada'),
    seat = room.seats[0];
  assert.equal(seat.exact, true);
  seat.exact = false;
  room.radio.fired = room.radio.struck = () => assert.fail('an old page was sent something new');
  sea.binary = () => {}; // this page is a new one, and would misread what an old page is sent
  Object.assign(seat.ship, { x: 420, z: 0 });
  sea.steer({ steer: 0, boost: false, brake: false, fire: true });
  pass(20);
});

test("the duck floats in everyone's sea, and older pages see a hulk in its place", async () => {
  for (let k = 0; k < LOOT.length; k++) for (const still of [0, 3]) assert.equal(cargoKind(cargoByte({ k, still })), k);
  assert.equal(cargoByte({ k: DUCK, still: 0 }) & 15, HULK);

  const { room, sail, pass } = harbor(),
    ada = await sail('Ada'),
    { sea } = ada,
    duck = list => list.find(l => l.k === DUCK && !(l.wait > 0) && !l.dead),
    real = duck(room.sim.loot);
  assert.equal(duck(sea.sim.loot)?.id, real.id);
  pass(4, ada);
  assert.ok(Math.hypot(duck(sea.sim.loot).x - real.x, duck(sea.sim.loot).z - real.z) < 3);

  const heard = [],
    { ev } = sea.sim;
  sea.sim.ev = function (t, e) {
    if (t === 'break') heard.push(e.k);
    return ev.call(this, t, e);
  };
  Object.assign(room.seats[0].ship, { x: real.x + 30, z: real.z });
  room.sim.hurtLoot(real, real.maxHp, null);
  pass(1, ada);
  assert.deepEqual(
    heard.filter(k => k === DUCK),
    [DUCK],
  );
  assert.equal(duck(sea.sim.loot), undefined);
});

test('a line from before the game has loaded is used, unless it broke meanwhile', async () => {
  const { room, sail } = harbor(),
    open = new WebSocket(),
    broken = new WebSocket();
  await later();
  const ada = await sail('Ada', open);
  assert.equal(ada.sea.ws, open);
  broken.close();
  const bob = await sail('Bob', broken);
  assert.notEqual(bob.sea.ws, broken);
  for (const { got, sea } of [ada, bob]) {
    assert.equal(got('sea').length, 1);
    assert.equal(got('lost').length, 0);
    assert.ok(sea.sim.player);
  }
  assert.equal(room.seats.length, 2);
});

test('whoever a link brings straight to sea counts once they take the wheel', async () => {
  const { room, sail, pass, counted, paid } = harbor(),
    a = await sail('ada', undefined, { looking: true, from: 'tiktok' }),
    b = await sail('bob', undefined, { looking: true });
  const still = { steer: 0, boost: false, brake: false, fire: true };
  for (const q of [a, b]) q.sea.steer(still); // on phones the cannons fire by themselves
  pass(2, a, b);
  assert.deepEqual(counted, []);
  a.sea.lastSent = 0;
  a.sea.steer({ ...still, steer: 0.5 });
  pass(1, a, b);
  await later();
  assert.deepEqual(counted, [['ada', 'ada', 'tiktok']]);
  pass(62, a, b); // the other one never touches anything, so somebody else may have the place
  assert.deepEqual(b.got('no'), [['no', 'idle']]);
  assert.equal(a.got('no').length, 0);
  assert.equal(paid.length, 0);
  a.sea.close();
  await later();
  assert.deepEqual(paid, ['ada']); // looking on was no voyage
  assert.equal(room.seats.length, 0);
});
