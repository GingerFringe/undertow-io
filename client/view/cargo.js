// Everything small that floats or flies. Each kind is drawn in one go, however many there are.
import * as T from 'three';
import { clamp, rnd, smooth } from '../../shared/math.js';
import { CRATES, DUCK, HULK, PEARL, RELIC, WRECK } from '../../shared/rules.js';
import { C } from '../models/build.js';
import { shipModel } from '../models/ship.js';
import { solidMat } from '../models/materials.js';
import { crownModel, mineModel, skiffModel } from '../models/things.js';
import { SMOKE } from './particles.js';
import { bothSides, shared } from './shaders.js';

const MOST = [130, 120, 70, 16, 40, 2, 4], // of each kind of cargo
  SIGHT = [250, 300, 420, 480, 480, 700, 620], // how far away each kind is still drawn
  DEPTH = [0.45, 0.35, 0.1, 0.2, 0.3, 0.2, -0.6],
  BEAM = 130, // how high the light over the pearl reaches
  SHOTS = 420,
  BOATS = 120,
  MINES = 130;

const matrix = new T.Matrix4(),
  spin = new T.Quaternion(),
  euler = new T.Euler(),
  at = new T.Vector3(),
  size = new T.Vector3();
const place = (x, y, z, k, rx = 0, ry = 0, rz = 0) =>
  matrix.compose(at.set(x, y, z), spin.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), size.setScalar(k));

/** Cannonballs glow in the middle and fade to dark iron at the rim, so they look round. */
function hotIron() {
  const m = new T.MeshLambertMaterial({ color: C('#1d1f24'), emissive: C('#ff6a1f') });
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `float hot = max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0);
      totalEmissiveRadiance *= mix(vec3(0.16, 0.05, 0.03), vec3(1.5, 1.9, 2.4), hot * hot * hot);`,
    );
  };
  return m;
}

/** A pillar of light, so the pearl can be seen from anywhere. */
function lightBeam() {
  const g = new T.CylinderGeometry(2.6, 1.6, BEAM, 20, 1, true).translate(0, BEAM / 2, 0);
  return new T.Mesh(
    bothSides(g),
    new T.ShaderMaterial({
      uniforms: { uTime: shared.uTime },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec3 vP; varying float vF;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.);
          vP = position;
          vF = abs(dot(normalize((modelMatrix * vec4(normal, 0.)).xyz), normalize(cameraPosition - w.xyz)));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `uniform float uTime; varying vec3 vP; varying float vF;
        void main() {
          float up = vP.y / ${BEAM}.;
          gl_FragColor = vec4(vec3(1., .52, .9) * vF * vF * (1. - up) * (.42 + .08 * sin(uTime * 3. + vP.y * .2)), 1.);
        }`,
    }),
  );
}

export class Cargo {
  /** models: one for each kind of cargo, see CARGO in client/models/things.js. */
  constructor(view, models) {
    this.view = view;
    this.grown = new WeakMap(); // new cargo bobs up instead of popping in
    this.colors = {};
    const many = (geo, mat, n, shadow = false) => {
      const m = new T.InstancedMesh(geo, mat, n);
      m.frustumCulled = false;
      m.castShadow = shadow;
      m.count = 0;
      view.add(m);
      return m;
    };
    this.kinds = models.map((g, k) => many(g, solidMat(), MOST[k], true));
    this.shots = many(new T.IcosahedronGeometry(0.62, 2), hotIron(), SHOTS);
    this.mines = many(mineModel(), solidMat(), MINES);
    this.boats = many(skiffModel(), solidMat(), BOATS, true);
    for (let i = 0; i < BOATS; i++) this.boats.setColorAt(i, new T.Color(1, 1, 1));
    // Old galleons that rise during a surge.
    this.wrecks = Array.from({ length: 3 }, () => {
      const m = new T.Mesh(shipModel('galleon').geo, solidMat('#5f7a6c', { color: C('#8fa898'), vertexColors: true }));
      m.castShadow = true;
      m.visible = false;
      view.add(m);
      return m;
    });
    this.crown = new T.Mesh(crownModel(), solidMat());
    this.crown.material.userData.uGlow.value = 0.35;
    this.ropes = Array.from({ length: 3 }, () => {
      const l = new T.Line(
        new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3)),
        new T.LineBasicMaterial({ color: C('#ffe6b0') }),
      );
      l.frustumCulled = false;
      view.add(l);
      return l;
    });
    this.beam = lightBeam();
    this.beam.renderOrder = 6;
    view.add(this.crown, this.beam);
  }

  update(dt) {
    this.drawCargo(dt);
    this.drawShots(dt);
    this.drawBoats(dt);
    this.drawMines();
    this.drawWrecks(dt);
    this.drawCrown();
    this.drawBeam();
    this.drawRopes();
  }

  drawCargo(dt) {
    const { view } = this,
      { sim, t } = view,
      count = MOST.map(() => 0),
      put = (k, ...where) => {
        if (count[k] < MOST[k]) this.kinds[k].setMatrixAt(count[k]++, place(...where));
      };
    for (const l of sim.loot) {
      if (l.wait > 0 || l.dead) {
        this.grown.delete(l);
        continue;
      }
      const { k } = l,
        near = view.inView(l.x, l.z, 10, SIGHT[k]);
      if (!near) continue;
      const age = Math.min(1, (this.grown.get(l) ?? 0.02) + dt * 2),
        y = sim.height(l.x, l.z),
        big = k === WRECK || k === HULK || k === DUCK,
        sway = big ? 0.07 : k === CRATES ? 0.12 : 0.22,
        sx = (sim.height(l.x + 3, l.z) - y) / 3,
        sz = (sim.height(l.x, l.z + 3) - y) / 3,
        h = l.h + (k === RELIC ? t : t * (big ? 0.04 : 0.12)),
        sn = Math.sin(h),
        cs = Math.cos(h),
        fading = l.ttl < 2 ? clamp(l.ttl / 2, 0.01, 1) : 1;
      this.grown.set(l, age);
      put(
        k,
        l.x,
        y + DEPTH[k],
        l.z,
        age * fading * (1 + Math.max(0, l.hit) * 0.5) * Math.min(1, near),
        -(sx * sn + sz * cs) + Math.sin(t * 1.1 + l.id) * sway,
        h,
        sx * cs - sz * sn + Math.cos(t * 0.9 + l.id) * sway,
      );
      if (big && Math.random() < dt * 2.5 && view.near(l.x, l.z, 170))
        view.water.dab(l.x + rnd(-1, 1) * l.wid, l.z + rnd(-1, 1) * l.wid, 4 + l.wid * 0.6, 0.4, 2.2, 2);
    }
    const { own } = sim.pearl;
    if (own?.alive && !own.away) put(PEARL, own.x, view.fleet.y(own) + 4 + own.wid, own.z, 0.62, 0, own.h, 0);
    for (const s of sim.ships) {
      if (!s.alive || !s.relics || !view.inView(s.x, s.z, 20, 300)) continue;
      for (let i = 0; i < s.relics; i++) {
        const f = -s.len * 0.42 + i * 2.6;
        put(
          RELIC,
          s.x + Math.sin(s.h) * f,
          view.fleet.y(s) + 3.2 + s.wid * 0.7,
          s.z + Math.cos(s.h) * f,
          0.5,
          0,
          t * 2 + i,
        );
      }
    }
    this.kinds.forEach((m, k) => {
      m.count = count[k];
      view.fresh(m.instanceMatrix, count[k]);
    });
  }

  drawShots(dt) {
    const { view } = this;
    let n = 0;
    for (const b of view.sim.balls) {
      if (b.kind === 'fire' || n >= SHOTS || !view.inView(b.x, b.z, 8, 460)) continue;
      this.shots.setMatrixAt(n++, place(b.x, b.y, b.z, b.size * (b.size < 0.7 ? 1.15 : 1)));
      if (b.size > 0.7 && Math.random() < dt * 40)
        view.particles.puff(b.x, b.y, b.z, {
          life: 0.45 + b.size * 0.15,
          from: 0.8 * b.size,
          to: 1.8 * b.size,
          color: SMOKE,
          a: 0.24,
        });
    }
    this.shots.count = n;
    view.fresh(this.shots.instanceMatrix, n);
  }

  drawBoats(dt) {
    const { view } = this,
      { sim, t } = view;
    let n = 0;
    for (const k of sim.skiffs) {
      if (n >= BOATS || !view.inView(k.x, k.z, 8, 380)) continue;
      const y = sim.height(k.x, k.z) + 0.15;
      this.boats.setMatrixAt(
        n,
        place(k.x, y, k.z, 1, Math.sin(t * 3 + k.id) * 0.08, k.h, Math.cos(t * 2.6 + k.id) * 0.1),
      );
      this.boats.setColorAt(n++, this.color(view.flagOf(k.own)));
      if (Math.random() < dt * 9 && view.near(k.x, k.z, 160))
        view.water.dab(k.x - Math.sin(k.h) * 2, k.z - Math.cos(k.h) * 2, 2.2, 0.35, 1.4, 1.5);
    }
    this.boats.count = n;
    view.fresh(this.boats.instanceMatrix, n);
    view.fresh(this.boats.instanceColor, n);
  }

  color(hex) {
    return (this.colors[hex] ??= C(hex));
  }

  drawMines() {
    const { view } = this;
    let n = 0;
    for (const m of view.sim.mines)
      if (n < MINES && view.inView(m.x, m.z, 5, 320))
        this.mines.setMatrixAt(n++, place(m.x, view.sim.height(m.x, m.z) + 0.3, m.z, 1));
    this.mines.count = n;
    view.fresh(this.mines.instanceMatrix, n);
  }

  drawWrecks(dt) {
    const { view } = this;
    this.wrecks.forEach((m, i) => {
      const w = view.sim.wrecks[i];
      m.visible = !!w;
      if (!w) return;
      const up = smooth(0, 4, w.life - w.t) * smooth(0, 5, w.t);
      m.position.set(w.x, view.sim.height(w.x, w.z) - 14 + up * 11.5, w.z);
      m.rotation.set(-0.32, w.h, 0.3, 'YXZ');
      if (Math.random() < dt * 9) view.water.dab(w.x + rnd(-8, 8), w.z + rnd(-8, 8), 7, 0.5, 2, 3);
    });
  }

  /** The crown floats over the richest captain, unless that is you. */
  drawCrown() {
    const { view } = this,
      s = view.sim.leader;
    this.crown.visible = !!s && !view.stage.on && s !== view.focus && !s.away && !(s.cloak > 0.6);
    if (!this.crown.visible) return;
    this.crown.position.set(s.x, view.fleet.y(s) + 8 + s.len * 1.75, s.z);
    this.crown.rotation.y = view.t;
  }

  drawBeam() {
    const { view } = this,
      P = view.sim.pearl,
      at = P.own || P;
    this.beam.visible = P.state !== 'none' && !view.stage.on;
    if (this.beam.visible) this.beam.position.set(at.x, view.sim.height(at.x, at.z), at.z);
  }

  drawRopes() {
    const { view } = this,
      { sim } = view,
      towing = sim.ships.filter(s => s.tow && s.alive && !s.away);
    this.ropes.forEach((l, i) => {
      const s = towing[i];
      l.visible = !!s;
      if (!s) return;
      const p = l.geometry.attributes.position,
        { e } = s.tow;
      p.setXYZ(0, s.x, sim.height(s.x, s.z) + 3, s.z);
      p.setXYZ(1, e.x, sim.height(e.x, e.z) + 3, e.z);
      p.needsUpdate = true;
    });
  }
}
