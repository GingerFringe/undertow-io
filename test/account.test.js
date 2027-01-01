// Signing in with Google: only real notes count, nothing anyone had gets lost, and nobody gets into someone else's captain.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Door, openDoor } from '../server/door.js';
import { Harbor } from '../server/harbor.js';
import { SIGN_IN_COINS, nonceFor } from '../shared/account.js';
import { SKINS, ownsSkin } from '../shared/skins.js';

const CLIENT = '123-abc.apps.googleusercontent.com',
  RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
  token = n => String(n).padStart(20, 'A'),
  clock = { now: 1.8e12 },
  b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url'),
  pairs = await Promise.all([0, 1].map(() => crypto.subtle.generateKey(RSA, true, ['sign', 'verify']))),
  keys = await Promise.all(
    pairs.map(async (p, i) => ({ ...(await crypto.subtle.exportKey('jwk', p.publicKey)), kid: 'k' + i, use: 'sig' })),
  );

/** A note like Google's. */
async function note(n, sub, { says = {}, head = {}, pair = 0, signature } = {}) {
  const s = Math.floor(clock.now / 1000),
    text = [
      b64({ alg: 'RS256', kid: 'k' + pair, typ: 'JWT', ...head }),
      b64({
        iss: 'https://accounts.google.com',
        aud: CLIENT,
        azp: CLIENT,
        sub,
        nonce: await nonceFor(token(n)),
        iat: s,
        exp: s + 3600,
        ...says,
      }),
    ].join('.'),
    sign = await crypto.subtle.sign(RSA, pairs[pair].privateKey, new TextEncoder().encode(text));
  return `${text}.${signature ?? Buffer.from(sign).toString('base64url')}`;
}

function start({ owner, open = true } = {}) {
  const db = new DatabaseSync(':memory:'),
    google = { asked: 0, keys: [keys[0]] },
    ask = async () => {
      google.asked++;
      return Response.json({ keys: google.keys }, { headers: { 'cache-control': 'public, max-age=20000' } });
    },
    sql = (q, ...a) => db.prepare(q).all(...a),
    harbor = new Harbor(sql, () => clock.now, owner, null, open ? new Door(CLIENT, ask) : null);
  return {
    harbor,
    google,
    sql,
    signIn: async (n, sub, o) => harbor.api('signin', { token: token(n), note: await note(n, sub, o) }),
  };
}
const voyage = more => ({
  ...{ mode: 'ffa', name: 'Ann', total: 900, gold: 900, people: 1, bots: 2, arms: 0, relics: 0, pearls: 0, breaks: 3 },
  ...{ level: 12, kind: 'brig', sailed: ['rowboat', 'brig'], seconds: 300, place: 0, field: 0, rivals: 0 },
  ...more,
});

test('without a client ID nobody can sign in, and no page offers it', async () => {
  for (const env of [undefined, {}, { GOOGLE_ID: '' }]) assert.equal(openDoor(env), null);
  const { harbor, signIn } = start({ open: false });
  assert.equal((await harbor.me(token(1))).google, '');
  assert.deepEqual(await signIn(1, '1'), { error: 'closed' });
});

test('the first time, the captain stays the same and gets coins and a skin', async () => {
  const { harbor, signIn } = start(),
    id = await harbor.idFor(token(1));
  harbor.finish(id, voyage());
  const before = await harbor.me(token(1)),
    me = await signIn(1, '77');
  assert.equal(before.google, CLIENT);
  assert.equal(me.how, 'first');
  assert.equal(me.coins, before.coins + SIGN_IN_COINS);
  assert.equal(me.best, 900);
  assert.equal(await harbor.idFor(token(1)), id);
  const gift = SKINS.find(s => s.earn === 'signed');
  assert.ok(!ownsSkin(before, gift.id) && ownsSkin(me, gift.id));
  // Once is once.
  const again = await signIn(1, '77');
  assert.deepEqual([again.how, again.coins], ['back', me.coins]);
});

test('another device gets the same captain, until it signs out', async () => {
  const { harbor, signIn } = start();
  harbor.finish(await harbor.idFor(token(1)), voyage());
  const first = await signIn(1, '77'),
    other = await signIn(2, '77');
  assert.deepEqual([other.how, other.coins, other.best, other.name], ['back', first.coins, 900, 'Ann']);
  harbor.finish(await harbor.idFor(token(2)), voyage({ total: 5000, gold: 5000 }));
  assert.equal((await harbor.me(token(1))).best, 5000);
  assert.equal(harbor.best10().top.length, 1);
  assert.deepEqual(await harbor.api('signout', { token: token(2) }), { gone: true });
  const alone = await harbor.me(token(2));
  assert.deepEqual([alone.best, alone.coins, alone.known], [0, 0, false]);
  assert.equal((await harbor.me(token(1))).best, 5000);
});

test('what a guest earned comes along, and is not there twice', async () => {
  const { harbor, signIn, sql } = start();
  harbor.finish(await harbor.idFor(token(1)), voyage());
  await signIn(1, '77');
  const guest = await harbor.idFor(token(2));
  harbor.finish(guest, voyage({ name: 'Bob', total: 7000, gold: 7000, sailed: ['rowboat', 'galleon'] }));
  harbor.credit(guest, 550);
  await harbor.api('dare', { token: token(2) });
  const a = await harbor.me(token(1)),
    b = await harbor.me(token(2)),
    me = await signIn(2, '77');
  assert.equal(me.how, 'joined');
  assert.deepEqual([me.coins, me.credits, me.best], [a.coins + b.coins, 550, 7000]);
  assert.deepEqual([...me.sailed].sort(), ['brig', 'galleon']);
  assert.equal(me.stats.gold, 7000); // the most of both, not the sum
  assert.equal(me.name, 'Ann');
  assert.deepEqual(
    harbor.best10().top.map(r => r.gold),
    [7000],
  );
  assert.deepEqual(
    harbor.best10().week.map(r => r.gold),
    [7000],
  );
  assert.equal(sql('SELECT * FROM captains').length, 1);
  const captain = await harbor.idFor(token(1));
  assert.deepEqual(
    sql('SELECT captain FROM dares').map(d => d.captain),
    [captain],
  );
  // A voyage or a payment that was still on its way finds them, too.
  harbor.finish(guest, voyage({ name: 'Bob', total: 9000, gold: 9000 }));
  harbor.deliver({ id: 'cs_1', client_reference_id: guest, metadata: { pack: 'handful' }, payment_intent: 'pi' });
  const now = await harbor.me(token(1));
  assert.deepEqual([now.best, now.credits], [9000, 750]);
  assert.equal(sql('SELECT * FROM captains').length, 1);
});

test('nobody collects coins by signing in with one new captain after another', async () => {
  const { harbor, signIn } = start();
  await signIn(1, '77');
  for (let n = 2; n < 12; n++) {
    const id = await harbor.idFor(token(n)),
      p = harbor.load(id);
    p.coins = 100;
    harbor.save(id, p);
    await signIn(n, '77');
  }
  assert.equal((await harbor.me(token(1))).coins, SIGN_IN_COINS + 500);
});

test('two accounts on one device stay apart', async () => {
  const { harbor, signIn } = start();
  harbor.finish(await harbor.idFor(token(1)), voyage());
  const ann = await signIn(1, '77'),
    bob = await signIn(1, '88');
  assert.deepEqual([bob.how, bob.coins, bob.best], ['first', SIGN_IN_COINS, 0]);
  const back = await signIn(1, '77');
  assert.deepEqual([back.how, back.coins, back.best], ['back', ann.coins, 900]);
  assert.equal((await signIn(2, '88')).best, 0);
});

test('only a note from Google, for this game, for this device and from just now counts', async () => {
  const { harbor, google, signIn } = start(),
    s = clock.now / 1000,
    bad = [
      { says: { aud: 'someone-else' } },
      { says: { aud: [CLIENT] } },
      { says: { iss: 'https://evil.example' } },
      { says: { nonce: undefined } },
      { says: { nonce: await nonceFor(token(2)) } }, // somebody else's note
      { says: { exp: s - 120 } },
      { says: { exp: undefined } },
      { says: { iat: s + 600 } },
      { says: { sub: '' } },
      { says: { sub: 5 } },
      { says: { sub: undefined } },
      { head: { alg: 'none' }, signature: 'AA' },
      { head: { alg: 'HS256' } },
      { head: { kid: 'k9' } },
      { pair: 1, head: { kid: 'k0' } }, // signed by someone else
      { signature: 'AAAA' },
      { signature: '' },
    ];
  for (const o of bad) assert.deepEqual(await signIn(1, '77', o), { error: 'refused' }, JSON.stringify(o));
  for (const text of [undefined, null, 5, '', 'a.b', 'a.b.c', '..', `${b64('null')}.${b64('null')}.AA`, 'é.é.é'])
    assert.deepEqual(await harbor.api('signin', { token: token(1), note: text }), { error: 'refused' });
  assert.deepEqual(await harbor.api('signin', { token: 'x', note: await note(1, '77') }), { error: 'badcode' });
  const good = (await note(1, '77')).split('.'),
    swapped = [good[0], (await note(1, '78')).split('.')[1], good[2]].join('.');
  assert.deepEqual(await harbor.api('signin', { token: token(1), note: swapped }), { error: 'refused' });
  assert.equal((await harbor.me(token(1))).known, false);
  assert.ok(google.asked <= 2);
});

test('when Google changes its keys, the new ones are found without asking all the time', async () => {
  const { google, signIn } = start();
  await signIn(1, '77');
  await signIn(2, '77');
  assert.equal(google.asked, 1);
  google.keys = [keys[1]];
  clock.now += 120e3;
  assert.equal((await signIn(3, '77', { pair: 1 })).how, 'back');
  for (let i = 0; i < 5; i++) await signIn(3, '77', { head: { kid: 'made up' } });
  assert.equal(google.asked, 2);
});

test('erasing a captain forgets the account and every device', async () => {
  const { harbor, signIn, sql } = start();
  harbor.finish(await harbor.idFor(token(1)), voyage());
  await signIn(1, '77');
  await signIn(2, '77');
  assert.deepEqual(await harbor.api('forget', { token: token(2) }), { gone: true });
  for (const list of ['captains', 'accounts', 'devices', 'weeks']) assert.equal(sql(`SELECT * FROM ${list}`).length, 0);
  assert.equal((await harbor.me(token(1))).known, false);
  assert.equal((await signIn(1, '77')).how, 'first');
});

test('the owner key stays what it is', async () => {
  const owner = await start().harbor.deviceOf(token(9)),
    { harbor, signIn } = start({ owner });
  assert.deepEqual(await signIn(9, '77'), { error: 'owner' });
  await signIn(1, '77');
  for (const path of ['stats', 'owner'])
    assert.deepEqual(await harbor.api(path, { key: token(1), do: 'list' }), { error: 'locked' });
  assert.ok((await harbor.me(token(9))).dev);
});
