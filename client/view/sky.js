// The sky, the storm that turns above the whirlpool, and lightning.
import * as T from 'three';
import { TAU, rnd } from '../../shared/math.js';
import { GLOOM, OUTPUT, SKY, VIGNETTE, bothSides, shared } from './shaders.js';

const DOME_VERTEX = `varying vec3 vD;
void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
const DOME_FRAGMENT = `${SKY}
uniform vec2 uRes; uniform float uMurk, uGloom; varying vec3 vD;
void main() {
  vec3 d = normalize(vD), c = clouds(d, sky(d));
  float s = max(dot(d, uSun), 0.);
  c += (vec3(5.,3.1,1.5) * smoothstep(.9988, .9993, s) + vec3(1.,.55,.25) * pow(s, 900.) * .9) * (1. - uMurk);
  c = mix(c, vec3(.11,.09,.15) + vec3(.4,.42,.6) * uBolt, uMurk * .92);
  gl_FragColor = vec4(c, 1.);
  ${GLOOM}
  gl_FragColor.rgb += vec3(.2,.24,.34) * uBolt * uGloom;
  ${VIGNETTE}
  ${OUTPUT}
}`;
const MIRROR_FRAGMENT = `${SKY}
varying vec3 vD;
void main() { vec3 d = normalize(vD); d.y = abs(d.y); gl_FragColor = vec4(sqrt(clouds(d, sky(d)) * .5), 1.); }`;

const STORM_VERTEX = `varying vec2 vQ; varying float vR;
void main() {
  float r = length(position.xy), l = log(r);
  vR = r;
  vQ = vec2(uv.x * 3. + l * .55, l * .9);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, -r * r * .00016, 1.);
}`;
const STORM_FRAGMENT = `uniform sampler2D uNoise; uniform float uTime, uSurge, uBolt, uGloom; varying vec2 vQ; varying float vR;
void main() {
  float e = (1. - smoothstep(330., 620., vR)) * smoothstep(40., 120., vR);
  vec2 q = vQ + uTime * vec2(.012, .01);
  float n = texture2D(uNoise, q).r * .65 + texture2D(uNoise, q * vec2(2., 2.7) + .3).r * .35, k = smoothstep(.22, .62, n) * e;
  vec3 c = mix(vec3(.045,.05,.085), vec3(.85,.36,.20), smoothstep(.42, .8, n) * (.35 + .45 * smoothstep(200., 600., vR)));
  c = mix(c, c * .55, uSurge) + vec3(.7,.8,1.2) * uBolt * smoothstep(.35, .75, n) * smoothstep(420., 100., vR);
  gl_FragColor = vec4(c, k * (.72 + .2 * uSurge));
  ${GLOOM}
  ${OUTPUT}
}`;

const BOLT_VERTEX =
  'varying float vA; attribute float a; void main() { vA = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const BOLT_FRAGMENT =
  'uniform float uK; varying float vA; void main() { float e = 1. - abs(vA); gl_FragColor = vec4(vec3(.75,.85,1.3) * (e * e * 1.4 + pow(e, 8.) * 3.) * uK, 1.); }';

export class Sky {
  constructor(view) {
    this.murk = { value: 0 };
    // Drawn after everything solid, so only the sky you can actually see costs anything.
    this.dome = new T.Mesh(
      new T.SphereGeometry(1000, 24, 16),
      new T.ShaderMaterial({
        uniforms: { ...shared, uMurk: this.murk },
        side: T.BackSide,
        depthWrite: false,
        vertexShader: DOME_VERTEX,
        fragmentShader: DOME_FRAGMENT,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 2;
    this.storm = this.buildStorm();
    this.bolt = this.buildBolt();
    view.add(this.dome, this.storm, this.bolt);
    this.photo = this.buildPhoto();
    this.mirror = this.photo.target.texture;
    view.expect(this.photo.ball, this.photo.scene);
    this.wait = 3;
  }

  /** What the water reflects: one small picture of the sky. */
  buildPhoto() {
    const scene = new T.Scene(),
      target = new T.WebGLCubeRenderTarget(128, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }),
      ball = new T.Mesh(
        new T.SphereGeometry(100, 32, 16),
        new T.ShaderMaterial({
          uniforms: shared,
          side: T.BackSide,
          toneMapped: false,
          vertexShader:
            'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: MIRROR_FRAGMENT,
        }),
      );
    scene.add(ball);
    return { scene, target, ball };
  }

  photograph(renderer) {
    if (this.taken) return;
    this.taken = true;
    new T.CubeCamera(1, 200, this.photo.target).update(renderer, this.photo.scene);
  }

  buildStorm() {
    const AROUND = 96,
      g = new T.RingGeometry(36, 620, AROUND, 18),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (i % (AROUND + 1)) / AROUND);
    const m = new T.Mesh(
      bothSides(g),
      new T.ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        vertexShader: STORM_VERTEX,
        fragmentShader: STORM_FRAGMENT,
      }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 165;
    m.renderOrder = 4;
    return m;
  }

  buildBolt() {
    const g = new T.BufferGeometry(),
      N = 22;
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 6), 3));
    g.setAttribute(
      'a',
      new T.Float32BufferAttribute(
        Array.from({ length: N * 2 }, (_, i) => (i % 2 ? 1 : -1)),
        1,
      ),
    );
    const index = [];
    for (let i = 0; i < N - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    const m = new T.Mesh(
      bothSides(g),
      new T.ShaderMaterial({
        uniforms: { uK: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: BOLT_VERTEX,
        fragmentShader: BOLT_FRAGMENT,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 5;
    m.visible = false;
    return m;
  }

  /** Lightning from the storm down to the water at (x, z), seen from the camera. */
  strike(x, z, y, camera) {
    const p = this.bolt.geometry.attributes.position,
      dx = camera.position.x - x,
      dz = camera.position.z - z,
      l = Math.hypot(dx, dz) || 1,
      wide = 0.9 + l * 0.006;
    let ox = rnd(-20, 20),
      oz = rnd(-20, 20);
    for (let i = 0; i < 22; i++) {
      const f = i / 21,
        up = y + (160 - y) * (1 - f),
        w = wide * (0.35 + 0.65 * (1 - f));
      p.setXYZ(i * 2, x + ox * (1 - f) - (dz / l) * w, up, z + oz * (1 - f) + (dx / l) * w);
      p.setXYZ(i * 2 + 1, x + ox * (1 - f) + (dz / l) * w, up, z + oz * (1 - f) - (dx / l) * w);
      ox += rnd(-13, 13);
      oz += rnd(-13, 13);
    }
    p.needsUpdate = true;
    this.t = 0;
    this.bolt.visible = true;
  }

  /** wild: 0 to 1, how often lightning strikes. Returns true at the moment of a strike, for the thunder. */
  update(dt, t, camera, wild, height, calm) {
    this.dome.position.copy(camera.position);
    this.storm.rotation.z = -t * 0.03;
    let struck = false;
    if (wild > 0.05 && !calm && (this.wait -= dt * wild) <= 0) {
      this.wait = rnd(1.5, 6);
      const a = Math.random() * TAU,
        r = rnd(20, 240),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      this.strike(x, z, height(x, z), camera);
      struck = true;
    }
    if (this.bolt.visible) {
      this.t += dt;
      const k = Math.max(0, 1 - this.t / 0.5) * (this.t > 0.09 && this.t < 0.15 ? 0.25 : 1); // flickers once
      shared.uBolt.value = k * k * 0.8;
      this.bolt.material.uniforms.uK.value = k * k;
      if (k <= 0) this.bolt.visible = false;
    } else shared.uBolt.value = 0;
    return struck;
  }
}
