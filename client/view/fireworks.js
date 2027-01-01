// Fireworks: for the winner of a battle royale, and over every sea around New Year.
import { Vector3 } from 'three';
import { TAU, pick, rnd } from '../../shared/math.js';
import { C } from '../models/build.js';
import { FIRE, SMOKE, STAR } from './particles.js';

const COLORS = ['#ff2b45', '#ffb020', '#22b8ff', '#2bff7a', '#ff3fd0', '#8a4dff'].map(c => C(c).multiplyScalar(1.5)),
  RISE = 1.5, // seconds from the water to the bang
  SPARKS = 64,
  at = new Vector3();

/** The last day of the year and the first two of the next, by the player's own clock. */
export const newYear = (day = new Date()) => {
  const date = (day.getMonth() + 1) * 100 + day.getDate();
  return date === 1231 || date === 101 || date === 102;
};

export class Fireworks {
  constructor(view) {
    this.view = view;
    this.rockets = [];
    this.left = 0; // seconds of celebration still to come
    this.wait = 3;
    this.party = newYear();
  }

  celebrate(seconds) {
    this.left = seconds;
    this.wait = 0;
  }

  update(dt) {
    this.left -= dt;
    if ((this.left > 0 || this.party) && (this.wait -= dt) < 0) {
      this.wait = this.left > 0 ? rnd(0.25, 0.6) : rnd(3, 8);
      this.launch();
    }
    this.rockets = this.rockets.filter(r => this.climb(r, dt));
  }

  /** The bang belongs in the upper part of the picture, wherever the camera looks. The rocket starts right below it. */
  launch() {
    const { camera, sim } = this.view,
      far = rnd(190, 330);
    at.set(rnd(-0.8, 0.8), rnd(0.35, 0.8), 0.5)
      .unproject(camera)
      .sub(camera.position)
      .setLength(far)
      .add(camera.position);
    const y = sim.height(at.x, at.z);
    this.fire({ x: at.x, z: at.z, y, up: Math.max(38, at.y - y), t: 0, color: pick(COLORS) });
  }

  /** One rocket. close: near the camera, so it stays small and sharp. up: how high. t: seconds since it took off, under 0 when it still has to wait. */
  fire(rocket) {
    this.rockets.push(rocket);
  }

  climb(r, dt) {
    const { particles } = this.view,
      before = r.t;
    r.t += dt;
    if (r.t < 0) return true;
    const k = Math.min(1, r.t / RISE),
      y = r.y + r.up * k * (2 - k); // slower and slower
    if (((before * 30) | 0) !== ((r.t * 30) | 0))
      particles.puff(r.x, y, r.z, {
        life: 0.5,
        from: r.close ? 1.2 : 2.2,
        to: 0.6,
        color: FIRE,
        a: 0.9,
        g: 9,
        glow: 1,
      });
    if (k < 1) return true;
    this.bang(r.x, y, r.z, r.color, r.close);
    return false;
  }

  bang(x, y, z, color, close) {
    const { view } = this,
      { particles } = view,
      second = Math.random() < 0.4 ? pick(COLORS) : color,
      v = close ? rnd(15, 22) : rnd(26, 40);
    view.flash(x, y, z, 14);
    view.sound('firework', x, z);
    for (let i = 0; i < SPARKS; i++) {
      // Spread evenly over a ball
      const up = 1 - (2 * (i + 0.5)) / SPARKS,
        flat = Math.sqrt(1 - up * up),
        a = i * 2.39996,
        s = v * rnd(0.85, 1.1);
      particles.puff(x, y, z, {
        vx: Math.cos(a) * flat * s,
        vy: up * s,
        vz: Math.sin(a) * flat * s,
        life: rnd(1.2, 2),
        from: close ? 2.6 : 6,
        to: close ? 0.9 : 1.6,
        shape: close ? STAR : 0,
        // Light added to a bright sky turns white, so most sparks cover what is behind them and keep their color.
        color: i % 4 ? (i % 2 ? color : second) : FIRE,
        a: 1,
        g: 12,
        drag: 1.3,
        glow: i % 4 ? 0 : 1,
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = rnd(0, TAU);
      particles.puff(x + Math.cos(a) * 6, y, z + Math.sin(a) * 6, {
        life: 2.5,
        from: 8,
        to: 26,
        color: SMOKE,
        a: 0.12,
      });
    }
  }
}
