// What the owner of the game may do at sea, with a private key (see client/owner/). The server checks who is asking.
import { TAU, clamp } from '../math.js';
import { CRATES, HULK, STATS, WRECK, need, statCap } from '../rules.js';
import { KINDS, SHIPS } from '../ships.js';

const TOP = 500, // levels
  SWEEP = 260; // how far the big broom reaches

export const owner = {
  /** s: the owner's ship. Returns false when that is not possible now. */
  command(s, { do: what, v }) {
    const wild = !this.storm; // no weather and no pearl during a battle royale
    if (!s?.alive) return false;
    switch (what) {
      case 'level':
        this.gain(s, need(clamp(v | 0, 1, TOP)) - s.xp);
        break;
      case 'ship':
        if (!KINDS.includes(v) || SHIPS[v] === SHIPS.trader) return false;
        this.become(s, v);
        break;
      case 'stats':
        for (const q of STATS) s.stats[q.id] = statCap(s.level);
        this.refit(s, true);
        break;
      case 'heal':
        this.refit(s, true);
        Object.assign(s, { wind: 100, cd: 0, slow: 0 });
        break;
      case 'immortal':
        s.immortal = !!v;
        break;
      case 'go':
        this.jump(s, v);
        break;
      case 'kraken':
        if (v === 'beat' && this.kraken.state === 'awake') this.beatKraken();
        else if (v === 'wake') this.wakeKraken();
        else return false;
        break;
      case 'sky':
        if (!wild || !['clear', 'rain', 'thunder', 'rough'].includes(v)) return false;
        this.turnSky(v);
        break;
      case 'surge':
        if (!wild || this.phase !== 'calm') return false;
        this.surgeT = 3;
        break;
      case 'pearl':
        if (!wild || this.pearl.state !== 'none') return false;
        this.floatPearl(s.x + Math.sin(s.h) * 40, s.z + Math.cos(s.h) * 40, 'pearl');
        break;
      case 'loot':
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          this.addLoot([CRATES, WRECK, HULK][i % 3], s.x + Math.cos(a) * 32, s.z + Math.sin(a) * 32, { ttl: 60 });
        }
        break;
      case 'sweep':
        for (const o of [...this.ships])
          if (o.bot && o.alive && Math.hypot(o.x - s.x, o.z - s.z) < SWEEP) this.sink(o, 'guns');
        break;
      default:
        return false;
    }
    return true;
  },

  /** where: harbor, middle, leader, or the id of a ship. */
  jump(s, where) {
    const port = this.ports.find(p => !p.team || p.team === s.team),
      to = where === 'leader' ? this.board().find(o => o !== s) : this.ships.find(o => o.id === where && o.alive),
      { x, z } = where === 'harbor' ? port : where === 'middle' ? { x: 0, z: 190 } : to ? { x: to.x + 30, z: to.z } : s;
    Object.assign(s, { x, z, vx: 0, vz: 0, tow: null });
  },
};
