// The title page's star: your ship, circling the whirlpool with a real battle going on behind it.
import { clamp, lerp } from '../../shared/math.js';

const RADIUS = 215;

export class Stage {
  constructor(view) {
    this.view = view;
    this.on = false;
    this.ship = null;
    this.a = 1.35;
    this.close = 0; // 0: title page, 1: in the shipyard
    this.wantClose = 0;
    this.middle = [0.5, 0.5]; // where in the window the ship belongs
    this.at = null;
  }

  /** Show a ship. look: { color, skin }. */
  cast(kind, look) {
    const { sim } = this.view,
      s = sim.makeShip({ kind, ...look, npc: true, name: '', level: 30, shield: 0 });
    sim.ships.pop(); // it is scenery, not part of the battle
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
    if ((s.volley -= dt) < 0) {
      const rapid = s.mounts.some(m => m.m.alt);
      for (const m of s.mounts) if (m.t <= 0 && m.m.kind !== 'mine' && m.m.kind !== 'skiff') sim.fireMount(s, m, 0.01);
      if (!rapid || s.volley < -1.6) s.volley = 5;
    }
    this.clearWay(s, dt);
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
    const k = this.close * this.close * (3 - 2 * this.close),
      q = this.size,
      y = view.fleet.y(s),
      a = this.a + Math.sin(t * 0.07) * 0.1,
      ox = Math.cos(a),
      oz = Math.sin(a),
      out = lerp((tall ? 34 : 24) + q * (tall ? 2.3 : 1.75), (tall ? 26 : 12) + q * (tall ? 1.9 : 1.35), k),
      ahead = lerp(7 + q * 0.95 + Math.sin(t * 0.11) * 3, 9 + q * 1.1 + Math.sin(t * 0.3) * 4, k),
      up = lerp(14 + q * 0.95 + Math.sin(t * 0.09) * 2.5, 7 + q * 0.75, k);
    camera.position.set(s.x + ox * out - oz * ahead, y + up, s.z + oz * out + ox * ahead);
    camera.fov = tall ? 60 : 50;
    camera.lookAt(s.x - ox * 6, y + q * (tall ? 0.2 : 0.6), s.z - oz * 6);
    // Shift the picture so the ship sits in the free part of the window.
    this.at ??= [...this.middle];
    this.at.forEach((v, i) => (this.at[i] += (this.middle[i] - v) * Math.min(1, dt * 4)));
    camera.setViewOffset(w, h, (0.5 - this.at[0]) * w, (0.5 - this.at[1]) * h, w, h);
  }
}
