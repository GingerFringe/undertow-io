// Ships on screen: their models, how they ride the waves, wakes, damage smoke and going down.
import * as T from 'three';
import { clamp, rnd, wrap } from '../../shared/math.js';
import { SHIPS } from '../../shared/ships.js';
import { SKIN } from '../../shared/skins.js';
import { C } from '../models/build.js';
import { shipMat, shipPrograms } from '../models/materials.js';
import { isBuilt, shipModel } from '../models/ship.js';
import { KrakenView } from './kraken.js';
import { FIRE, SOOT, SPRAY } from './particles.js';

const SINK_TIME = 5;

export class Fleet {
  constructor(view) {
    this.view = view;
    this.models = new Map();
    this.room = 1; // new kinds of ships that may be built in this frame
    this.looks = shipPrograms().map(m => new T.Mesh(new T.BufferGeometry(), m));
    view.expect(this.looks.shift());
  }

  /** Skins and ghosts come after the first picture. */
  expectLooks() {
    for (const look of this.looks) this.view.expect(look);
  }

  reset() {
    for (const id of this.models.keys()) this.remove(id);
  }

  remove(id) {
    const m = this.models.get(id);
    this.view.scene.remove(m.mesh);
    m.mesh.material.dispose();
    this.models.delete(id);
  }

  /** The model for a ship, rebuilt when its kind or looks changed. None yet while it is out of sight, or has to wait. */
  model(s, star) {
    const old = this.models.get(s.id),
      { view } = this,
      // Drawing a skin or a ghost before the graphics chip knows how would freeze the page.
      plain = !view.whole && s !== star && !!(s.skin || SHIPS[s.kind].cloak),
      look = plain ? 'plain' : `${s.kind} ${s.color} ${s.skin} ${s.team}`;
    if (old && old.look === look) return old;
    if (s !== star) {
      if (!old && !view.near(s.x, s.z) && !view.inView(s.x, s.z, 40, 1100)) return;
      if (!isBuilt(s.kind) && --this.room < 0) return old;
    }
    const g = shipModel(s.kind),
      mesh = new T.Mesh(g.geo, shipMat(plain ? { ...s, skin: '' } : s));
    if (plain) mesh.material.transparent = false;
    mesh.castShadow = mesh.receiveShadow = true;
    let turret = null;
    if (g.turret) {
      turret = new T.Mesh(g.turret, mesh.material);
      turret.castShadow = true;
      turret.position.set(0, g.ty, g.tz);
      mesh.add(turret);
    }
    const wake = SKIN[s.skin]?.look?.wake,
      fresh = { roll: 0, pitch: 0, y: null, flash: 0, wake: 0, smoke: 0, sinking: 0, spin: false, face: 0, opacity: 1 },
      m = { ...fresh, ...old, look, mesh, turret, sparkle: wake ? C(wake).multiplyScalar(1.4) : null };
    if (old) this.remove(s.id);
    this.view.scene.add(mesh);
    this.models.set(s.id, m);
    return m;
  }

  /** Height a ship is drawn at. */
  y(s) {
    return this.models.get(s.id)?.y ?? this.view.sim.height(s.x, s.z);
  }

  /** star: the one the camera follows. */
  update(ships, star, dt) {
    const seen = new Set();
    this.room = 1;
    this.star = star;
    for (const s of ships) {
      if (s.away) continue;
      seen.add(s.id);
      const m = this.model(s, star);
      if (!m) continue;
      this.ride(s, m, dt);
      if (s.alive) this.sail(s, m, dt);
      else this.sink(s, m, dt);
    }
    for (const id of this.models.keys()) if (!seen.has(id)) this.remove(id);
  }

  /** Tilt with the water under the bow, stern and sides. */
  ride(s, m, dt) {
    const { sim } = this.view,
      L = s.len * 0.8,
      W = s.wid,
      sn = Math.sin(s.h),
      cs = Math.cos(s.h),
      bow = sim.height(s.x + sn * L, s.z + cs * L),
      stern = sim.height(s.x - sn * L, s.z - cs * L),
      right = sim.height(s.x - cs * W, s.z + sn * W),
      left = sim.height(s.x + cs * W, s.z - sn * W),
      y = (bow + stern + right + left) / 4,
      lift = s.boosting || s.charge > 0 ? 0.05 : 0;
    m.y = m.y === null ? y : m.y + (y - m.y) * Math.min(1, dt * 11);
    m.pitch += (Math.atan2(stern - bow, 2 * L) * 0.85 - lift - m.pitch) * Math.min(1, dt * 7);
    m.roll += (Math.atan2(left - right, 2 * W) * 0.55 - s.w * 0.16 - m.roll) * Math.min(1, dt * 4);
  }

  sail(s, m, dt) {
    const { view } = this,
      { mesh } = m;
    m.sinking = 0;
    m.spin = false;
    mesh.visible = s === this.star || !!view.inView(s.x, s.z, 40, 1100); // on a new sea the camera has yet to get there
    mesh.position.set(s.x, m.y, s.z);
    mesh.rotation.set(m.pitch, s.h, m.roll, 'YXZ');
    m.flash = Math.max(0, m.flash - dt * 5);
    mesh.material.userData.uFlash.value = m.flash;
    if (m.turret) {
      const g = s.mounts.find(q => q.m.at === 'top'),
        e = g && g.aim && g.aim.e,
        want = e ? Math.atan2(e.x - s.x, e.z - s.z) - s.h : 0;
      m.face += wrap(want - m.face) * Math.min(1, dt * 9);
      m.turret.rotation.y = m.face;
    }
    if (SHIPS[s.kind].cloak) this.cloak(s, m, dt);
    if (m.opacity < 0.3 && s !== view.focus) return; // a ghost leaves no trace
    if (!view.near(s.x, s.z, 230)) return;
    this.wake(s, m, dt);
    if (s.hp < s.maxHp * 0.5) this.burn(s, m, dt);
  }

  cloak(s, m, dt) {
    const me = this.view.focus,
      far = me && s !== me && Math.hypot(s.x - me.x, s.z - me.z) > 42,
      want = s.cloak <= 0.6 ? 1 : s === me ? 0.4 : far ? 0 : 0.25;
    m.opacity += (want - m.opacity) * Math.min(1, dt * 4);
    m.mesh.material.opacity = m.opacity;
    m.mesh.castShadow = m.opacity > 0.6;
    if (m.opacity <= 0.02) m.mesh.visible = false;
  }

  wake(s, m, dt) {
    m.wake -= dt * (0.4 + s.fwd / 22);
    if (m.wake > 0 || s.fwd < 2) return;
    m.wake = 0.075;
    const { water, particles } = this.view,
      L = s.len * 0.8,
      W = s.wid,
      sn = Math.sin(s.h),
      cs = Math.cos(s.h),
      v = clamp(s.fwd / 34, 0.15, 1.5),
      fast = s.boosting || s.charge > 0;
    water.dab(s.x - sn * L * 1.1, s.z - cs * L * 1.1, W * 2, 0.42 * v, 3.2, 1.7);
    for (const q of [-1, 1]) {
      const x = s.x + sn * L * 0.6 - cs * W * q * 0.9,
        z = s.z + cs * L * 0.6 + sn * W * q * 0.9;
      water.dab(x, z, W * 1.1, 0.34 * v, 1.7, 2.2, -cs * q * 5 * v, sn * q * 5 * v);
      if (fast && Math.random() < 0.8)
        particles.puff(s.x + sn * L * 1.1 - cs * q * W * 0.5, m.y + 0.8, s.z + cs * L * 1.1 + sn * q * W * 0.5, {
          vx: sn * 9 - cs * q * 7,
          vz: cs * 9 + sn * q * 7,
          vy: rnd(4, 8),
          g: 20,
          life: 0.65,
          from: 0.8,
          to: 2.6,
          color: SPRAY,
          a: 0.6,
        });
    }
    if (!this.view.flourish.trail(s, m.y) && m.sparkle && Math.random() < 0.75)
      particles.puff(s.x - sn * L * rnd(0.4, 1.1) + cs * rnd(-W, W), m.y + rnd(1, 5), s.z - cs * L - sn * rnd(-W, W), {
        vx: rnd(-2, 2),
        vz: rnd(-2, 2),
        vy: rnd(-1, 2.5),
        life: rnd(0.9, 1.9),
        from: 0.75,
        to: 0.3,
        color: m.sparkle,
        a: 0.85,
        glow: 1,
      });
  }

  /** Smoke under half health, flames under a quarter. */
  burn(s, m, dt) {
    const hp = s.hp / s.maxHp,
      { particles } = this.view;
    m.smoke -= dt;
    if (m.smoke > 0) return;
    m.smoke = 0.07 + hp * 0.25;
    particles.puff(s.x + rnd(-1, 1), m.y + 3, s.z + rnd(-1, 1), {
      vy: rnd(4, 7),
      vx: 2,
      life: 1.8,
      from: 1.5,
      to: 6,
      color: SOOT,
      a: 0.5 * (1 - hp),
    });
    if (hp < 0.25)
      particles.puff(s.x + rnd(-1.5, 1.5), m.y + 2.6, s.z + rnd(-1.5, 1.5), {
        vy: 5,
        life: 0.45,
        from: 2.6,
        to: 0.4,
        color: FIRE,
        a: 0.9,
        glow: 1,
      });
  }

  /** This one goes round and round on its way down, see flourish.js. */
  spin(s) {
    const m = this.models.get(s.id);
    if (m) m.spin = true;
  }

  sink(s, m, dt) {
    const { mesh } = m,
      { view } = this;
    m.sinking += dt;
    const t = m.sinking;
    if (s.how === 'kraken') {
      const k = KrakenView.haul(t, s.len);
      mesh.position.set(s.x, m.y + k.y, s.z);
      mesh.rotation.set(m.pitch + k.pitch, s.h, m.roll + k.roll, 'YXZ');
      mesh.visible = !k.gone;
      return;
    }
    mesh.position.set(s.x, m.y - t * t * 1.3 - t * 0.6, s.z);
    mesh.rotation.set(m.pitch - t * 0.22, s.h + (m.spin ? t * t * 1.6 : 0), m.roll + t * 0.3, 'YXZ');
    mesh.visible = t < SINK_TIME;
    if (t < 2.5 && Math.random() < dt * 20) view.water.dab(s.x + rnd(-6, 6), s.z + rnd(-6, 6), 5, 0.6, 2, 3);
  }
}
