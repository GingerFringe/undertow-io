// Takes payments with Stripe. Players pay on Stripe's own page, so no card number ever comes near this server.
// Stripe is the seller on paper too ("Managed Payments"): it works out taxes, sends receipts and handles disputes.
// It needs two secrets, kept in the host's settings and never in this code:
//   STRIPE_KEY   the secret key, to open a payment page
//   STRIPE_HOOK  the signing secret of the webhook at /api/paid, to know that a message really comes from Stripe
const API = 'https://api.stripe.com/v1/checkout/sessions',
  VERSION = '2026-12-16.endive',
  TAX_CODE = 'txcd_10201003', // video games, streamed, not a subscription
  PATIENCE = 300; // seconds a signed message stays good

export const openTill = env => (env?.STRIPE_KEY && env.STRIPE_HOOK ? new Till(env.STRIPE_KEY, env.STRIPE_HOOK) : null);

export class Till {
  constructor(key, hook, ask = (...a) => fetch(...a)) {
    Object.assign(this, { key, hook, ask });
    this.live = key.includes('_live_');
  }

  /** Open a payment page for one pack. Returns its address. */
  async start(captain, pack, site) {
    const form = new URLSearchParams({
      mode: 'payment',
      'managed_payments[enabled]': 'true',
      client_reference_id: captain,
      'metadata[pack]': pack.id,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(pack.cents),
      'line_items[0][price_data][product_data][name]': `${pack.credits.toLocaleString('en-US')} rubies for Undertow.io`,
      'line_items[0][price_data][product_data][tax_code]': TAX_CODE,
      success_url: `${site}/?paid=yes`,
      cancel_url: `${site}/?paid=no`,
    });
    const res = await this.ask(API, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.key}`, 'stripe-version': VERSION },
        body: form,
      }),
      got = await res.json();
    if (!res.ok || !got.url?.startsWith('https://'))
      throw new Error(`Stripe said ${res.status}: ${got.error?.message}`);
    return got.url;
  }

  /** Read a message from Stripe, or return null if anything about it is off. See docs.stripe.com/webhooks/signature. */
  async read(raw, signature, now) {
    const parts = String(signature)
        .split(',')
        .map(q => q.split('=')),
      time = parts.find(q => q[0] === 't')?.[1];
    if (!/^\d{1,12}$/.test(time) || Math.abs(now / 1000 - time) > PATIENCE) return null;
    const bytes = new TextEncoder(),
      key = await crypto.subtle.importKey('raw', bytes.encode(this.hook), { name: 'HMAC', hash: 'SHA-256' }, false, [
        'verify',
      ]),
      signed = bytes.encode(`${time}.${raw}`);
    let good = false;
    for (const [k, v] of parts.slice(0, 10))
      if (k === 'v1' && /^[0-9a-f]{64}$/.test(v))
        good ||= await crypto.subtle.verify(
          'HMAC',
          key,
          Uint8Array.from(v.match(/../g), h => parseInt(h, 16)),
          signed,
        );
    if (!good) return null;
    const event = JSON.parse(raw);
    return event.livemode === this.live ? event : null; // play money never buys real things
  }
}
