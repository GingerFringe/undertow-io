// The Kraken's Pearl: one rare relic worth three. Everyone sees where it is and who has it.
import { TAU, rnd } from '../math.js';
import { PEARL, WORLD } from '../rules.js';

const PEARL_TIME = {
  first: 95, // seconds until the first one
  every: 200, // and from the end of one until the next
  afloat: 80, // how long it waits for someone
};

export const pearl = {
  setupPearl() {
    // state: none, afloat or held. t: seconds until that changes by itself. own: who has it.
    this.pearl = { state: 'none', t: PEARL_TIME.first, own: null, x: 0, z: 0 };
  },

  stepPearl(dt) {
    const P = this.pearl;
    if (P.state === 'held' || (P.t -= dt) > 0) return;
    if (P.state === 'none') {
      const a = Math.random() * TAU,
        r = rnd(172, 205);
      this.floatPearl(Math.cos(a) * r, Math.sin(a) * r, 'pearl');
    } else this.endPearl('pearlgone');
  },

  /** Put it on the water. how: the event that tells everyone. */
  floatPearl(x, z, how) {
    const r = Math.hypot(x, z) || 1,
      safe = Math.max(r, 172) / r; // never where nobody could reach it
    this.pearl = { state: 'afloat', t: PEARL_TIME.afloat, own: null, x: x * safe, z: z * safe };
    this.addLoot(PEARL, x * safe, z * safe, { still: 999, ttl: PEARL_TIME.afloat });
    this.ev(how, { x: x * safe, z: z * safe });
  },

  takePearl(s) {
    s.pearl = true;
    this.pearl = { state: 'held', t: 0, own: s, x: s.x, z: s.z };
    this.ev('pearlgot', { s });
  },

  /** Its owner sank or left. In the hole it is lost for good. */
  losePearl(s) {
    if (!s.pearl) return;
    s.pearl = false;
    if (this.replica) return; // the server says where it is now
    if (Math.hypot(s.x, s.z) < WORLD.core + 40) this.endPearl('pearlgone');
    else this.floatPearl(s.x, s.z, 'pearldrop');
  },

  endPearl(how, o = {}) {
    this.pearl = { state: 'none', t: PEARL_TIME.every, own: null, x: 0, z: 0 };
    this.ev(how, o);
  },
};
