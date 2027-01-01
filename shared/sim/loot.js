// Barrels, crates, wrecks and relics.
import { TAU, clamp, rnd } from '../math.js';
import { BARREL, CRATES, DUCK, HULK, LOOT, PEARL, RELIC, RELICS, WORLD, WRECK, relicGold } from '../rules.js';
import { SHIPS } from '../ships.js';
import { pointGap } from './hulls.js';

const RAM_PAY = 1.5; // ships with an iron beak get more out of what they smash
const SLOTS = 100; // pieces floating around at any time
const flow = {};

const SHOVE = { [WRECK]: 0.35, [HULK]: 0.65, [DUCK]: 0.9 }; // how much of a bump the ship takes, out of 1

export const loot = {
  fillLoot() {
    for (let i = 0; i < SLOTS; i++) this.spawnLoot(i);
  },

  /** What a slot holds and how far out: small things everywhere, the best things near the middle, and one duck. */
  slotKind(i) {
    if (!i) return [DUCK, rnd(300, 440)];
    const f = (i + 0.5) / SLOTS;
    if (f < 0.42) return [BARREL, Math.sqrt(rnd(0.1, 1)) * 600];
    if (f < 0.76) return [CRATES, Math.sqrt(rnd(0.1, 0.95)) * 590];
    if (f < 0.94) return [WRECK, Math.sqrt(rnd(0.07, 0.62)) * 590];
    if (f < 0.975) return [HULK, rnd(175, 280)];
    return [RELIC, rnd(148, 205)];
  },

  spawnLoot(i) {
    let [k, r] = this.slotKind(i);
    if (this.storm) r = Math.max(145, r * clamp(this.storm.to / 600, 0.3, 1)); // keep it out of the storm
    let x, z;
    for (let n = 0; n < 8; n++) {
      const a = Math.random() * TAU;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      if (!this.solids.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 10)) break;
    }
    this.loot[i] = this.makeLoot(k, x, z, { slot: i });
  },

  makeLoot(k, x, z, o) {
    const L = LOOT[k];
    return {
      id: this.newId(this.loot),
      k,
      x,
      z,
      gold: L.gold,
      hp: L.hp,
      maxHp: L.hp,
      len: L.r,
      wid: L.r,
      h: Math.random() * TAU,
      slot: -1, // slots come back after a while; anything else is gone for good
      wait: 0,
      still: 0,
      bump: 0,
      hit: 0,
      fresh: true, // tell the browsers about it
      ...o,
    };
  },

  addLoot(k, x, z, o) {
    this.loot.push(this.makeLoot(k, x, z, o));
  },

  takeLoot(l) {
    l.fresh = true;
    this.taken.push(l.id);
    if (l.slot < 0) l.dead = true;
    else l.wait = rnd(5, 14) * (LOOT[l.k].wait || 1);
  },

  /** extra: how much more it pays than usual. */
  hurtLoot(l, dmg, by, extra = 1) {
    if (l.wait > 0 || l.dead || !l.maxHp) return;
    if (l.k === DUCK && !(l.hit > 0)) this.ev('quack', { x: l.x, z: l.z });
    l.hit = 0.15;
    if (this.replica) return;
    l.hp -= dmg;
    l.fresh = true;
    if (l.hp > 0) return;
    this.ev('break', { x: l.x, z: l.z, k: l.k });
    if (by && by.alive) {
      // The duck is a lucky one: it pays the same number in every kind of sea.
      this.gain(by, l.k === DUCK ? l.gold / (this.rules.goldRate || 1) : l.gold * extra, l.x, l.z);
      by.log.breaks++;
      if (SHIPS[by.kind].raise) this.launch(by, l.x, l.z);
    }
    this.takeLoot(l);
  },

  /** A surge brings three old wrecks up, each with treasure around it. */
  raiseWrecks() {
    const a0 = Math.random() * TAU,
      life = WORLD.surgeLen + 14;
    for (let i = 0; i < 3; i++) {
      const a = a0 + (i * TAU) / 3 + rnd(-0.3, 0.3),
        r = rnd(190, 270),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      this.wrecks.push({ id: this.newId(this.wrecks), x, z, h: Math.random() * TAU, t: life, life });
      for (let j = 0; j < 7; j++) {
        const q = (j / 7) * TAU,
          k = j === 0 ? RELIC : j < 4 ? WRECK : CRATES;
        this.addLoot(k, x + Math.cos(q) * rnd(13, 21), z + Math.sin(q) * rnd(13, 21), {
          still: WORLD.surgeLen,
          ttl: WORLD.surgeLen + 24,
        });
      }
    }
  },

  moveLoot(dt) {
    let dead = false;
    for (let i = 0; i < this.loot.length; i++) {
      const l = this.loot[i];
      if (l.wait > 0) {
        if ((l.wait -= dt) <= 0 && !this.replica) this.spawnLoot(i);
        continue;
      }
      if (!l.dead) {
        const r = this.driftLoot(l, dt);
        let taken = this.touchLoot(l, dt) || r < this.coreR() + 4;
        if (l.ttl !== undefined && (l.ttl -= dt) <= 0) taken = true;
        if (taken && !this.replica && !(l.wait > 0)) this.takeLoot(l);
      }
      if (l.dead) dead = true;
    }
    if (dead) this.loot = this.loot.filter(l => !l.dead);
  },

  driftLoot(l, dt) {
    const c = this.current(l.x, l.z, flow);
    if (l.still > 0) l.still -= dt;
    else {
      const v = l.k > CRATES ? 0.24 : 0.34;
      l.x += (c.tx * v + c.rx * 0.14) * dt;
      l.z += (c.tz * v + c.rz * 0.14) * dt;
    }
    l.bump -= dt;
    l.hit -= dt;
    if (l.hp < l.maxHp && l.hit < -8) l.hp = Math.min(l.maxHp, l.hp + l.maxHp * 0.1 * dt);
    if (c.r > 270)
      for (const o of this.solids) {
        const dx = l.x - o.x,
          dz = l.z - o.z,
          m = o.r + 2 + l.wid;
        if (dx > m || dx < -m || dz > m || dz < -m) continue;
        const d = Math.hypot(dx, dz) || 1;
        if (d >= m) continue;
        l.x = o.x + (dx / d) * m;
        l.z = o.z + (dz / d) * m;
      }
    return c.r;
  },

  /** Ships bump into solid things and scoop up the rest. True when it was picked up. */
  touchLoot(l, dt) {
    for (const s of this.ships) {
      const dx = s.x - l.x,
        dz = s.z - l.z;
      if (dx > 28 || dx < -28 || dz > 28 || dz < -28 || !s.alive || s.npc) continue;
      if (this.replica && s !== this.player) continue;
      const d = pointGap(s, l.x, l.z) - s.wid;
      if (l.maxHp) {
        if (d < l.wid) this.bumpLoot(l, s, l.wid - d, dx, dz, dt);
        if (l.wait > 0 || l.dead) return false;
        continue;
      }
      if (l.k === RELIC && s.relics >= RELICS) continue;
      if (d < 1.8) {
        if (this.replica) this.guessPick(l, s);
        else this.pickUp(l, s);
        return true;
      }
      if (d < 10) {
        const q = (24 * dt) / Math.hypot(dx, dz);
        l.x += dx * q;
        l.z += dz * q;
      }
    }
    return false;
  },

  pickUp(l, s) {
    if (l.k === PEARL) this.takePearl(s);
    else if (l.k !== RELIC) {
      this.ev('pick', { s, x: l.x, z: l.z, k: l.k });
      this.gain(s, l.gold, l.x, l.z);
    } else if (this.storm) {
      // No harbors to sail to in a battle royale: a relic pays at once and mends the hull.
      this.ev('mend', { s, x: l.x, z: l.z });
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.35);
      this.gain(s, relicGold(s.level) * 0.5, l.x, l.z);
    } else {
      s.relics++;
      this.ev('relic', { s, x: l.x, z: l.z });
    }
  },

  /** Hide it right away. If the server disagrees it comes back a moment later. */
  guessPick(l, s) {
    if (l.k < RELIC) this.ev('pick', { s, x: l.x, z: l.z, k: l.k });
    l.wait = 1.5;
  },

  /** Hitting a crate hurts it, and hurts you a little unless you are built to ram. */
  bumpLoot(l, s, over, dx, dz, dt) {
    const q = Math.hypot(dx, dz) || 1,
      k = SHOVE[l.k] || 0.1,
      drag = 1 - 0.5 * k * Math.min(1, dt * 12);
    s.x += (dx / q) * over * k;
    s.z += (dz / q) * over * k;
    l.x -= (dx / q) * over * (1 - k);
    l.z -= (dz / q) * over * (1 - k);
    s.vx *= drag;
    s.vz *= drag;
    if (l.bump > 0 || this.safe(s)) return;
    l.bump = 0.28;
    this.ev('chip', { x: l.x, z: l.z, big: true });
    if (this.replica) return;
    const back = (l.k === HULK ? 8 : l.k === WRECK ? 4 : 0) / s.ram;
    if (back < s.hp) s.hp -= back;
    this.hurtLoot(l, Math.max(8, s.fwd) * 0.36 * s.ram, s, SHIPS[s.kind].ram > 1 ? RAM_PAY : 1);
  },
};
