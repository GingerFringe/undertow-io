// Who you are. There is no sign-up: this device makes up a private code once, and the server keeps your coins
// under a fingerprint of it. Typing the same code on another device brings everything along.
import { pick } from '../shared/math.js';
import { goalsFor } from '../shared/rewards.js';
import { COLORS } from '../shared/rules.js';
import { load, save } from './store.js';
import { SERVER } from './where.js';

const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', // no I, L, O or U: too easy to misread
  LENGTH = 20;
const blank = {
  coins: 0,
  best: 0,
  fame: 0,
  skin: '',
  trail: '',
  boom: '',
  skins: [],
  stats: {},
  goals: null,
  stamps: { n: 0, day: 0 },
  sailed: [],
};

const newToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(LENGTH)), b => LETTERS[b % LETTERS.length]).join('');
/** What someone typed, made into a code. Null when it cannot be one. */
function readToken(raw) {
  const t = raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return t.length === LENGTH ? t : null;
}

export class Profile {
  constructor() {
    this.token = load('token', '') || newToken();
    save('token', this.token);
    this.name = load('name', '');
    this.color = load('color', '') || pick(COLORS.slice(0, 6));
    if (!COLORS.includes(this.color)) this.color = COLORS[0];
    this.me = { ...blank };
    this.top = null; // { top, week, online } once the server answered
    this.reachable = null; // null until we know
    this.linked = null; // the challenge from a friend's link, until you set sail
  }

  /** The score of a friend that you are out to beat: { name, gold, kind, back }. back: they beat yours. */
  get rival() {
    return this.linked || this.me.rival || null;
  }

  setName(name) {
    save('name', (this.name = name.trim()));
  }
  setColor(color) {
    save('color', (this.color = color));
  }
  get captain() {
    return this.name || 'Captain';
  }
  /** The private code in readable groups. */
  get code() {
    return this.token.match(/.{5}/g).join('-');
  }
  get goals() {
    return this.me.goals ? goalsFor(this.me.goals.day).map((g, i) => ({ ...g, got: this.me.goals.got[i] })) : [];
  }

  /** Ask the server. A dropped connection gets a second try. Throws when it cannot be reached. */
  async ask(path, body) {
    const send = () =>
        fetch(new URL('api/' + path, SERVER), {
          method: body ? 'POST' : 'GET',
          body: body && JSON.stringify(body),
          signal: AbortSignal.timeout(9000),
        }),
      res = await send().catch(async err => {
        if (err.name === 'TimeoutError') throw err;
        await new Promise(done => setTimeout(done, 900));
        return send();
      });
    if (!res.headers.get('content-type')?.includes('json')) throw new Error('No game server here');
    return res.json();
  }

  async refresh() {
    const dare = load('dare', '');
    try {
      const [me, top, linked] = await Promise.all([
        this.ask('me', { token: this.token }),
        this.ask('top'),
        dare && this.ask('dare', { token: this.token, id: dare }),
      ]);
      if (me.error || top.error) throw new Error(me.error || top.error);
      if (linked?.error) save('dare', '');
      this.linked = linked && !linked.error ? linked : null;
      this.me = me;
      this.top = top;
      this.reachable = true;
    } catch {
      this.reachable = false;
    }
  }

  /** On your way. From now on the server knows whose score you are after. */
  sailed() {
    if (!this.linked) return;
    this.me.rival = this.linked;
    this.linked = null;
    save('dare', '');
  }

  /** No thanks. */
  async drop() {
    save('dare', '');
    this.linked = this.me.rival = null;
    await this.ask('dare', { token: this.token, drop: true });
  }

  /** Wear a skin, buying it first if need be. Returns why not, or nothing. */
  async wear(skin, buy) {
    const me = await this.ask('skin', { token: this.token, skin, buy });
    if (me.error) return me.error;
    this.me = me;
  }

  /** Buy "no ads". */
  async quiet() {
    const me = await this.ask('quiet', { token: this.token });
    if (me.error) return me.error;
    this.me = me;
  }

  /** note: what Google's page sent along. Returns the captain from now on, and how that came about. */
  async signIn(note) {
    const me = await this.ask('signin', { token: this.token, note });
    if (me.error) return me;
    this.me = me;
    if (me.name && me.name !== 'Captain') this.setName(me.name);
    return me;
  }

  /** This device starts over with a new code. The captain stays with the account. */
  async signOut() {
    const { gone } = await this.ask('signout', { token: this.token });
    return !!gone && this.blankPage();
  }

  /** Erase this captain on the server and on this device, and start over with a new code. */
  async forget() {
    const { gone } = await this.ask('forget', { token: this.token });
    return !!gone && this.blankPage();
  }
  blankPage() {
    save('token', '');
    save('name', '');
    return true;
  }

  /** Become the captain another device's code belongs to. Returns whether there is one. */
  async become(raw) {
    const token = readToken(raw);
    if (!token) return false;
    const me = await this.ask('me', { token });
    if (me.error || !me.known) return false;
    this.token = token;
    save('token', token);
    this.me = me;
    if (me.name && me.name !== 'Captain') this.setName(me.name);
    return true;
  }
}
