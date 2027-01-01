// The shop: closed without keys, paid out exactly once, and deaf to anyone who is not Stripe.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Harbor } from '../server/harbor.js';
import { Till, openTill } from '../server/till.js';
import { answer } from '../server/web.js';
import { NO_ADS, PACKS, inDollars } from '../shared/shop.js';
import { ITEM, SKIN, nextSkin, ownsSkin } from '../shared/skins.js';

const HOOK = 'whsec_test',
  token = n => String(n).padStart(20, 'A'),
  clock = { now: 1.8e12 };

function shop({ key = 'sk_live_x', open = true, owner } = {}) {
  const db = new DatabaseSync(':memory:'),
    asked = [],
    ask = async (url, o) => {
      asked.push({ url, ...o, form: new URLSearchParams(String(o.body)) });
      return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_1' });
    },
    harbor = new Harbor(
      (q, ...a) => db.prepare(q).all(...a),
      () => clock.now,
      owner,
      open ? new Till(key, HOOK, ask) : null,
    );
  return { harbor, asked };
}
const sign = (raw, { at = clock.now / 1000, key = HOOK } = {}) =>
  `t=${Math.round(at)},v1=${createHmac('sha256', key)
    .update(`${Math.round(at)}.${raw}`)
    .digest('hex')}`;
const note = (type, object, livemode = true) => JSON.stringify({ id: 'evt', type, livemode, data: { object } });
const bought = (captain, more) =>
  note('checkout.session.completed', {
    id: 'cs_1',
    client_reference_id: captain,
    metadata: { pack: 'pouch' },
    payment_status: 'paid',
    payment_intent: 'pi_1',
    ...more,
  });

test('without payment keys there is no shop', async () => {
  for (const env of [undefined, {}, { STRIPE_KEY: 'a' }, { STRIPE_HOOK: 'b' }, { STRIPE_KEY: '', STRIPE_HOOK: '' }])
    assert.equal(openTill(env), null);
  const { harbor } = shop({ open: false }),
    id = await harbor.idFor(token(1));
  assert.equal((await harbor.me(token(1))).shop, false);
  assert.deepEqual(await harbor.api('pay', { token: token(1), pack: 'pouch', site: 'https://x' }), { error: 'closed' });
  assert.deepEqual(await harbor.api('quiet', { token: token(1) }), { error: 'closed' });
  const raw = bought(id);
  assert.deepEqual(await harbor.paid(raw, sign(raw)), { error: 'bad' });
  harbor.credit(id, 5000); // even with rubies in the purse
  assert.deepEqual(await harbor.wear(token(1), 'dragon', true), { error: 'coins' });
});

test('paying opens a page at Stripe with the price from our own list', async () => {
  const { harbor, asked } = shop(),
    got = await harbor.api('pay', {
      token: token(1),
      pack: 'chest',
      site: 'https://undertowio.com',
      cents: 1,
      credits: 9e9,
    });
  assert.deepEqual(got, { url: 'https://checkout.stripe.com/c/pay/cs_1' });
  const [{ url, headers, form }] = asked;
  assert.equal(url, 'https://api.stripe.com/v1/checkout/sessions');
  assert.equal(headers.authorization, 'Bearer sk_live_x');
  assert.equal(form.get('line_items[0][price_data][unit_amount]'), '999');
  assert.equal(form.get('client_reference_id'), await harbor.idFor(token(1)));
  assert.equal(form.get('success_url'), 'https://undertowio.com/?paid=yes');
  assert.ok(!String(form).includes(token(1))); // the private code never leaves
  for (const pack of ['nope', '__proto__', 'constructor', null, 7, undefined])
    assert.deepEqual(await harbor.api('pay', { token: token(1), pack }), { error: 'bad' });
  assert.deepEqual(await harbor.api('pay', { token: 'x', pack: 'chest' }), { error: 'bad' });
  assert.equal(asked.length, 1);
  assert.equal((await harbor.me(token(1))).credits, 0);
});

test('a payment pays out once, however often Stripe says so', async () => {
  const { harbor } = shop(),
    id = await harbor.idFor(token(1)),
    raw = bought(id),
    purse = async () => (await harbor.me(token(1))).credits;
  for (let i = 0; i < 3; i++) assert.deepEqual(await harbor.paid(raw, sign(raw)), { ok: true });
  assert.equal(await purse(), 550);
  const again = bought(id, { id: 'cs_2', payment_intent: 'pi_2' });
  await harbor.paid(again, sign(again));
  assert.equal(await purse(), 1100);
  const waiting = bought(id, { id: 'cs_3', payment_intent: 'pi_3', payment_status: 'unpaid' });
  await harbor.paid(waiting, sign(waiting)); // a bank transfer that has not arrived yet
  assert.equal(await purse(), 1100);
  const arrived = note('checkout.session.async_payment_succeeded', {
    ...JSON.parse(waiting).data.object,
    payment_status: 'paid',
  });
  await harbor.paid(arrived, sign(arrived));
  assert.equal(await purse(), 1650);
});

test('nobody but Stripe can hand out rubies', async () => {
  const { harbor } = shop(),
    id = await harbor.idFor(token(1)),
    raw = bought(id),
    good = sign(raw);
  for (const s of [
    undefined,
    null,
    '',
    'nonsense',
    't=,v1=',
    good.replace(/v1=.*/, 'v1=' + '0'.repeat(64)),
    good.replace('v1=', 'v0='),
    sign(raw, { key: 'guess' }),
    sign(raw, { at: clock.now / 1000 - 3600 }), // an old one, sent again
    sign(raw, { at: clock.now / 1000 + 3600 }),
    sign(raw + ' '),
  ])
    assert.deepEqual(await harbor.paid(raw, s), { error: 'bad' }, String(s));
  const play = bought(id).replace('"livemode":true', '"livemode":false');
  assert.deepEqual(await harbor.paid(play, sign(play)), { error: 'bad' });
  assert.equal((await harbor.me(token(1))).credits, 0);
  // Through the front door too
  const post = (path, body, headers = {}) =>
    answer(new Request('https://undertowio.com/api/' + path, { method: 'POST', body, headers }), harbor, 'shop-test');
  assert.equal((await post('paid', raw)).status, 400);
  assert.equal((await post('paid', raw, { 'stripe-signature': good })).status, 200);
  assert.equal((await harbor.me(token(1))).credits, 550);
  assert.equal((await answer(new Request('https://undertowio.com/api/paid'), harbor, 'shop-test')).status, 400);
});

test('money that goes back takes its rubies along', async () => {
  const { harbor } = shop(),
    id = await harbor.idFor(token(1)),
    purse = async () => (await harbor.me(token(1))).credits,
    tell = async (type, object) => {
      const raw = note(type, object);
      assert.deepEqual(await harbor.paid(raw, sign(raw)), { ok: true });
    },
    raw = bought(id);
  await harbor.paid(raw, sign(raw));
  await harbor.wear(token(1), 'phoenix', true);
  assert.equal(await purse(), 100);
  await tell('charge.refunded', { payment_intent: 'pi_1', refunded: false }); // only a part of it
  await tell('charge.refunded', { payment_intent: 'pi_unknown', refunded: true });
  await tell('charge.refunded', { payment_intent: null, refunded: true });
  assert.equal(await purse(), 100);
  await tell('charge.dispute.created', { payment_intent: 'pi_1' });
  assert.equal(await purse(), -450);
  await tell('charge.dispute.closed', { payment_intent: 'pi_1', status: 'won' });
  assert.equal(await purse(), 100);
  for (let i = 0; i < 2; i++) await tell('charge.refunded', { payment_intent: 'pi_1', refunded: true });
  assert.equal(await purse(), -450);
  assert.deepEqual(await harbor.wear(token(1), 'thunder', true), { error: 'coins' });
});

test('rubies buy skins, coins cannot, and the prices make sense', async () => {
  const { harbor } = shop(),
    id = await harbor.idFor(token(1)),
    dear = Object.values(ITEM).filter(s => s.cost);
  assert.equal(dear.length, 12); // eight skins, two trails, two sinking effects
  for (const s of dear)
    assert.ok(!s.price && !s.earn && s.cost <= PACKS.at(-1).credits && !ownsSkin({ skins: [], stats: {} }, s.id));
  const p = harbor.load(id);
  p.coins = 1e6;
  harbor.save(id, p);
  assert.deepEqual(await harbor.wear(token(1), 'galaxy', true), { error: 'coins' });
  harbor.credit(id, 500);
  const me = await harbor.wear(token(1), 'galaxy', true);
  assert.deepEqual([me.skin, me.credits, me.coins], ['galaxy', 500 - SKIN.galaxy.cost, 1e6]);
  assert.equal((await harbor.wear(token(1), 'galaxy', true)).credits, me.credits); // wearing it again is free
  assert.ok(nextSkin(me).price > 0);
  assert.equal(inDollars(200), '$1.99');
  if (!NO_ADS.ready) assert.deepEqual(await harbor.api('quiet', { token: token(1) }), { error: 'closed' });
  const each = PACKS.map(q => q.cents / q.credits);
  assert.ok(each[0] > each[1] && each[1] > each[2]); // more for more
});

test('the owner can try the shop before it opens, and see what was sold', async () => {
  const owner = await shop().harbor.idFor(token(9)),
    closed = shop({ open: false, owner }).harbor,
    { harbor } = shop({ owner });
  assert.equal((await closed.me(token(9))).shop, true);
  assert.equal((await closed.api('pay', { token: token(9), pack: 'handful' })).me.credits, 200);
  const raw = bought(await harbor.idFor(token(1)));
  await harbor.paid(raw, sign(raw));
  const { orders } = await harbor.api('owner', { key: token(9), do: 'orders' });
  assert.deepEqual([orders.length, orders[0].credits, orders[0].state], [1, 550, 'paid']);
  assert.deepEqual(await harbor.api('owner', { key: token(1), do: 'orders' }), { error: 'locked' });
  await harbor.forget(token(1));
  assert.equal((await harbor.api('owner', { key: token(9), do: 'orders' })).orders[0].name, null);
});
