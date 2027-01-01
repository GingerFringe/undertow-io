// Signing in with Google. Google's own page asks who someone is and sends them back with a signed note (an "ID token").
// We only ask for the number of the account: no name, no email address, no picture.
// It needs GOOGLE_ID, the public "client ID" of the game at Google (see README.md). There is no secret.
const KEYS = 'https://www.googleapis.com/oauth2/v3/certs',
  FROM = ['https://accounts.google.com', 'accounts.google.com'],
  SKEW = 60, // seconds two clocks may be apart
  CALM = 60e3; // ask for new keys at most this often

export const openDoor = env => (env?.GOOGLE_ID ? new Door(env.GOOGLE_ID) : null);

const bytes = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)),
  read = part => JSON.parse(new TextDecoder().decode(bytes(part)));

export class Door {
  constructor(client, ask = (...a) => fetch(...a)) {
    Object.assign(this, { client, ask, keys: [], until: 0, asked: -CALM });
  }

  /** Google changes its keys every few weeks, and says how long the current ones are good. */
  async key(kid, now) {
    const find = () => this.keys.find(k => k.kid === kid && k.kty === 'RSA');
    if ((now > this.until || !find()) && now - this.asked >= CALM) {
      this.asked = now;
      const res = await this.ask(KEYS);
      if (!res.ok) throw new Error(`Google said ${res.status}`);
      this.keys = (await res.json()).keys;
      this.until = now + (+/max-age=(\d+)/.exec(res.headers.get('cache-control'))?.[1] || 0) * 1000;
    }
    return find();
  }

  /** The number of the Google account that a note is about, or null if anything about the note is off. */
  async who(note, nonce, now) {
    const parts = String(note).split('.');
    if (parts.length !== 3 || !parts.every(p => /^[\w-]+$/.test(p))) return null;
    let head, says;
    try {
      head = read(parts[0]);
      says = read(parts[1]);
    } catch {
      return null;
    }
    // Cheap questions first. The nonce ties the note to the device that asked for it, so nobody can use someone else's.
    const s = now / 1000;
    if (head?.alg !== 'RS256' || !FROM.includes(says?.iss) || says.aud !== this.client || says.nonce !== nonce)
      return null;
    if (
      !(says.exp > s - SKEW) ||
      !(says.iat < s + SKEW) ||
      typeof says.sub !== 'string' ||
      !/^[\x21-\x7e]{1,255}$/.test(says.sub)
    )
      return null;
    const jwk = await this.key(head.kid, now);
    if (!jwk) return null;
    const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      { kty, n, e } = jwk,
      key = await crypto.subtle.importKey('jwk', { kty, n, e }, RSA, false, ['verify']),
      good = await crypto.subtle.verify(RSA, key, bytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    return good ? says.sub : null;
  }
}
