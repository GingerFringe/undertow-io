// The trails and sinking effects from shared/extras.js. Everyone sees them, and they never change what happens.
import * as T from 'three';
import { TAU, pick, rnd } from '../../shared/math.js';
import { C } from '../models/build.js';
import { BUBBLE, COIN, FLAKE, LANTERN, PETAL, SKULL, SOOT, STAR, WHITE } from './particles.js';
import { OUTPUT } from './shaders.js';

const paint = (...list) => list.map(c => C(c)),
  PARTY = paint('#ff3b4e', '#ffc21f', '#27a9ff', '#2fd873', '#ff52c8', '#8f5bff'),
  RAINBOW = paint('#ff2f43', '#ff8a1c', '#ffe02e', '#31d158', '#2b8fff', '#9a4dff'),
  PINKS = paint('#ffc4d8', '#ff9dbd', '#fff0f5'),
  FOAMY = paint('#d8f7ff', '#bfeaff', '#f2fdff'),
  GOLDEN = paint('#ffc933', '#ffe07a', '#f0a51e'),
  NIGHT = paint('#dfe9ff', '#9db8ff', '#ffffff'),
  BLAZE = paint('#ff4b12', '#ff8a1f', '#ffd044'),
  PAPER = paint('#ff9a3a', '#ff7f3d', '#ffb64a'),
  CANDLE = C('#ffb04a').multiplyScalar(1.7),
  GHOSTLY = C('#8dffb0').multiplyScalar(1.5),
  MURK = C('#3c8a5a'),
  TEAL = C('#1fd9c8').multiplyScalar(1.3),
  VIOLET = C('#7a4dff').multiplyScalar(1.4),
  COMET = C('#86a8ff').multiplyScalar(1.8);

/**
 * One moment of a trail, about 15 times a second at full speed. p: the particles.
 * at(back, side) gives a point on the water: back 1 is the stern, side -1 and 1 are the edges of the ship.
 */
const TRAILS = {
  bubbles(p, at) {
    for (let i = 0; i < 3; i++) {
      const size = rnd(0.7, 2);
      p.puff(...at(rnd(0.7, 1.25), rnd(-1.1, 1.1), rnd(0.2, 1.2)), {
        vx: rnd(-1.5, 1.5),
        vz: rnd(-1.5, 1.5),
        vy: rnd(1.5, 4.5),
        drag: 0.5,
        life: rnd(1.2, 2.6),
        from: size * 0.5,
        to: size * 1.3,
        color: pick(FOAMY),
        a: 0.85,
        shape: BUBBLE,
      });
    }
  },
  blossom(p, at) {
    for (let i = 0; i < 3; i++)
      p.puff(...at(rnd(0.2, 1.1), rnd(-1, 1), rnd(2, 8)), {
        vx: rnd(-3, 3),
        vz: rnd(-3, 3),
        vy: rnd(-0.5, 2),
        g: 1.6,
        drag: 0.3,
        life: rnd(1.8, 3),
        from: 1.4,
        to: 1.2,
        color: pick(PINKS),
        a: 1,
        shape: PETAL,
        spin: rnd(-0.7, 0.7),
      });
  },
  fire(p, at) {
    for (const side of [-0.75, 0, 0.75]) {
      const hot = Math.random();
      p.puff(...at(rnd(0.95, 1.2), side + rnd(-0.3, 0.3), 0.5), {
        vx: rnd(-1, 1),
        vz: rnd(-1, 1),
        vy: rnd(1, 4.5),
        life: rnd(0.8, 1.7),
        from: rnd(2.6, 4.2),
        to: 0.9,
        color: BLAZE[(hot * 3) | 0],
        a: 1,
      });
      if (hot < 0.5)
        p.puff(...at(1.1, side, 0.8), {
          vy: rnd(4, 9),
          life: rnd(0.5, 1.2),
          from: 1.5,
          to: 0.5,
          color: BLAZE[2],
          a: 1,
        });
    }
    if (Math.random() < 0.3)
      p.puff(...at(1.2, rnd(-1, 1), 2), { vy: 4, life: 1.6, from: 1.6, to: 5.5, color: SOOT, a: 0.3, drag: 0.8 });
  },
  dust(p, at) {
    for (let i = 0; i < 4; i++)
      p.puff(...at(rnd(0.8, 1.25), rnd(-1.2, 1.2), rnd(0.3, 4)), {
        vx: rnd(-1, 1),
        vz: rnd(-1, 1),
        vy: rnd(-0.6, 1.2),
        life: rnd(1.2, 2.8),
        from: i ? rnd(1.1, 1.9) : 3.2,
        to: i ? 0.5 : 1,
        color: pick(GOLDEN),
        a: 1,
        shape: STAR,
        spin: rnd(-0.3, 0.3),
      });
  },
  lanterns(p, at) {
    if (Math.random() < 0.28)
      p.puff(...at(rnd(1, 1.2), rnd(-1.2, 1.2), 1.4), {
        vx: rnd(-1.2, 1.2),
        vz: rnd(-1.2, 1.2),
        vy: rnd(0.5, 2.2),
        drag: 0.25,
        life: rnd(3.2, 5.5),
        from: 3.1,
        to: 2.5,
        color: pick(PAPER),
        a: 1,
        shape: LANTERN,
      });
    for (let i = 0; i < 2; i++)
      p.puff(...at(rnd(0.9, 1.3), rnd(-1.3, 1.3), rnd(0.3, 2)), {
        vy: rnd(0.5, 2.6),
        life: rnd(1, 2.4),
        from: rnd(0.9, 1.8),
        to: 0.3,
        color: CANDLE,
        a: 0.9,
        glow: 1,
      });
  },
  rainbow(p, at, { beat }) {
    // Every other color each time, so that it costs half
    for (let i = beat & 1; i < 6; i += 2)
      p.puff(...at(1.1, (i - 2.5) * 0.36, 0.7), {
        life: 2.1,
        from: 2.1,
        to: 2.5,
        color: RAINBOW[i],
        a: 0.8,
      });
  },
  stars(p, at) {
    for (let i = 0; i < 2; i++)
      p.puff(...at(rnd(0.95, 1.2), rnd(-0.7, 0.7), rnd(0.4, 2)), {
        vx: rnd(-0.6, 0.6),
        vz: rnd(-0.6, 0.6),
        vy: rnd(-0.2, 0.8),
        life: rnd(1.2, 2.2),
        from: 3,
        to: 0.6,
        color: i ? COMET : VIOLET,
        a: 0.75,
      });
    for (let i = Math.random() < 0.5 ? 2 : 3; i > 0; i--)
      p.puff(...at(rnd(0.8, 1.3), rnd(-1.5, 1.5), rnd(0.5, 5)), {
        vy: rnd(-0.5, 1),
        life: rnd(1, 2.6),
        from: rnd(1.5, 3.4),
        to: 0.7,
        color: pick(NIGHT),
        a: 1,
        shape: STAR,
        spin: rnd(-0.15, 0.15),
      });
  },
};

/** What happens when somebody goes down. spot: x, y, z and k, the size of the ship: 1 is a small one. */
const BOOMS = {
  confetti(f, { x, y, z, k }) {
    const p = f.view.particles;
    f.view.sound('firework', x, z);
    for (let i = 0; i < 90; i++) {
      const a = rnd(0, TAU),
        v = rnd(2, 15) * k;
      p.puff(x, y + 3, z, {
        vx: Math.cos(a) * v,
        vz: Math.sin(a) * v,
        vy: rnd(14, 38) * Math.sqrt(k),
        g: 13,
        drag: 1.1,
        life: rnd(2, 3.6),
        from: 1.5,
        to: 1.3,
        color: pick(PARTY),
        a: 1,
        shape: FLAKE,
        spin: rnd(-1.6, 1.6),
      });
    }
  },
  jolly(f, { x, y, z, k }) {
    const p = f.view.particles,
      size = 7 + 5 * k;
    p.puff(x, y + 4, z, {
      vy: 7.5,
      drag: 0.35,
      life: 3.2,
      from: size * 0.5,
      to: size * 1.5,
      color: GHOSTLY,
      a: 0.95,
      shape: SKULL,
    });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      p.puff(x + Math.cos(a) * 3, y + 1, z + Math.sin(a) * 3, {
        vx: Math.cos(a) * 11 * k,
        vz: Math.sin(a) * 11 * k,
        vy: rnd(1, 5),
        drag: 1.3,
        life: rnd(1.6, 2.8),
        from: 3,
        to: 8 * k,
        color: MURK,
        a: 0.5,
      });
    }
  },
  rockets(f, { x, y, z, k }) {
    const from = { x, y, z },
      order = [...PARTY].sort(() => Math.random() - 0.5);
    for (let i = 0; i < 4; i++)
      f.view.fireworks.fire({
        x: from.x + rnd(-9, 9) * k,
        z: from.z + rnd(-9, 9) * k,
        y: from.y,
        up: rnd(20, 40),
        close: true,
        t: -i * 0.28,
        color: order[i],
      });
  },
  treasure(f, { x, y, z, k }) {
    const p = f.view.particles;
    for (let i = 0; i < 80; i++) {
      const a = rnd(0, TAU),
        v = rnd(1, 12) * k;
      p.puff(x, y + 2, z, {
        vx: Math.cos(a) * v,
        vz: Math.sin(a) * v,
        vy: rnd(16, 40) * Math.sqrt(k),
        g: 25,
        life: rnd(1.5, 2.9),
        from: 1.7,
        to: 1.6,
        color: pick(GOLDEN),
        a: 1,
        shape: COIN,
        spin: rnd(-1.4, 1.4),
      });
    }
    f.sparkles(x, y + 2, z, 24, { wide: 12, low: 12, high: 34, colors: GOLDEN });
  },
  bolt(f, { x, y, z, k }) {
    const { view } = f,
      strike = i => {
        if (!view.rig.calm) {
          view.sky.strike(x + rnd(-3, 3), z + rnd(-3, 3), y, view.camera);
          view.flash(x, y + 6, z, 15);
        }
        f.sparkles(x, y + 2, z, 26, { wide: 17 * k, low: 6, high: 24, colors: NIGHT });
        if (!i) view.sound('thunder', x, z);
      };
    for (const i of view.rig.calm ? [0] : [0, 1, 2]) f.later(i * 0.34, () => strike(i));
  },
  vortex(f, { x, y, z, k, s }) {
    const { view } = f,
      wide = 16 * k;
    view.fleet.spin(s);
    f.pools[(f.beat = f.beat + 1) % 2].open(x, z, wide * 1.15, 3.3);
    f.during(3.1, t => {
      // Light runs down the spiral, and the sea foams around it
      const grown = Math.min(1, t * 2),
        puff = view.particles.puff.bind(view.particles);
      for (let i = 0; i < 4; i++) {
        const far = (i + Math.random()) / 4, // 1: the rim
          r = wide * (0.25 + 0.9 * far) * grown,
          a = ((i % 3) / 3) * TAU - t * 5 + far * 2.6,
          cos = Math.cos(a),
          sin = Math.sin(a),
          px = x + cos * r,
          pz = z + sin * r;
        puff(px, view.sim.height(px, pz) + 1.4, pz, {
          vx: -cos * r * 0.7 + sin * r * 2.1,
          vz: -sin * r * 0.7 - cos * r * 2.1,
          vy: -0.5,
          life: 0.75,
          from: 1.6 + 2 * far,
          to: 0.8,
          color: i % 3 ? (i % 3 === 1 ? TEAL : VIOLET) : WHITE,
          a: 0.95,
          shape: Math.random() < 0.25 ? STAR : 0,
        });
        if (far > 0.8) view.water.dab(px, pz, 5, 0.85, 1.2, 1, sin * r * 1.5, -cos * r * 1.5);
      }
    });
    f.later(3.1, () => {
      view.effects.spray(x, z, 2.6);
      f.sparkles(x, y + 1, z, 60, { wide: 12, low: 16, high: 40, colors: [TEAL, VIOLET, WHITE] });
    });
  },
};

/** A small whirlpool, lying on the waves. */
class Pool {
  constructor(view) {
    this.view = view;
    this.t = this.life = 0;
    const g = new T.RingGeometry(0.001, 1, 28, 7);
    g.rotateX(-Math.PI / 2);
    this.flat = g.attributes.position.array.slice();
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uT: { value: 0 }, uK: { value: 0 } },
        vertexShader: `attribute vec2 flat2; varying vec2 vP;
          void main() { vP = flat2; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform float uT, uK; varying vec2 vP;
          void main() {
            float r = length(vP), a = atan(vP.y, vP.x), turn = a * 3. + log(r + .04) * 6.5 + uT * 15.;
            float band = smoothstep(.1, .95, sin(turn)), thin = smoothstep(.72, 1., sin(turn + 2.1));
            vec3 c = mix(vec3(.004, .012, .05), vec3(.01, .16, .24), smoothstep(.15, .95, r));
            c = mix(c, vec3(.05, .75, .68), band * smoothstep(.1, .5, r) * .75);
            c = mix(c, vec3(.36, .16, 1.), thin * smoothstep(.12, .45, r) * .9);
            c = mix(c, vec3(.9, 1., .98), smoothstep(.78, .95, r + .07 * sin(turn * 2.)) * .8);
            gl_FragColor = vec4(c, 1.);
            ${OUTPUT}
            gl_FragColor.a = uK * smoothstep(1., .9, r + .05 * sin(a * 9. + uT * 4.));
          }`,
      }),
    );
    const xz = new Float32Array((this.flat.length / 3) * 2);
    for (let i = 0; i < xz.length / 2; i++) xz.set([this.flat[i * 3], this.flat[i * 3 + 2]], i * 2);
    g.setAttribute('flat2', new T.BufferAttribute(xz, 2));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    view.add(this.mesh);
  }

  open(x, z, size, life) {
    Object.assign(this, { x, z, size, life, t: 0 });
  }

  update(dt) {
    const { mesh, view, flat } = this;
    this.t += dt;
    mesh.visible = this.t < this.life;
    if (!mesh.visible) return;
    const p = mesh.geometry.attributes.position,
      grown = this.size * Math.min(1, 0.25 + this.t * 1.7);
    for (let i = 0; i < p.count; i++) {
      const px = this.x + flat[i * 3] * grown,
        pz = this.z + flat[i * 3 + 2] * grown;
      p.setXYZ(i, px, view.sim.height(px, pz) + 0.45, pz);
    }
    p.needsUpdate = true;
    mesh.material.uniforms.uT.value = this.t;
    mesh.material.uniforms.uK.value = Math.min(1, this.t * 4, (this.life - this.t) * 2);
  }
}

export class Flourish {
  constructor(view) {
    this.view = view;
    this.jobs = [];
    this.beat = 0;
    this.pools = [new Pool(view), new Pool(view)];
  }

  reset() {
    this.jobs = [];
    for (const pool of this.pools) pool.life = 0;
  }

  later(t, go) {
    this.jobs.push({ t: -t, go });
  }
  /** Call step(t) 30 times a second, for so many seconds. */
  during(seconds, step) {
    this.jobs.push({ t: 0, seconds, step, due: 0 });
  }

  update(dt) {
    for (const pool of this.pools) pool.update(dt);
    this.jobs = this.jobs.filter(j => {
      j.t += dt;
      if (!j.step) return j.t < 0 || void j.go();
      for (; j.due < j.t && j.due < j.seconds; j.due += 1 / 30) j.step(j.due);
      return j.t < j.seconds;
    });
  }

  /** n stars jumping up from a point. */
  sparkles(x, y, z, n, { wide, low, high, colors }) {
    for (let i = 0; i < n; i++)
      this.view.particles.puff(x, y, z, {
        vx: rnd(-wide, wide),
        vz: rnd(-wide, wide),
        vy: rnd(low, high),
        g: 25,
        life: rnd(0.8, 1.9),
        from: rnd(1.8, 3.4),
        to: 0.8,
        color: pick(colors),
        a: 1,
        shape: STAR,
        spin: rnd(-0.4, 0.4),
      });
  }

  /** s: the ship. y: how high it rides. Returns whether it has a trail of its own. */
  trail(s, y) {
    const draw = TRAILS[s.trail];
    if (!draw) return false;
    this.beat++;
    // People who turned motion off get a calmer one.
    if (this.view.rig.calm && this.beat % 3) return true;
    const sn = Math.sin(s.h),
      cs = Math.cos(s.h),
      L = s.len * 0.8,
      W = s.wid,
      at = (back, side, up) => [s.x - sn * L * back + cs * W * side, y + up, s.z - cs * L * back - sn * W * side];
    draw(this.slipping(s, sn, cs), at, this);
    return true;
  }

  /** On the title page the ship only seems to sail fast. Its trail has to move instead. */
  slipping(s, sn, cs) {
    const { stage, particles } = this.view;
    if (!stage.on || s !== stage.ship) return particles;
    return {
      puff: (x, y, z, o) => particles.puff(x, y, z, { ...o, vx: (o.vx || 0) - sn * 14, vz: (o.vz || 0) - cs * 14 }),
    };
  }

  /** s goes down, sunk by someone with this effect. Returns false when that is nothing special. */
  boom(s, id) {
    const draw = BOOMS[id];
    if (!draw || !this.view.near(s.x, s.z, 420)) return false;
    draw(this, { s, x: s.x, y: this.view.sim.height(s.x, s.z), z: s.z, k: 0.75 + s.len / 26 });
    return true;
  }
}
