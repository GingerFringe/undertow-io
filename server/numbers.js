// How many people visit and play, and what sent them here, for the owner's private page. Only counts are kept: no names
// and no addresses.
import { STEPS, countDay, isSource } from '../shared/sources.js';

const GONE = 90e3, // an open page says so once a minute (client/presence.js)
  LONGEST = 60e3; // nobody waits longer than this, their phone was just asleep

// The page opens with a private key. This is only its fingerprint, so everyone may see it.
export const OWNER = '9f6a0211f00dce898641d186cbc8d911';

export class Numbers {
  constructor(sql, now) {
    this.sql = sql;
    this.now = now;
    sql(
      'CREATE TABLE IF NOT EXISTS days (day INTEGER PRIMARY KEY, visitors INTEGER DEFAULT 0, players INTEGER DEFAULT 0, fresh INTEGER DEFAULT 0)',
    );
    sql(
      'CREATE TABLE IF NOT EXISTS sources (day INTEGER, source TEXT, visitors INTEGER DEFAULT 0, players INTEGER DEFAULT 0, PRIMARY KEY (day, source)) WITHOUT ROWID',
    );
    // ms: how long all of them together waited for that step.
    sql(
      'CREATE TABLE IF NOT EXISTS steps (day INTEGER, source TEXT, step TEXT, n INTEGER, ms INTEGER, PRIMARY KEY (day, source, step)) WITHOUT ROWID',
    );
    sql('CREATE TABLE IF NOT EXISTS pages (page TEXT PRIMARY KEY, at INTEGER) WITHOUT ROWID');
    // Day 0 holds everyone who played before there were daily counts.
    if (!sql('SELECT 1 FROM days LIMIT 1').length)
      sql(
        "INSERT INTO days (day, fresh) SELECT 0, COUNT(*) FROM captains WHERE json_extract(data, '$.stats.voyages') > 0",
      );
  }

  get day() {
    return countDay(this.now());
  }

  add(what) {
    this.sql(
      `INSERT INTO days (day, ${what}) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET ${what} = ${what} + 1`,
      this.day,
    );
  }

  /** what: visitors or players. */
  addFrom(source, what) {
    this.sql(
      `INSERT INTO sources (day, source, ${what}) VALUES (?, ?, 1) ON CONFLICT (day, source) DO UPDATE SET ${what} = ${what} + 1`,
      this.day,
      source,
    );
  }

  /**
   * Someone is looking at a page, or has just left it (gone). last: the day this device was here before, which is all it
   * takes to count people only once. from: see shared/sources.js. The answer goes with them when they set sail.
   */
  here({ page, last, gone, from, step, ms }) {
    if (step) return this.step(step, from, ms);
    if (typeof page !== 'string' || !/^[0-9a-z]{4,12}$/.test(page)) return { error: 'bad' };
    if (gone) {
      this.sql('DELETE FROM pages WHERE page = ?', page);
      return { gone: true };
    }
    this.sql(
      'INSERT INTO pages (page, at) VALUES (?, ?) ON CONFLICT (page) DO UPDATE SET at = excluded.at',
      page,
      this.now(),
    );
    const { day } = this;
    if (!isSource(from)) from = 'typed';
    if (from === 'typed' && last > 0) from = 'back';
    if (last !== day) {
      this.add('visitors');
      this.addFrom(from, 'visitors');
    }
    return { day, from };
  }

  /** Somebody got one step further. The page itself makes sure that each step counts once a day. */
  step(step, from, ms) {
    if (!STEPS.includes(step)) return { error: 'bad' };
    this.sql(
      'INSERT INTO steps (day, source, step, n, ms) VALUES (?, ?, ?, 1, ?) ON CONFLICT (day, source, step) DO UPDATE SET n = n + 1, ms = ms + excluded.ms',
      this.day,
      isSource(from) ? from : 'typed',
      step,
      Math.round(Math.min(Math.max(Number(ms) || 0, 0), LONGEST)),
    );
    return { step };
  }

  /** Someone sets sail. Returns whether it is their first time today, and remembers that in their profile. */
  sails(p, from) {
    const { day } = this;
    if (p.last === day) return false;
    this.add('players');
    this.addFrom(isSource(from) ? from : 'typed', 'players');
    if (!p.last && !p.stats.voyages) this.add('fresh');
    p.last = day;
    return true;
  }

  /** Everything on the page. sailing: people on the seas right now. */
  all(sailing) {
    this.sql('DELETE FROM pages WHERE at < ?', this.now() - GONE);
    const [open] = this.sql('SELECT COUNT(*) AS n FROM pages'),
      [ever] = this.sql('SELECT SUM(fresh) AS n FROM days');
    return {
      here: Math.max(open.n, sailing), // someone at sea may be looking at another tab
      sailing,
      ever: ever.n,
      today: this.day,
      days: this.sql('SELECT day, visitors, players, fresh FROM days WHERE day > 0 ORDER BY day DESC LIMIT 30'),
      sources: this.sql('SELECT day, source, visitors, players FROM sources WHERE day > ?', this.day - 30),
      steps: this.sql(
        'SELECT day, step, SUM(n) AS n, SUM(ms) AS ms FROM steps WHERE day > ? GROUP BY day, step',
        this.day - 30,
      ),
    };
  }
}
