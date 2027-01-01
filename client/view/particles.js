// Smoke, sparks, spray and flying planks.
import * as T from 'three';
import { TAU, lerp, rnd } from '../../shared/math.js';
import { C } from '../models/build.js';
import { OUTPUT, shared } from './shaders.js';

const MOST = 1500,
  PLANKS = 110;

export const WHITE = C('#ffffff'),
  SPRAY = C('#e6f4f2'),
  FLAME = C('#ff4a12').multiplyScalar(1.7),
  FIRE = C('#ff9a3d').multiplyScalar(2.4),
  SOOT = C('#3a3335'),
  SMOKE = C('#d8cdc4'),
  DUST = C('#b5a58e'),
  GOLD = C('#ffc53d').multiplyScalar(1.8),
  VEIL = C('#a9b6bd'),
  INK = C('#1a1030'),
  GORE = C('#7a1f4e'),
  MEND = C('#7dffa8').multiplyScalar(1.5),
  ROSE = C('#ff8fe6').multiplyScalar(1.8),
  SPARK = C('#a9d4ff').multiplyScalar(2.2);

// What a particle can be instead of smoke or a spark. All but the last two tumble through the air.
export const FLAKE = 2,
  STAR = 3,
  BUBBLE = 4,
  PETAL = 5,
  COIN = 6,
  SKULL = 7,
  LANTERN = 8;

const VERTEX = `attribute vec4 col; attribute vec2 sz; uniform float uH; varying vec4 vC; varying float vS;
void main() {
  vC = col;
  vS = sz.y;
  vec4 p = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * p;
  gl_PointSize = min(sz.x * (sz.y > 1. && sz.y < 2. ? 1.7 : 1.) * uH / max(1., -p.z), uH * .3);
}`;
// sz.y is a random seed. Over 1 means a glowing spark, which adds light instead of covering what is behind it.
// From 2 on, the whole part says which shape it is and the rest how far it has turned.
const FRAGMENT = `uniform sampler2D uNoise; varying vec4 vC; varying float vS;
void main() {
  vec2 q = gl_PointCoord - .5;
  float d = length(q) * 2.;
  if (d > 1.) discard;
  float a, k = 0.;
  if (vS >= 2.) {
    float turn = fract(vS) * 6.283, soft = fwidth(d) * 1.5, light = 1.;
    vec2 p = q * 2.;
    if (vS < 7. && (vS < 4. || vS >= 5.)) p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
    float tip = .35 + .65 * abs(cos(turn * 3.)); // seen from the side, flat things are thin
    if (vS < 3.) { a = max(abs(p.x) * 1.5, abs(p.y) * .95 / tip); light = .7 + .45 * tip; }
    else if (vS < 4.) { a = pow(abs(p.x), .55) + pow(abs(p.y), .55); light = 1.6 - a * .6; }
    else if (vS < 5.) { a = d / .9; light = mix(.5, 1.35, smoothstep(.55, .9, d)) + smoothstep(.3, .1, length(p - vec2(-.35, -.35))) * 2.; }
    else if (vS < 6.) { p.x /= tip; a = length(p * vec2(1.35, .85) + vec2(p.y * p.y * .5, 0.)) + .28 * smoothstep(.3, .0, abs(p.x)) * smoothstep(.35, .9, p.y); light = .82 + .3 * p.y + .2 * tip; }
    else if (vS < 7.) { p.x /= tip; float r = length(p); a = r / .9; light = .75 + .5 * tip - .35 * smoothstep(.5, .6, r) * smoothstep(.75, .65, r); }
    else if (vS >= 8.) {
      float box = length(max(abs(p) - vec2(.24, .32), 0.)) - .24, cap = max(abs(p.x) - .34, abs(abs(p.y) - .64) - .08);
      a = 1. + min(box, cap);
      light = cap < box ? .22 : .55 + 1.9 * exp(-5. * dot(p - vec2(0., .12), p - vec2(0., .12))) + .12 * cos(p.y * 26.);
    }
    else {
      float hole = min(length((p - vec2(-.29, -.06)) * vec2(1., .9)) - .2, length((p - vec2(.29, -.06)) * vec2(1., .9)) - .2);
      hole = min(hole, max(abs(p.x) * 1.7 - .12 + (p.y - .3) * -.5, abs(p.y - .27) - .09));
      float teeth = abs(fract(p.x * 4.2 + .5) - .5) / 4.2;
      if (p.y > .5) hole = min(hole, teeth - .022);
      float head = min(length(p * vec2(.95, 1.1) + vec2(0., .2)) - .72, max(abs(p.x) - .36, abs(p.y - .45) - .33));
      a = 1. + max(head, -hole);
      light = .75 + .5 * (1. - d);
    }
    float cut = vS < 7. ? soft + .04 : .07;
    a = k = smoothstep(1. + cut, 1. - cut, a) * vC.a * (vS >= 4. && vS < 5. ? mix(.35, 1., smoothstep(.55, .9, d)) : 1.);
    gl_FragColor = vec4(vC.rgb * light, 1.);
  } else if (vS > 1.) {
    float h = 1. - d;
    a = (smoothstep(.6, .2, d) * .85 + h * h * .4) * vC.a;
    gl_FragColor = vec4(vC.rgb, 1.);
  } else {
    float n = texture2D(uNoise, gl_PointCoord * .35 + vS).r;
    a = k = smoothstep(1., .25, d + (n - .5) * .9) * smoothstep(1., .72, d) * vC.a;
    gl_FragColor = vec4(vC.rgb * (.72 + .5 * n - q.y * .5), 1.);
  }
  ${OUTPUT}
  gl_FragColor = vec4(gl_FragColor.rgb * a, k);
}`;

const euler = new T.Euler(),
  spin = new T.Quaternion(),
  at = new T.Vector3(),
  size = new T.Vector3(),
  matrix = new T.Matrix4();

/** The part of a whole turn, safely under 1. */
const turned = n => Math.min(0.999, n - Math.floor(n));

export class Particles {
  constructor(view) {
    const g = new T.BufferGeometry();
    for (const [name, n] of [
      ['position', 3],
      ['col', 4],
      ['sz', 2],
    ])
      g.setAttribute(name, new T.BufferAttribute(new Float32Array(MOST * n), n).setUsage(T.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.list = Array.from({ length: MOST }, () => ({}));
    this.live = 0;
    this.points = new T.Points(
      g,
      new T.ShaderMaterial({
        uniforms: { uH: { value: 800 }, uNoise: shared.uNoise },
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.wood = new T.InstancedMesh(
      new T.BoxGeometry(0.35, 0.18, 2.2),
      new T.MeshLambertMaterial({ color: C('#8a5630') }),
      PLANKS,
    );
    this.wood.frustumCulled = false;
    this.wood.count = 0;
    this.planks = Array.from({ length: PLANKS }, () => ({ t: 1, life: 0 }));
    this.next = 0;
    view.add(this.points, this.wood);
  }

  /** from, to: size at birth and death. g: gravity. drag. glow: a spark of light. shape: see FLAKE. spin: turns a second. */
  puff(
    x,
    y,
    z,
    {
      vx = 0,
      vy = 0,
      vz = 0,
      life = 1,
      from = 1,
      to = 3,
      color = WHITE,
      a = 0.7,
      g = 0,
      drag = 0,
      glow = 0,
      shape = 0,
      spin = 0,
    },
  ) {
    const p = this.live < MOST ? this.list[this.live++] : this.list[(Math.random() * MOST) | 0];
    Object.assign(p, { x, y, z, vx, vy, vz, life, from, to, color, a, g, drag, shape, spin, t: 0 });
    p.seed = Math.random() * 0.9 + (glow && !shape ? 1.01 : 0);
  }

  /** Planks that fly off, then float for a moment. */
  chips(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        v = rnd(3, 13),
        p = this.planks[(this.next = (this.next + 1) % PLANKS)];
      Object.assign(p, { t: 0, life: rnd(1.4, 3), x, y, z, a, vx: Math.cos(a) * v, vz: Math.sin(a) * v });
      Object.assign(p, { vy: rnd(7, 17), b: rnd(0, 6), w: rnd(-9, 9) });
    }
  }

  update(dt, sim, fresh) {
    this.stepPoints(dt, fresh);
    this.stepPlanks(dt, sim, fresh);
  }

  stepPoints(dt, fresh) {
    const { position, col, sz } = this.points.geometry.attributes,
      list = this.list;
    let w = 0;
    for (let i = 0; i < this.live; i++) {
      const p = list[i];
      p.t += dt;
      if (p.t >= p.life) continue;
      if (w !== i) {
        list[i] = list[w];
        list[w] = p;
      }
      const f = p.t / p.life;
      p.vy -= p.g * dt;
      if (p.drag) {
        const q = Math.exp(-p.drag * dt);
        p.vx *= q;
        p.vy *= q;
        p.vz *= q;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      position.setXYZ(w, p.x, p.y, p.z);
      // Solid things stay solid until the end. Smoke and sparks fade all along.
      col.setXYZW(
        w,
        p.color.r,
        p.color.g,
        p.color.b,
        p.a * (p.shape ? Math.min(1, (1 - f) * 3) : 1 - f) * Math.min(1, f * 14 + 0.3),
      );
      sz.setXY(w, lerp(p.from, p.to, Math.sqrt(f)), p.shape ? p.shape + turned(p.seed + p.spin * p.t) : p.seed);
      w++;
    }
    this.live = w;
    this.points.geometry.setDrawRange(0, w);
    this.points.visible = w > 0;
    for (const a of [position, col, sz]) fresh(a, w);
  }

  stepPlanks(dt, sim, fresh) {
    let n = 0;
    for (const p of this.planks) {
      if (p.t >= p.life) continue;
      p.t += dt;
      const y = sim.height(p.x, p.z);
      if (p.y > y || p.vy > 0) {
        p.vy -= 26 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.b += p.w * dt;
      } else {
        p.y = y + 0.1;
        p.b *= 0.9;
      }
      const k = Math.min(1, Math.max(0, p.life - p.t) * 3);
      spin.setFromEuler(euler.set(p.b, p.a, 0, 'XYZ'));
      this.wood.setMatrixAt(n++, matrix.compose(at.set(p.x, p.y, p.z), spin, size.setScalar(k)));
    }
    this.wood.count = n;
    fresh(this.wood.instanceMatrix, n);
  }
}
