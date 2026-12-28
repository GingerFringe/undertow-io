// Battle royale's closing storm, and rain.
import * as T from 'three';
import { clamp, lerp, rnd } from '../../shared/math.js';
import { FOG, OUTPUT, shared } from './shaders.js';

const TALL = 190,
  DROPS = 420,
  BOX = 70;

const WALL_VERTEX = `varying vec3 vP; varying float vD;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }`;
const WALL_FRAGMENT = `uniform sampler2D uNoise; uniform float uTime, uBolt, uHurt; varying vec3 vP; varying float vD;
void main() {
  float a = atan(vP.z, vP.x), up = (vP.y + 70.) / ${TALL}.;
  float turn = a / 6.2831853;
  float n = texture2D(uNoise, vec2(turn * 5. + uTime * .02, up * .8 - uTime * .05)).r * .6 + texture2D(uNoise, vec2(turn * 17. + uTime * .07, up * 1.7 - uTime * .12)).r * .4;
  float edge = smoothstep(1., .45, up + (n - .5) * .7), body = smoothstep(.22, .75, n + .25 * (1. - up));
  vec3 c = mix(vec3(.05,.045,.10), vec3(.33,.27,.46), n * n) + vec3(.75,.35,1.) * pow(max(0., 1. - abs(n - .52) * 16.), 3.) * (.35 + uHurt) + vec3(.6,.6,.9) * uBolt * n;
  gl_FragColor = vec4(c, edge * (.35 + .55 * body) * smoothstep(4., 60., vD));
  ${OUTPUT}
}`;
// Every drop falls through a box that moves with the camera and wraps around.
const RAIN_VERTEX = `attribute float tail; uniform float uTime; uniform vec3 uWind; varying float vA;
void main() {
  vec3 p = position;
  vec3 v = uWind * (.8 + .4 * fract(p.x * 7.));
  p = mod(p + v * uTime - cameraPosition, ${BOX}.) - ${BOX / 2}. + cameraPosition;
  vA = tail * smoothstep(${BOX / 2}., ${BOX / 5}., distance(p, cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * vec4(p - v * .022 * (1. - tail), 1.);
}`;
const RAIN_FRAGMENT =
  'uniform float uK; varying float vA; void main() { gl_FragColor = vec4(.62, .68, .8, vA * uK * .42); }';

const murkFog = new T.Color(0.075, 0.062, 0.115);

export class StormView {
  constructor(view) {
    this.view = view;
    this.murk = 0; // 1: deep inside the storm
    this.wall = new T.Mesh(
      new T.CylinderGeometry(1, 1, TALL, 90, 1, true),
      new T.ShaderMaterial({
        uniforms: { ...shared, uHurt: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        vertexShader: WALL_VERTEX,
        fragmentShader: WALL_FRAGMENT,
      }),
    );
    this.wall.position.y = TALL / 2 - 70;
    this.wall.renderOrder = 5;
    this.wall.visible = false;
    const g = new T.BufferGeometry(),
      drops = [],
      tail = [];
    for (let i = 0; i < DROPS; i++) {
      const p = [rnd(0, BOX), rnd(0, BOX), rnd(0, BOX)];
      drops.push(...p, ...p);
      tail.push(0, 1);
    }
    g.setAttribute('position', new T.Float32BufferAttribute(drops, 3));
    g.setAttribute('tail', new T.Float32BufferAttribute(tail, 1));
    this.rain = new T.LineSegments(
      g,
      new T.ShaderMaterial({
        uniforms: { uTime: shared.uTime, uWind: { value: new T.Vector3(16, -78, 9) }, uK: { value: 0 } },
        transparent: true,
        depthWrite: false,
        vertexShader: RAIN_VERTEX,
        fragmentShader: RAIN_FRAGMENT,
      }),
    );
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 7;
    view.scene.add(this.wall, this.rain);
  }

  update(dt) {
    const { view } = this,
      { sim, water, sky, scene, camera } = view,
      S = sim.storm,
      on = !!S && S.state === 'fight',
      depth = on ? Math.hypot(camera.position.x, camera.position.z) - S.r : -999;
    this.wall.visible = on;
    if (on) {
      this.wall.scale.set(S.r, 1, S.r);
      this.wall.material.uniforms.uHurt.value = S.closing ? 0.65 : 0.1;
    }
    this.murk += (clamp((depth + 6) / 24, 0, 1) - this.murk) * Math.min(1, dt * 4);
    const k = this.murk;
    water.uniforms.uMurk.value = sky.murk.value = k;
    const fog = water.uniforms.uFog.value.copy(FOG).lerp(murkFog, k);
    scene.fog.color.copy(fog);
    scene.fog.near = lerp(330, 30, k);
    scene.fog.far = lerp(1500, 290, k);
    const wet = Math.max(k, sim.surge * 0.55);
    this.rain.visible = wet > 0.02;
    this.rain.material.uniforms.uK.value = wet;
  }
}
