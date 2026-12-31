// Everything that outlives a match: captains, coins, fame, skins, goals, the top 10, and the list of open seas.
// Data lives in SQLite. The "sql" function is given by the host (see cloudflare.js and node.js).
import { pick } from '../shared/math.js';
import { MODES } from '../shared/modes.js';
import {
  LOGBOOK,
  MEDALS,
  STAMPS,
  TIDE_COINS,
  coinsFor,
  dayOf,
  fameFor,
  goalsFor,
  logCoins,
  rankOf,
  rankPay,
  streakCoins,
  weekOf,
} from '../shared/rewards.js';
import { BOT_NAMES } from '../shared/rules.js';
import { NO_ADS, PACK } from '../shared/shop.js';
import { SKIN, ownsSkin } from '../shared/skins.js';
import { cleanName } from './names.js';
import { Numbers, OWNER } from './numbers.js';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so codes never spell anything
const STALE = 50e3; // a sea that has not reported for this long is gone
const TOKEN = /^[0-9A-Z]{20}$/;
const DARES_LAST = 60 * 864e5; // a challenge is forgotten after two months

// stamps: days sailed on the seven-day card, and the last of them. sailed: the logbook. last: see numbers.js.
// voyage: the last one that counted, to challenge a friend with. rival: the challenge to beat, see "Challenges".
const newProfile = () => ({
  name: '',
  coins: 0,
  credits: 0, // rubies, see shared/shop.js
  noads: false,
  best: 0,
  fame: null,
  skin: '',
  skins: [],
  stats: {},
  goals: null,
  stamps: { n: 0, day: 0 },
  sailed: [],
  streak: 0,
  last: 0,
  voyage: null,
  rival: null,
});

export class Harbor {
  /** till: takes payments, see till.js. Without one the shop is closed. */
  constructor(sql, now = Date.now, owner = OWNER, till = null) {
    this.sql = sql;
    this.now = now;
    this.owner = owner;
    this.till = till;
    this.top = this.week = null;
    sql(
      'CREATE TABLE IF NOT EXISTS captains (id TEXT PRIMARY KEY, name TEXT, best INTEGER, data TEXT, seen INTEGER) WITHOUT ROWID',
    );
    sql('CREATE INDEX IF NOT EXISTS captains_best ON captains (best DESC)');
    sql(
      'CREATE TABLE IF NOT EXISTS weeks (week INTEGER, id TEXT, name TEXT, best INTEGER, PRIMARY KEY (week, id)) WITHOUT ROWID',
    );
    sql(
      'CREATE TABLE IF NOT EXISTS seas (code TEXT PRIMARY KEY, mode TEXT, secret INTEGER, people INTEGER, open INTEGER, at INTEGER) WITHOUT ROWID',
    );
    sql(
      'CREATE TABLE IF NOT EXISTS dares (id TEXT PRIMARY KEY, captain TEXT, gold INTEGER, kind TEXT, at INTEGER) WITHOUT ROWID',
    );
    sql('DELETE FROM dares WHERE at < ?', now() - DARES_LAST);
    sql(
      'CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, captain TEXT, pack TEXT, credits INTEGER, payment TEXT, state TEXT, at INTEGER) WITHOUT ROWID',
    );
    this.numbers = new Numbers(sql, now);
  }

  /* ---------- Captains ---------- */

  /** The server never keeps the private code itself, only a fingerprint of it. */
  async idFor(token) {
    if (typeof token !== 'string' || !TOKEN.test(token)) return null;
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('undertow:' + token));
    return [...new Uint8Array(hash).slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  load(id) {
    const [row] = id ? this.sql('SELECT data FROM captains WHERE id = ?', id) : [];
    const p = row ? { ...newProfile(), ...JSON.parse(row.data) } : newProfile(),
      day = dayOf(this.now());
    if (!p.goals || p.goals.day !== day) p.goals = { day, got: [0, 0, 0] };
    p.fame ??= Math.round((p.stats.gold || 0) / 50); // captains from before there was fame
    if (id && id === this.owner) p.dev = true;
    else delete p.dev;
    return p;
  }

  save(id, p) {
    this.sql(
      'INSERT INTO captains (id, name, best, data, seen) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, best = excluded.best, data = excluded.data, seen = excluded.seen',
      id,
      p.name,
      p.best,
      JSON.stringify(p),
      this.now(),
    );
  }

  /** The player's own view of their profile. */
  view(p) {
    return { ...p, rival: this.rivalOf(p), shop: !!this.till || !!p.dev };
  }

  async me(token) {
    const id = await this.idFor(token);
    if (!id) return { error: 'badcode' };
    const [row] = this.sql('SELECT 1 AS yes FROM captains WHERE id = ?', id);
    return { ...this.view(this.load(id)), known: !!row || id === this.owner };
  }

  /** Delete everything about a captain. */
  async forget(token) {
    const id = await this.idFor(token);
    if (!id) return { error: 'badcode' };
    this.sql('DELETE FROM captains WHERE id = ?', id);
    this.sql('DELETE FROM weeks WHERE id = ?', id);
    this.sql('DELETE FROM dares WHERE captain = ?', id);
    this.top = this.week = null;
    return { gone: true };
  }

  async wear(token, skin, buy) {
    const id = await this.idFor(token);
    if (!id || !Object.hasOwn(SKIN, skin)) return { error: 'badskin' };
    const p = this.load(id),
      s = SKIN[skin];
    if (!ownsSkin(p, skin)) {
      if (!buy || s.earn) return { error: 'locked' };
      if (s.cost ? !this.till || p.credits < s.cost : p.coins < s.price) return { error: 'coins' };
      if (s.cost) p.credits -= s.cost;
      else p.coins -= s.price;
      p.skins.push(skin);
    }
    p.skin = skin;
    this.save(id, p);
    this.top = null; // the list shows skins
    return this.view(p);
  }

  /**
   * Called by a sea when someone comes aboard. from: what sent them here, see shared/sources.js.
   * dare: the challenge they followed a link to.
   */
  async enter(token, name, from, dare) {
    const id = await this.idFor(token);
    if (!id) return null;
    const p = this.load(id);
    const first = !p.dev && this.numbers.sails(p, from),
      dared = this.accept(id, p, dare);
    if (first || dared) {
      p.name ||= cleanName(name);
      this.save(id, p);
    }
    return { id, name: cleanName(name), skin: ownsSkin(p, p.skin) ? p.skin : '', dev: p.dev };
  }

  /** A voyage ended: pay coins, move everything along that takes many voyages, and keep the best score. */
  finish(id, v) {
    const p = this.load(id),
      parts = coinsFor(v, p.best),
      before = { ...p.stats },
      royale = v.mode === 'royale',
      won = royale && v.place === 1,
      add = {
        gold: v.gold,
        sinks: v.people + v.bots,
        people: v.people,
        arms: v.arms,
        relics: v.relics,
        pearls: v.pearls,
        breaks: v.breaks,
        minutes: v.seconds / 60,
        voyages: 1,
        tops: v.level >= 60 ? 1 : 0,
        royales: royale ? 1 : 0,
        wins: won ? 1 : 0,
        top5: royale && v.place <= 5 ? 1 : 0,
        teamGold: v.mode === 'teams' ? v.gold : 0,
      };
    const renamed = p.name !== v.name;
    p.name = v.name;
    for (const k in add) p.stats[k] = Math.round(((p.stats[k] || 0) + add[k]) * 10) / 10;
    const stamp = this.stampCard(p, v, parts),
      ships = this.writeLog(p, v, parts),
      fame = fameFor(v);
    if (royale) {
      p.streak = won ? p.streak + 1 : 0;
      if (streakCoins(p.streak)) parts.push([`${p.streak} wins in a row`, streakCoins(p.streak)]);
    }
    const record = !royale && v.total > p.best;
    if (record) p.best = v.total;
    parts.push(...rankPay(p.fame, p.fame + fame));
    p.fame += fame;
    p.stats.rank = rankOf(p.fame).n;
    const goals = this.moveGoals(p, { ...add, level: v.level }, parts),
      medals = this.newMedals(before, p.stats, parts),
      coins = parts.reduce((n, q) => n + q[1], 0);
    p.coins += coins;
    if (!royale) p.voyage = { id: this.newCode(6), gold: v.total, kind: v.kind };
    const rival = royale ? null : this.versus(id, p);
    this.save(id, p);
    if (record || renamed) this.top = null;
    if (!royale) this.keepWeek(id, v);
    return { coins, parts, record, goals, medals, fame, stamp, ships, rival, me: this.view(p) };
  }

  /** The first real voyage of a day puts a stamp on the card. A full card starts over. */
  stampCard(p, v, parts) {
    const day = dayOf(this.now());
    if (p.stamps.day === day || v.seconds < 60) return 0;
    const n = (p.stamps.n % STAMPS.length) + 1;
    p.stamps = { n, day };
    parts.push([n === STAMPS.length ? 'Seven days: full card!' : `Day ${n} of 7`, STAMPS[n - 1]]);
    return n;
  }

  /** Kinds of ship that were not in the logbook yet. */
  writeLog(p, v, parts) {
    const fresh = LOGBOOK.filter(k => v.sailed?.includes(k) && !p.sailed.includes(k));
    p.sailed.push(...fresh);
    p.stats.ships = p.sailed.length;
    if (fresh.length) parts.push([`${fresh.length} new in your logbook`, fresh.reduce((n, k) => n + logCoins(k), 0)]);
    return fresh;
  }

  keepWeek(id, v) {
    if (v.total <= 0) return;
    const week = weekOf(this.now());
    this.sql(
      'INSERT INTO weeks (week, id, name, best) VALUES (?, ?, ?, ?) ON CONFLICT (week, id) DO UPDATE SET name = excluded.name, best = MAX(best, excluded.best)',
      week,
      id,
      v.name,
      v.total,
    );
    this.sql('DELETE FROM weeks WHERE week < ?', week - 1);
    this.week = null;
  }

  moveGoals(p, add, parts) {
    const done = [];
    goalsFor(p.goals.day).forEach((g, i) => {
      const was = p.goals.got[i],
        is = Math.min(g.n, g.most ? Math.max(was, add[g.key]) : was + add[g.key]);
      p.goals.got[i] = Math.round(is * 10) / 10;
      if (was >= g.n || is < g.n) return;
      done.push(g.text);
      parts.push([`Daily goal: ${g.text}`, g.coins]);
    });
    return done;
  }

  newMedals(before, after, parts) {
    const got = MEDALS.filter(m => (before[m.key] || 0) < m.n && (after[m.key] || 0) >= m.n);
    for (const m of got) parts.push([`Medal: ${m.name}`, m.coins]);
    return got.map(m => m.id);
  }

  /** Teams: everyone on the winning side gets coins, right away. */
  tide(ids, won) {
    return ids.map(id => {
      const p = this.load(id);
      p.streak = won ? p.streak + 1 : 0;
      const coins = won ? TIDE_COINS + streakCoins(p.streak) : 0;
      p.coins += coins;
      if (won) p.stats.tides = (p.stats.tides || 0) + 1;
      this.save(id, p);
      return { id, coins, streak: p.streak, total: p.coins };
    });
  }

  best10() {
    this.top ??= this.sql('SELECT name, best, data FROM captains WHERE best > 0 ORDER BY best DESC LIMIT 10').map(
      r => ({
        name: cleanName(r.name), // the filter may have learned new words since
        gold: r.best,
        skin: JSON.parse(r.data).skin,
      }),
    );
    const now = weekOf(this.now());
    if (this.week?.now !== now)
      this.week = {
        now,
        list: this.sql('SELECT name, best AS gold FROM weeks WHERE week = ? ORDER BY best DESC LIMIT 10', now).map(
          r => ({
            ...r,
            name: cleanName(r.name),
          }),
        ),
      };
    return { top: this.top, week: this.week.list, ...this.crowd() };
  }

  /** People at sea right now. online: all of them. modes: the ones you can meet there. */
  crowd() {
    const rows = this.sql(
        'SELECT mode, secret, SUM(people) AS n FROM seas WHERE at > ? AND people > 0 GROUP BY mode, secret',
        this.now() - STALE,
      ),
      open = rows.filter(r => !r.secret);
    return { online: rows.reduce((sum, r) => sum + r.n, 0), modes: Object.fromEntries(open.map(r => [r.mode, r.n])) };
  }

  /* ---------- The shop ---------- */

  /** Start paying for a pack of rubies. Returns the address of the payment page. */
  async pay({ token, pack, site }) {
    const id = await this.idFor(token);
    if (!id || !Object.hasOwn(PACK, pack)) return { error: 'bad' };
    const p = this.load(id);
    if (!this.till && !p.dev) return { error: 'closed' };
    if (!this.till) p.credits += PACK[pack].credits; // the owner tries the shop before it opens
    this.save(id, p);
    return this.till ? { url: await this.till.start(id, PACK[pack], site) } : { me: this.view(p) };
  }

  /** A message from Stripe: someone paid, or got their money back. It may come twice, or late. */
  async paid(raw, signature) {
    const event = this.till && (await this.till.read(raw, signature, this.now()));
    if (!event) return { error: 'bad' };
    const o = event.data.object;
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      if (o.payment_status === 'paid') this.deliver(o);
    } else if (event.type === 'charge.refunded') {
      if (o.refunded) this.settle(o.payment_intent, 'refunded'); // all of it, not a part
    } else if (event.type === 'charge.dispute.created') this.settle(o.payment_intent, 'disputed');
    else if (event.type === 'charge.dispute.closed' && o.status === 'won') this.settle(o.payment_intent, 'paid');
    return { ok: true };
  }

  /** Hand out what was paid for, exactly once. */
  deliver({ id, client_reference_id: captain, metadata, payment_intent }) {
    const pack = Object.hasOwn(PACK, metadata?.pack ?? '') && PACK[metadata.pack];
    if (!pack || !/^[0-9a-f]{32}$/.test(captain)) throw new Error(`Paid, but for what? ${id}`);
    const [fresh] = this.sql(
      'INSERT INTO orders (id, captain, pack, credits, payment, state, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id',
      id,
      captain,
      pack.id,
      pack.credits,
      String(payment_intent ?? ''),
      'paid',
      this.now(),
    );
    if (fresh) this.credit(captain, pack.credits);
  }

  /** Money that went back takes its rubies along, even spent ones: the purse can go below zero. */
  settle(payment, state) {
    const [o] = this.sql('SELECT * FROM orders WHERE payment = ? AND payment <> ?', String(payment ?? ''), '');
    if (!o || o.state === state) return;
    this.sql('UPDATE orders SET state = ? WHERE id = ?', state, o.id);
    const had = o.state === 'paid',
      has = state === 'paid';
    if (had !== has) this.credit(o.captain, has ? o.credits : -o.credits);
  }

  credit(id, n) {
    const p = this.load(id);
    p.credits += n;
    this.save(id, p);
  }

  /** No more ads that start by themselves. */
  async quiet(token) {
    const id = await this.idFor(token);
    if (!id) return { error: 'badcode' };
    const p = this.load(id);
    if (!NO_ADS.ready || !this.till) return { error: 'closed' };
    if (p.noads) return this.view(p);
    if (p.credits < NO_ADS.cost) return { error: 'coins' };
    p.credits -= NO_ADS.cost;
    p.noads = true;
    this.save(id, p);
    return this.view(p);
  }

  orders() {
    return this.sql(
      'SELECT orders.id, orders.pack, orders.credits, orders.state, orders.at, captains.name FROM orders LEFT JOIN captains ON captains.id = orders.captain ORDER BY at DESC LIMIT 30',
    );
  }

  /**
   * What only the owner may do: see who is behind the top 10, take a score off the lists, take a name away, or give coins
   * to a captain (to: that captain's own code).
   */
  async rule({ key, do: what, id, to, coins, credits }) {
    if ((await this.idFor(key)) !== this.owner) return { error: 'locked' };
    if (what === 'orders') return { orders: this.orders() };
    if (what === 'give') id = await this.idFor(to);
    if (what !== 'list') {
      const [row] = this.sql('SELECT 1 AS yes FROM captains WHERE id = ?', id ?? '');
      if (!row) return { error: 'nobody' };
      const p = this.load(id);
      if (what === 'give') p.coins = Math.max(0, p.coins + (coins | 0));
      if (what === 'give') p.credits += credits | 0;
      if (what === 'unlist') p.best = 0;
      if (what === 'rename') p.name = pick(BOT_NAMES);
      this.save(id, p);
      if (what === 'unlist') this.sql('DELETE FROM weeks WHERE id = ?', id);
      if (what === 'rename') this.sql('UPDATE weeks SET name = ? WHERE id = ?', p.name, id);
      this.top = this.week = null;
      if (what === 'give') return { coins: p.coins, credits: p.credits };
    }
    return {
      list: this.sql('SELECT id, name, best AS gold FROM captains WHERE best > 0 ORDER BY best DESC LIMIT 20'),
      week: this.sql(
        'SELECT id, name, best AS gold FROM weeks WHERE week = ? ORDER BY best DESC LIMIT 20',
        weekOf(this.now()),
      ),
    };
  }

  /** How many people visit and play. Only for the owner. */
  async stats(key) {
    return (await this.idFor(key)) === this.owner ? this.numbers.all(this.crowd().online) : { error: 'locked' };
  }

  /* ---------- Challenges ---------- */

  /** The score somebody dares others to beat. */
  dare(id) {
    const [d] =
      typeof id === 'string' && /^[A-Z]{6}$/.test(id)
        ? this.sql(
            'SELECT dares.id, captain, gold, kind, name FROM dares JOIN captains ON captains.id = captain WHERE dares.id = ?',
            id,
          )
        : [];
    return d ? { ...d, name: cleanName(d.name) } : null;
  }

  /** The challenge a captain is after. back: somebody beat this captain's own score. */
  rivalOf(p) {
    const d = p.rival && this.dare(p.rival.id);
    return d ? { name: d.name, gold: d.gold, kind: d.kind, back: p.rival.back } : null;
  }

  /** Take up a challenge. Returns whether that changed anything. */
  accept(id, p, dare) {
    const d = dare && this.dare(dare);
    if (!d || d.captain === id || p.rival?.id === d.id) return false;
    p.rival = { id: d.id, back: false };
    return true;
  }

  /** Remember this captain's last voyage as a challenge. The page already has the link. */
  keepDare(id, { id: dare, gold, kind }) {
    this.sql(
      'INSERT OR IGNORE INTO dares (id, captain, gold, kind, at) VALUES (?, ?, ?, ?, ?)',
      dare,
      id,
      gold,
      kind,
      this.now(),
    );
  }

  /** How the last voyage did against the score to beat. Whoever got beaten now has a score to beat, too. */
  versus(id, p) {
    const d = p.rival && this.dare(p.rival.id),
      { voyage } = p;
    if (!d) return null;
    const beat = voyage.gold > d.gold;
    if (beat) {
      const q = this.load(d.captain),
        worse = this.rivalOf(q);
      p.rival = null;
      if (!worse || worse.gold < voyage.gold) {
        this.keepDare(id, voyage);
        q.rival = { id: voyage.id, back: true };
        this.save(d.captain, q);
      }
    }
    return { name: d.name, gold: d.gold, beat };
  }

  /** From a page: look at a challenge, make one of the last voyage, or drop the one there is. */
  async dares({ token, id: dare, drop }) {
    const id = await this.idFor(token);
    if (!id) return { error: 'badcode' };
    if (dare) {
      const d = this.dare(dare);
      return !d || d.captain === id ? { error: 'gone' } : { name: d.name, gold: d.gold, kind: d.kind, back: false };
    }
    const p = this.load(id);
    if (drop) {
      p.rival = null;
      this.save(id, p);
      return { gone: true };
    }
    if (!p.voyage) return { error: 'gone' };
    this.keepDare(id, p.voyage);
    return { id: p.voyage.id };
  }

  /* ---------- Seas ---------- */

  newCode(length = 5) {
    const pick = () => LETTERS[((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * LETTERS.length) | 0];
    return Array.from({ length }, pick).join('');
  }

  /** Find a sea to join: the fullest one with room, or a new one. */
  match(mode, secret = false) {
    const M = Object.hasOwn(MODES, mode) && MODES[mode];
    if (!M) return { error: 'badmode' };
    const now = this.now();
    this.sql('DELETE FROM seas WHERE at < ?', now - (secret ? 36e5 : STALE) - 36e5);
    if (!secret) {
      const [sea] = this.sql(
        'SELECT code FROM seas WHERE mode = ? AND secret = 0 AND open = 1 AND people < ? AND at > ? ORDER BY people DESC LIMIT 1',
        mode,
        M.people,
        now - STALE,
      );
      if (sea) return { code: sea.code, mode };
    }
    const code = this.newCode();
    this.sql(
      'INSERT INTO seas (code, mode, secret, people, open, at) VALUES (?, ?, ?, 0, 1, ?)',
      code,
      mode,
      +secret,
      now,
    );
    return { code, mode };
  }

  sea(code) {
    const [row] = this.sql('SELECT mode, secret, people FROM seas WHERE code = ?', String(code).toUpperCase());
    return row ? { code: String(code).toUpperCase(), mode: row.mode, secret: !!row.secret, people: row.people } : null;
  }

  /** Seas report how many people are aboard, when it changes and every so often. */
  report(code, people, open) {
    this.sql('UPDATE seas SET people = ?, open = ?, at = ? WHERE code = ?', people, +open, this.now(), code);
  }

  /* ---------- Requests from pages ---------- */

  async api(path, body) {
    if (path === 'top') return this.best10();
    if (path === 'here') return this.numbers.here(body);
    if (path === 'me') return this.me(body.token);
    if (path === 'stats') return this.stats(body.key);
    if (path === 'forget') return this.forget(body.token);
    if (path === 'dare') return this.dares(body);
    if (path === 'pay') return this.pay(body);
    if (path === 'quiet') return this.quiet(body.token);
    if (path === 'owner') return this.rule(body);
    if (path === 'skin') return this.wear(body.token, body.skin, body.buy === true);
    if (path === 'match')
      return body.code ? this.sea(body.code) || { error: 'nosea' } : this.match(body.mode, body.secret === true);
    return null;
  }
}
