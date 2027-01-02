// The camera: behind your ship, around a wreck, or sweeping past the title page.
import { clamp, wrap } from '../../shared/math.js';

export class Rig {
  constructor(view) {
    this.view = view;
    this.shake = 0;
    this.calm = false; // set when camera shake is turned off
    this.reset();
  }

  reset() {
    this.h = null; // heading it follows
    this.lookX = 0; // looking around with a drag
    this.lookY = 0;
    this.fov = null;
    this.zoom = 1;
    this.y = null;
    this.dead = 0;
  }

  jolt(k) {
    this.shake = Math.max(this.shake, k);
  }

  /** Follow a ship. */
  chase(s, dt) {
    const { view } = this,
      { sim, camera } = view,
      tall = view.h > view.w,
      L = s.len,
      reach = 1 + clamp((s.reach * s.rangeK - 105) / 200, 0, 1) * 0.6; // long guns need a wider view
    if (this.h === null) this.h = s.h;
    this.fov ??= tall ? 70 : 60;
    if (s.alive) this.dead = 0;
    else return this.mourn(s, dt, tall);
    this.zoom += (reach - this.zoom) * Math.min(1, dt * 1.5);
    this.h += wrap(s.h - this.h) * Math.min(1, dt * 2.6);
    const behind = wrap(s.h - this.h);
    if (Math.abs(behind) > 1.2) this.h = s.h - Math.sign(behind) * 1.2;
    const a = this.h + this.lookX,
      back = (25 + L * 1.55) * (tall ? 1.28 : 1) * this.zoom,
      up = (12.5 + L * 0.72) * (1 + this.lookY) * (tall ? 1.35 : 1) * this.zoom,
      ahead = (17 + L) * this.zoom,
      y = view.fleet.y(s);
    this.y = this.y === null ? y : this.y + (y - this.y) * Math.min(1, dt * 5);
    const x = s.x - Math.sin(a) * back,
      z = s.z - Math.cos(a) * back,
      fast = (s.boosting ? 7 : 0) + (s.charge > 0 ? 12 : 0);
    this.fov += ((tall ? 70 : 60) + fast - this.fov) * Math.min(1, dt * 4);
    camera.fov = this.fov;
    this.put(x, Math.max(this.y + up, sim.height(x, z) + 5), z, dt);
    camera.lookAt(s.x + Math.sin(a) * ahead, this.y + 3, s.z + Math.cos(a) * ahead);
  }

  /** Your ship is gone: circle slowly around it. Closer and lower when the kraken has it. */
  mourn(s, dt, tall) {
    const { camera, sim } = this.view,
      eaten = s.how === 'kraken';
    if (!this.dead) this.from = camera.position.clone().sub({ x: s.x, y: this.y ?? 0, z: s.z });
    this.dead += dt;
    const k = Math.min(1, this.dead / 1.1),
      ease = k * k * (3 - 2 * k),
      d = (eaten ? 24 + s.len * 1.5 : 32 + s.len * 1.9) * (tall ? 1.35 : 1) + this.dead * 1.6,
      a = Math.atan2(this.from.x, this.from.z) + this.dead * (eaten ? 0.3 : 0.16),
      r = Math.hypot(this.from.x, this.from.z),
      dist = r + (d - r) * ease,
      base = this.y ?? 0,
      up = this.from.y + ((eaten ? 13 : 19) + s.len * 0.7 - this.from.y) * ease,
      x = s.x + Math.sin(a) * dist,
      z = s.z + Math.cos(a) * dist;
    this.fov += ((tall ? 68 : 56) - this.fov) * Math.min(1, dt * 2);
    camera.fov = this.fov;
    this.put(x, Math.max(base + up, sim.height(x, z) + 6), z, dt);
    camera.lookAt(s.x, base + (eaten ? 5 : 2), s.z);
  }

  put(x, y, z, dt) {
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const k = this.calm ? 0 : this.shake * this.shake,
      { t, camera } = this.view;
    camera.position.set(x + Math.sin(t * 61) * k, y + Math.sin(t * 53) * k * 0.8, z + Math.cos(t * 57) * k);
  }
}
