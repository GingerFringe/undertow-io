// The sea: one mesh and one shader, a map of foam that ships leave behind, and shapes drawn on the water.
import * as T from 'three';
import { lerp, wrap } from '../../shared/math.js';
import { BOLT, EDDY } from '../../shared/sim/weather.js';
import { FOG, GLOOM, HEIGHT, OUTPUT, VIGNETTE, bothSides, shared } from './shaders.js';

const FOAM_HALF = 150, // half the width of the water the foam map covers
  FOAM_DOTS = 1100,
  SHORE_HALF = 780;

const VERTEX = `uniform float uTime, uSurge; varying vec3 vW; varying vec4 vS;
${HEIGHT}
void main() {
  vec2 p = (modelMatrix * vec4(position, 1.)).xz;
  float D = distance(p, cameraPosition.xz), r = length(p);
  vec3 h = sea(p, smoothstep(1100., 350., D));
  vW = vec3(p.x, h.x, p.y);
  vS = vec4(h.yz, base(r), clamp(log2(max(1., D * 6.55 / max(r, 34.))), 0., 7.));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;

const FRAGMENT = `uniform float uTime, uSurge, uBolt, uShS, uSunK, uEye, uMurk, uGloom;
uniform sampler2D uNoise, uFoam, uShore, uShT; uniform samplerCube uSky; uniform mat4 uShM;
uniform vec3 uFoamC, uPh, uFog, uSun; uniform vec2 uRes; uniform vec4 uFl[2];
varying vec3 vW; varying vec4 vS;
#include <packing>
float lit1(vec2 q, float z) { return step(z, unpackRGBAToDepth(texture2D(uShT, q))); }
float shade(vec3 w) {
  if (uShS < 1.) return 1.;
  vec3 c = (uShM * vec4(w, 1.)).xyz;
  vec2 k = abs(c.xy - .5);
  float far = max(k.x, k.y);
  if (far > .495 || c.z > 1.) return 1.;
  vec2 q = c.xy * uShS - .5, f = fract(q), b = (floor(q) + .5) / uShS;
  float e = 1. / uShS, z = c.z - .0015;
  float s = mix(mix(lit1(b, z), lit1(b + vec2(e, 0.), z), f.x), mix(lit1(b + vec2(0., e), z), lit1(b + e, z), f.x), f.y);
  return mix(s, 1., smoothstep(.42, .495, far));
}
vec2 turn(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
// The kraken's eye, looking up from the bottom of the hole at whoever is watching.
vec4 eye(vec2 P) {
  vec2 to = normalize(cameraPosition.xz + vec2(.01)), p = vec2(dot(P, vec2(-to.y, to.x)), dot(P, to));
  float open = uEye * (.93 + .07 * sin(uTime * 1.7)), lid = 13. * open * (1. - p.x * p.x / 700.);
  float d = length(p * vec2(1., 1.12)), a = atan(p.y, p.x), rays = texture2D(uNoise, vec2(a * .8, d * .02)).r;
  float inside = smoothstep(0., 1.6, lid - abs(p.y));
  float iris = smoothstep(16., 14.5, d), slit = smoothstep(1.2, 2.4, length(p * vec2(1., .16)) * 1.5);
  vec3 c = mix(vec3(.35,.42,.26), mix(vec3(.05,.75,.42), vec3(1.5,2.6,.45), rays * smoothstep(15., 4., d)), iris) * mix(.02, 1., slit);
  return vec4(c, inside);
}
void main() {
  vec2 P = vW.xz;
  float R = length(P), lr = log(max(R, 2.)), L1 = max(lr, 3.5264), R1 = max(R, 34.);
  vec3 V = cameraPosition - vW;
  float D = length(V);
  V /= D;
  float core = 32. + 10. * uSurge, om = 15. * exp(.95 * (4.8675 - L1)) * (1. + .25 * uSurge) / R1;
  float vr = min(45., 2.6 * exp(.9 * (5.2983 - L1)) + 22. * exp(4.2 * (4.7791 - L1))) / R1;
  // The surface pattern flows with the current: two copies half a cycle apart, faded into each other.
  vec2 q0 = turn(P, -om * uPh.x) * (1. + vr * uPh.x * .6), q1 = turn(P, -om * uPh.y) * (1. + vr * uPh.y * .6) + 37.;
  vec4 n1 = mix(texture2D(uNoise, q0 * .037 - uTime * .006), texture2D(uNoise, q1 * .037 - uTime * .006), uPh.z);
  vec4 n0 = mix(texture2D(uNoise, q0 * .012 + uTime * .003), texture2D(uNoise, q1 * .012 + uTime * .003), uPh.z);
  vec2 bump = ((n0.ba - .5) * .46 + (n1.ba - .5) * .52) / (1. + D * .006);
  vec3 N = normalize(normalize(vec3(-vS.x, 1., -vS.y)) + vec3(-bump.x, 0., -bump.y));
  vec2 shore = R < 1000. ? texture2D(uShore, P / ${(SHORE_HALF * 2).toFixed(1)} + .5).rg : vec2(999.);
  float isl = shore.x, lit = smoothstep(-1.3, 2.1, vW.y - vS.z);

  // Color: deep teal, bright shallows by the islands, light through the crests, near black in the throat.
  float shal = smoothstep(46., 0., isl + n0.r * 10.);
  vec3 col = mix(vec3(.004,.050,.075), vec3(.010,.155,.165), lit * .8 + n0.r * .25);
  col = mix(col, vec3(.05,.42,.36), shal * .8);
  col += vec3(.0,.16,.13) * pow(max(dot(-V, uSun), 0.), 3.) * lit;
  col = mix(col, col * vec3(.55,.72,.95) + vec3(.0,.012,.03), smoothstep(590., 150., R) * .75);
  col = mix(col, vec3(.0015,.010,.020), smoothstep(128., 44., R) * .92);

  // Foam: whirlpool streaks, wave caps, shorelines, and ship wakes from the foam map.
  float th = atan(P.y, P.x) / 6.2831853, near = smoothstep(600., 130., R), fo = 0.;
  vec2 s0 = vec2((th - om * uPh.x / 6.2831853) * 3., (lr + vr * uPh.x) * 5.), s1 = vec2((th - om * uPh.y / 6.2831853) * 3., (lr + vr * uPh.y) * 5.);
  s0.y += s0.x; s1.y += s1.x; s1 += vec2(.37, .21);
  float st = mix(textureLod(uNoise, s0, vS.w).r, textureLod(uNoise, s1, vS.w).r, uPh.z);
  float brk = mix(n1.g * .5 + n0.g * .5, .5, min(.85, D / 420.));
  col *= mix(1., .55 + st * .95, near * .8);
  fo += near * smoothstep(.70 - near * .11 - uSurge * .05, .95 - near * .06, st) * smoothstep(.20, .85, brk * 1.25 + near * .16) * .8;
  fo *= mix(.12, 1., smoothstep(62., 118., R));
  float lip = (R - 124.) / 18.;
  fo += exp(-lip * lip) * smoothstep(.34, .7, st + n1.g * .1) * .8;
  fo += smoothstep(core + 26., core + 4., R) * smoothstep(core - 12., core + 2., R) * smoothstep(.45, .7, st) * .22;
  fo += smoothstep(.62, .95, lit * .55 + n0.r * .5) * smoothstep(.45, .8, brk) * .3;
  float sh = isl + n0.r * 3. - 1.5;
  fo += smoothstep(5., 1., sh) * .8 + smoothstep(.62, 1., sin(sh * .55 + uTime * 1.1) * .5 + .5) * smoothstep(24., 4., sh) * brk * .7;
  vec2 fu = (P - uFoamC.xy) / uFoamC.z, fa = abs(fu);
  float fe = max(fa.x, fa.y);
  if (fe < 1.) {
    float w = texture2D(uFoam, fu * .5 + .5).r * smoothstep(1., .88, fe);
    fo += smoothstep(.0, .95, w * (.55 + .8 * n1.g)) * min(1., w * 1.7);
  }
  float foam = clamp(fo, 0., 1.) * mix(1., .3, smoothstep(core + 4., core - 14., R));
  col = mix(col, vec3(.60,.70,.68), foam * .9);

  // Light: warm sun with shadows, sky light, a reflection of the sky, and a golden path toward the sun.
  float pit = smoothstep(125., 46., R), sun = shade(vW), nv = max(dot(N, V), 0.), fr = 1. - nv;
  fr = (.035 + .42 * fr * fr * fr * fr * fr) * (1. - foam) * (1. - .82 * pit);
  vec3 Rf = reflect(-V, N);
  Rf.y = abs(Rf.y);
  vec3 rc = textureCube(uSky, Rf, 1.5).rgb;
  rc *= rc * 2.;
  rc *= mix(vec3(1.), vec3(.62,.6,.72), uSurge * .75);
  vec3 c = col * (vec3(.92,.56,.30) * uSunK * max(dot(N, uSun), 0.) * sun * (1. - .45 * pit) + vec3(.40,.56,.70) * (1. - .5 * pit + uBolt * 2.)) + rc * fr;
  float gl = pow(max(dot(N, normalize(V + uSun)), 0.), mix(260., 70., min(1., D / 500.)));
  c += min(vec3(1.,.72,.44) * gl * 1.5, vec3(.72,.52,.33)) * sun * (1. - .95 * pit) * (1. - foam * .9) * (1. - uMurk) * (1. - uGloom);
  for (int i = 0; i < 2; i++) {
    vec3 f = uFl[i].xyz - vW;
    c += (col * 1.6 + .04) * vec3(1.,.33,.07) * uFl[i].w / (1. + dot(f, f) * .012);
  }
  c += vec3(.25,1.,.72) * smoothstep(1.3, .4, abs(shore.y - 46.)) * (.35 + .25 * sin(uTime * 2.)) * smoothstep(520., 120., D); // harbor ring
  if (uEye > .01) {
    c += vec3(.02,.42,.27) * uEye * smoothstep(120., 14., R) * smoothstep(.25, .85, st) * (.8 + .2 * sin(uTime * 2.3));
    if (R < 34.) { vec4 e = eye(P); c = mix(c, e.rgb, e.a * (.88 - foam * .4)); }
  }
  gl_FragColor = vec4(mix(c, uFog, clamp((D - mix(330., 30., uMurk)) / mix(1170., 260., uMurk), 0., 1.) * (1. - .75 * pit)), 1.);
  ${GLOOM}
  ${VIGNETTE}
  ${OUTPUT}
}`;

/** A fan in front of the camera, finer up close: every triangle is about the same size on screen, and none are behind you. */
function fan() {
  const ACROSS = 70,
    HALF = 1.68,
    WIDE = ACROSS + 1,
    points = [0, 0, 0],
    index = [],
    rings = [];
  for (let r = 2.6; r < 2300; r *= 1.05) rings.push(r);
  rings.forEach((r, i) => {
    for (let j = 0; j <= ACROSS; j++) {
      const a = lerp(-HALF, HALF, (j + (i % 2 && j < ACROSS ? 0.5 : 0)) / ACROSS);
      points.push(Math.sin(a) * r, 0, Math.cos(a) * r);
    }
  });
  for (let j = 0; j < ACROSS; j++) index.push(0, 1 + j, 2 + j);
  for (let i = 1; i < rings.length; i++)
    for (let j = 0; j < ACROSS; j++) {
      const a = 1 + (i - 1) * WIDE + j,
        c = a + WIDE;
      if (i % 2) index.push(a, c, a + 1, a + 1, c, c + 1);
      else index.push(a, c, c + 1, a, c + 1, a + 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  return g;
}

/** Distance to the nearest shore and harbor, worked out once for the whole map instead of for every pixel. */
function shoreMap(ports) {
  const N = 512,
    data = new Uint16Array(N * N * 4),
    half = T.DataUtils.toHalfFloat;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const px = (((x + 0.5) / N) * 2 - 1) * SHORE_HALF,
        pz = (((y + 0.5) / N) * 2 - 1) * SHORE_HALF,
        i = (y * N + x) * 4;
      let island = 1e3,
        harbor = 1e9;
      for (const q of ports) {
        const ix = px - q.ix,
          iz = pz - q.iz,
          hx = px - q.x,
          hz = pz - q.z;
        island = Math.min(island, Math.sqrt(ix * ix + iz * iz) - q.ir);
        harbor = Math.min(harbor, hx * hx + hz * hz);
      }
      harbor = Math.min(1e3, Math.sqrt(harbor));
      data[i] = half(island);
      data[i + 1] = half(harbor);
      data[i + 3] = half(1);
    }
  const t = new T.DataTexture(data, N, N, T.RGBAFormat, T.HalfFloatType);
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const drift = {};

export class Water {
  constructor(view, ports, skyTexture) {
    this.blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.blank.needsUpdate = true;
    this.foamTarget = new T.WebGLRenderTarget(512, 512, { depthBuffer: false });
    const u = (this.uniforms = {
      ...shared,
      uSky: { value: skyTexture },
      uFoam: { value: this.foamTarget.texture },
      uFoamC: { value: new T.Vector3(0, 0, FOAM_HALF) },
      uShore: { value: shoreMap(ports) },
      uPh: { value: new T.Vector3() },
      uFog: { value: FOG.clone() },
      uShM: { value: new T.Matrix4() },
      uShT: { value: this.blank },
      uShS: { value: 0 },
      uFl: { value: [new T.Vector4(), new T.Vector4()] },
      uSunK: { value: 3 },
      uEye: { value: 0 },
      uMurk: { value: 0 }, // inside the storm: fog closes in
    });
    this.mesh = new T.Mesh(
      fan(),
      new T.ShaderMaterial({ uniforms: u, vertexShader: VERTEX, fragmentShader: FRAGMENT }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    view.add(this.mesh);
    this.buildFoam();
    view.expect(this.foam, this.foamScene);
  }

  /** Foam map: ships, splashes and rocks leave soft white dots that drift with the current and fade. */
  buildFoam() {
    const g = new T.BufferGeometry();
    this.live = 0;
    this.dots = Array.from({ length: FOAM_DOTS }, () => ({}));
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(FOAM_DOTS * 3), 3));
    g.setAttribute('q', new T.BufferAttribute(new Float32Array(FOAM_DOTS * 4), 4).setUsage(T.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.foam = new T.Points(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uC: this.uniforms.uFoamC },
        vertexShader: `attribute vec4 q; uniform vec3 uC; varying float vA;
          void main() { vA = q.w; gl_Position = vec4((q.xy - uC.xy) / uC.z, 0., 1.); gl_PointSize = q.z / uC.z * 512.; }`,
        fragmentShader: `varying float vA;
          void main() { gl_FragColor = vec4(vec3(vA * smoothstep(1., .1, length(gl_PointCoord - .5) * 2.)), 1.); }`,
      }),
    );
    this.foam.frustumCulled = false;
    this.foamScene = new T.Scene();
    this.foamScene.add(this.foam);
    this.foamCamera = new T.Camera();
    this.beat = 0;
  }

  dab(x, z, size, strength, life, grow = 0, vx = 0, vz = 0) {
    const d = this.live < FOAM_DOTS ? this.dots[this.live++] : this.dots[(Math.random() * FOAM_DOTS) | 0];
    Object.assign(d, { x, z, size, strength, life, grow, vx, vz, t: 0, cx: 0, cz: 0 });
  }

  /** Move the foam. Only live dots are kept at the front of the list, sent and drawn. */
  stepFoam(sim, dt, fresh) {
    const q = this.foam.geometry.attributes.q,
      dots = this.dots;
    this.beat = (this.beat + 1) & 3;
    let w = 0;
    for (let i = 0; i < this.live; i++) {
      const d = dots[i];
      d.t += dt;
      if (d.t >= d.life) continue;
      if (w !== i) {
        dots[i] = dots[w];
        dots[w] = d;
      }
      if (!d.cx || (i & 3) === this.beat) {
        const c = sim.current(d.x, d.z, drift);
        d.cx = c.tx + c.rx;
        d.cz = c.tz + c.rz;
      }
      d.x += (d.vx + d.cx) * dt;
      d.z += (d.vz + d.cz) * dt;
      const left = 1 - d.t / d.life;
      q.setXYZW(w, d.x, d.z, d.size + d.grow * d.t, d.strength * left * left);
      w++;
    }
    this.live = w;
    this.foam.geometry.setDrawRange(0, w);
    fresh(q, w);
  }

  /** Call before drawing the scene. (x, z): the middle of what matters on screen. */
  update(sim, eye, x, z, sun) {
    const u = this.uniforms,
      CYCLE = 3.4,
      a = (sim.t / CYCLE) % 1,
      b = (a + 0.5) % 1,
      map = sun.shadow.map;
    this.mesh.position.set(eye.x, 0, eye.z);
    this.mesh.rotation.y = Math.atan2(eye.sx, eye.cz);
    u.uPh.value.set(a * CYCLE, b * CYCLE, Math.abs(1 - 2 * a));
    u.uShM.value = sun.shadow.matrix;
    u.uShT.value = map ? map.texture : this.blank;
    u.uShS.value = map ? sun.shadow.mapSize.x : 0;
    u.uFoamC.value.set(x, z, FOAM_HALF);
  }

  drawFoam(renderer) {
    renderer.setRenderTarget(this.foamTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.render(this.foamScene, this.foamCamera);
    renderer.shadowMap.autoUpdate = auto;
    renderer.setRenderTarget(null);
  }
}

/* ---------- Shapes on the water ---------- */

const MARK_VERTEX = `uniform float uTime, uSurge; uniform vec4 uMe, uA; varying vec3 vQ;
${HEIGHT}
void main() {
  float a = uMe.z + uA.x + position.x * uA.y, d = mix(uMe.w, uA.z + 1.5, position.y);
  vec2 p = uMe.xy + vec2(sin(a), cos(a)) * d;
  vec3 w = vec3(p.x, sea(p, 1.).x + .3, p.y);
  vQ = vec3(position.x, d, distance(w, cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  gl_Position.z -= .0004 * gl_Position.w;
}`;
const MARK_FRAGMENT = `uniform vec4 uMe, uA; uniform vec3 uK; varying vec3 vQ;
void main() {
  float d = vQ.y, lw = max(1., vQ.z * .009);
  float side = uA.y < 3. ? smoothstep(1.7 * lw, .4 * lw, (1. - abs(vQ.x)) * uA.y * d) * smoothstep(uA.z * .85, uA.z * .1, d) * .8 : 0.;
  float a = (side + smoothstep(1.3 * lw, .3 * lw, abs(d - uA.z))) * (.26 + .24 * uK.x);
  a += uK.y * (step(d, uA.w * uA.z) * .06 * uK.x + smoothstep(1.6 * lw, .2 * lw, abs(d - uA.w * uA.z)) * step(uA.w, .985) * .35);
  a *= smoothstep(uMe.w, uMe.w * 3., d) * uK.z;
  gl_FragColor = vec4(mix(vec3(1.,.90,.72), vec3(1.,.46,.30), uK.x), min(a, .9));
}`;
// A long strip: where a kraken arm is about to land.
const SLAM_VERTEX = `uniform float uTime, uSurge; uniform vec4 uMe; uniform vec2 uSize; varying vec2 vQ;
${HEIGHT}
void main() {
  vec2 f = vec2(sin(uMe.z), cos(uMe.z)), p = uMe.xy + f * position.y * uSize.y + vec2(f.y, -f.x) * position.x * uSize.x;
  vQ = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, sea(p, 1.).x + .35, p.y, 1.);
  gl_Position.z -= .0005 * gl_Position.w;
}`;
const SLAM_FRAGMENT = `uniform vec4 uMe; varying vec2 vQ;
void main() {
  float k = uMe.w, edge = max(smoothstep(.86, 1., abs(vQ.x)), smoothstep(.97, 1., vQ.y)), fill = step(vQ.y, k);
  float a = (edge * .75 + .16 + fill * .3 + smoothstep(.03, 0., abs(vQ.y - k)) * .5) * smoothstep(0., .08, vQ.y) * min(1., k * 6.);
  gl_FragColor = vec4(1., .20 + .25 * fill, .12, a * .8);
}`;

function patch(across, along, from = -1) {
  const points = [],
    index = [];
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) points.push(lerp(from, 1, i / across), j / along, 0);
  for (let j = 0; j < along; j++)
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i,
        b = a + across + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  return bothSides(g);
}

// A round patch. uMe: x, z, radius, how strong.
const SPOT_VERTEX = `uniform float uTime, uSurge; uniform vec4 uMe; varying vec2 vQ;
${HEIGHT}
void main() {
  float a = position.x * 3.14159265;
  vec2 p = uMe.xy + vec2(sin(a), cos(a)) * position.y * uMe.z;
  vQ = vec2(position.x * .5, position.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, sea(p, 1.).x + .3, p.y, 1.);
  gl_Position.z -= .0004 * gl_Position.w;
}`;
// Where lightning is about to strike: a ring that closes in.
const BOLT_FRAGMENT = `uniform sampler2D uNoise; uniform float uTime; uniform vec4 uMe; varying vec2 vQ;
void main() {
  float r = vQ.y, k = uMe.w, crack = texture2D(uNoise, vec2(vQ.x * 3., uTime * 1.7)).r;
  float a = smoothstep(.9, .97, r) * smoothstep(1., .98, r) + smoothstep(.07, 0., abs(r - (1. - k) - (crack - .5) * .12)) * .9 + .1 + .3 * k * k;
  gl_FragColor = vec4(mix(vec3(.55,.75,1.), vec3(1.), k), min(.95, a) * smoothstep(0., .1, k));
}`;
// A small whirlpool: foam winding inward around a black eye.
const EDDY_FRAGMENT = `uniform sampler2D uNoise; uniform float uTime; uniform vec4 uMe; varying vec2 vQ;
void main() {
  float r = vQ.y, l = log(max(r, .02));
  float n = texture2D(uNoise, vec2(vQ.x * 2. + l * .9 + uTime * .24, l * .55 + uTime * .16)).r * .65 + texture2D(uNoise, vec2(vQ.x * 5. + l * 1.6 + uTime * .5, l * 1.3 + uTime * .3)).r * .35;
  float foam = smoothstep(.46, .68, n + .16 * (1. - r)) * smoothstep(1., .5, r), eye = smoothstep(.24, .1, r), rim = smoothstep(.035, 0., abs(r - .2 - (n - .5) * .05));
  vec3 c = mix(mix(vec3(.02,.09,.11), vec3(.62,.74,.71), foam), vec3(.0,.006,.012), eye);
  gl_FragColor = vec4(mix(c, vec3(.75,.85,.82), rim * .8), max(max(foam * .8, eye * .96), max(rim * .8, .45 * smoothstep(1., .2, r))) * uMe.w);
  ${OUTPUT}
}`;

/** Firing arcs, the ring around your target, and warnings of what is about to hurt. */
export class Marks {
  constructor(view) {
    const make = (geo, vertexShader, fragmentShader, own) => {
      const m = new T.Mesh(
        geo,
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: {
            uTime: shared.uTime,
            uSurge: shared.uSurge,
            uNoise: shared.uNoise,
            uMe: { value: new T.Vector4() },
            ...own(),
          },
          vertexShader,
          fragmentShader,
        }),
      );
      m.frustumCulled = false;
      m.renderOrder = 3;
      m.visible = false;
      view.add(m);
      return m;
    };
    const wedge = patch(44, 16),
      strip = patch(6, 22),
      none = () => ({}),
      arc = () => ({ uA: { value: new T.Vector4() }, uK: { value: new T.Vector3() } });
    this.arcs = Array.from({ length: 5 }, () => make(wedge, MARK_VERTEX, MARK_FRAGMENT, arc));
    this.ring = make(wedge, MARK_VERTEX, MARK_FRAGMENT, arc);
    this.slams = Array.from({ length: 6 }, () =>
      make(strip, SLAM_VERTEX, SLAM_FRAGMENT, () => ({ uSize: { value: new T.Vector2() } })),
    );
    this.bolts = Array.from({ length: 5 }, () => make(wedge, SPOT_VERTEX, BOLT_FRAGMENT, none));
    this.eddies = Array.from({ length: 4 }, () => make(wedge, SPOT_VERTEX, EDDY_FRAGMENT, none));
  }

  arc(m, { x, z, h = 0, inner, off = 0, half = Math.PI, range, load = 1, hot = 0, fill = 0 }) {
    const u = m.material.uniforms;
    m.visible = true;
    u.uMe.value.set(x, z, wrap(h), inner);
    u.uA.value.set(off, half, range, load);
    u.uK.value.set(hot, fill, 1);
  }

  /** What your guns can reach, for the ship "s". Hidden when it is null. */
  aim(s) {
    this.arcs.forEach((m, i) => {
      const q = s && s.mounts[i];
      m.visible = false;
      if (!q || q.m.kind === 'mine' || q.m.kind === 'skiff') return;
      this.arc(m, {
        x: s.x,
        z: s.z,
        h: s.h,
        inner: s.len * 0.8,
        off: q.off,
        half: Math.min(q.m.arc, Math.PI),
        range: q.m.range * s.rangeK,
        load: q.m.reload < 0.7 ? 1 : 1 - Math.min(1, Math.max(0, q.t / (q.m.reload * s.reloadK))),
        hot: q.aim ? 1 : 0,
        fill: 1,
      });
    });
    const e = s && s.aim && s.aim.e;
    this.ring.visible = false;
    if (e) this.arc(this.ring, { x: e.x, z: e.z, inner: 0.1, range: e.len + 4 });
  }

  /** Lightning about to strike, and small whirlpools. */
  weather(sim) {
    const put = (list, things, r, force) =>
      list.forEach((m, i) => {
        const o = things[i];
        m.visible = !!o;
        if (o) m.material.uniforms.uMe.value.set(o.x, o.z, r, force(o));
      });
    put(this.bolts, sim.bolts, BOLT.r, b => 1 - b.t / BOLT.warn);
    put(this.eddies, sim.eddies, EDDY.r, e => sim.eddyForce(e));
  }

  /** arms: the ones winding up. reach, wide, time: from the kraken's rules. */
  warn(arms, reach, wide, time) {
    this.slams.forEach((m, i) => {
      const a = arms[i];
      m.visible = !!a;
      if (!a) return;
      m.material.uniforms.uMe.value.set(a.x, a.z, a.h, Math.min(1, a.t / time));
      m.material.uniforms.uSize.value.set(wide, reach);
    });
  }
}
