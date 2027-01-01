// The title page's star: your ship, circling the whirlpool with a real battle going on behind it.
import { clamp, lerp, smooth } from '../../shared/math.js';

const RADIUS = 215,
  SHOW = 6, // seconds between two sinkings in the shipyard
  SUNK_AT = 1.5;

export class Stage {
  constructor(view) {
    this.view = view;
    this.on = false;
    this.ship = null;
    this.a = 1.35;
    this.close = 0; // 0: title page, 1: in the shipyard
    this.wantClose = 0;
    this.astern = 0; // 1: seen from behind, to show its trail
    this.wantAstern = 0;
    this.middle = [0.5, 0.5]; // where in the window the ship belongs
    this.at = null;
    this.victim = null; // sunk again and again while you choose a sinking effect
  }

  get crew() {
    return this.victim ? [this.ship, this.victim] : [this.ship];
  }

  scenery(kind, look) {
    const { sim } = this.view,
      s = sim.makeShip({ kind, ...look, npc: true, name: '', level: 30, shield: 0 });
    sim.ships.pop(); // not part of the battle
    return s;
  }

  /** Show what happens when this ship sinks somebody. */
  rehearse(on) {
    if (on && this.victim)
      Object.assign(this.victim, { show: 0, alive: true }); // from the start
    else this.victim = on ? Object.assign(this.scenery('brig', { color: '#e9e2d0' }), { id: 'victim', show: 0 }) : null;
  }

  /** The other ship comes alongside, goes down, and comes back. */
  act(s, dt) {
    const v = this.victim,
      before = v.show,
      a = this.a + 0.03;
    v.show = (before + dt) % SHOW;
    if (v.show < before) v.alive = true;
    if (!v.alive) return;
    const r = RADIUS - 26 - 30 * Math.max(0, 1 - v.show / 1.1) ** 2;
    Object.assign(v, { x: Math.cos(a) * r, z: Math.sin(a) * r, h: s.h, fwd: 15, w: 0, hp: v.maxHp });
    if (v.show < SUNK_AT) return;
    v.alive = false;
    this.view.event({ t: 'sink', s: v, by: s, how: 'guns' });
  }

  /** Show a ship. look: { color, skin, trail, boom }. */
  cast(kind, look) {
    const s = this.scenery(kind, look);
    s.id = this.ship?.id ?? 'star';
    s.volley = 1.6;
    this.ship = s;
  }

  sail(dt) {
    const { sim, t } = this.view,
      s = this.ship,
      a = (this.a += dt * 0.016),
      sway = t * 0.35;
    Object.assign(s, { x: Math.cos(a) * RADIUS, z: Math.sin(a) * RADIUS, fwd: 17, w: Math.cos(sway) * 0.05 });
    s.h = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.sin(sway) * 0.1;
    for (const m of s.mounts) m.t -= dt;
    if (!this.wantAstern && (s.volley -= dt) < 0) {
      const rapid = s.mounts.some(m => m.m.alt);
      for (const m of s.mounts) if (m.t <= 0 && m.m.kind !== 'mine' && m.m.kind !== 'skiff') sim.fireMount(s, m, 0.01);
      if (!rapid || s.volley < -1.6) s.volley = 5;
    }
    this.clearWay(s, dt);
    if (this.victim) this.act(s, dt);
  }

  /** Nudge everything else out of the picture. */
  clearWay(s, dt) {
    const { sim } = this.view;
    for (const list of [sim.loot, sim.ships])
      for (const o of list) {
        const dx = o.x - s.x,
          dz = o.z - s.z,
          d = Math.hypot(dx, dz) || 1;
        if (d > 75) continue;
        o.x += (dx / d) * (75 - d) * Math.min(1, dt * 2);
        o.z += (dz / d) * (75 - d) * Math.min(1, dt * 2);
      }
  }

  film(dt) {
    const { view } = this,
      { camera, w, h, t } = view,
      s = this.ship,
      tall = h > w,
      L = 6 + s.len * 0.62;
    this.size = this.size === undefined ? L : this.size + (L - this.size) * Math.min(1, dt * 3);
    this.close += clamp(this.wantClose - this.close, -dt * 1.8, dt * 1.8);
    this.astern += clamp(this.wantAstern - this.astern, -dt * 1.4, dt * 1.4);
    const k = smooth(0, 1, this.close),
      behind = smooth(0, 1, this.astern),
      q = this.size,
      y = view.fleet.y(s),
      a = this.a + Math.sin(t * 0.07) * 0.1,
      ox = Math.cos(a),
      oz = Math.sin(a),
      out = lerp((tall ? 34 : 24) + q * (tall ? 2.3 : 1.75), (tall ? 26 : 12) + q * (tall ? 1.9 : 1.35), k),
      ahead = lerp(
        lerp(7 + q * 0.95 + Math.sin(t * 0.11) * 3, 9 + q * 1.1 + Math.sin(t * 0.3) * 4, k),
        -26 - q * 1.5,
        behind,
      ),
      up = lerp(14 + q * 0.95 + Math.sin(t * 0.09) * 2.5, 7 + q * 0.75, k) + behind * 7;
    camera.position.set(s.x + ox * out - oz * ahead, y + up, s.z + oz * out + ox * ahead);
    camera.fov = tall ? 60 : 50;
    camera.lookAt(s.x - ox * 6, y + q * (tall ? 0.2 : 0.6), s.z - oz * 6);
    // Shift the picture so the ship sits in the free part of the window.
    this.at ??= [...this.middle];
    this.at.forEach((v, i) => (this.at[i] += (this.middle[i] - v) * Math.min(1, dt * 4)));
    camera.setViewOffset(w, h, (0.5 - this.at[0]) * w, (0.5 - this.at[1]) * h, w, h);
  }
}
