// Draws a sea. It reads the sim and never changes it.
import * as T from 'three';
import { TAU, rnd } from '../../shared/math.js';
import { TEAMS } from '../../shared/rules.js';
import { C } from '../models/build.js';
import { CLOCK } from '../models/materials.js';
import { CARGO } from '../models/things.js';
import { Cargo } from './cargo.js';
import { Effects } from './effects.js';
import { Fireworks } from './fireworks.js';
import { Fleet } from './fleet.js';
import { Flourish } from './flourish.js';
import { KrakenView } from './kraken.js';
import { Land } from './land.js';
import { Particles, SPRAY } from './particles.js';
import { Rig } from './rig.js';
import { FOG, SUN, noiseTexture, shared } from './shaders.js';
import { Sky } from './sky.js';
import { Stage } from './stage.js';
import { StormView } from './storm.js';
import { Marks, Water } from './water.js';

const SHADOW_HALF = 78, // half the width of the area with shadows
  PIXELS = [0.9e6, 1.6e6, 2.5e6], // at most this many, for low, medium and high
  SHADOW_MAP = [768, 1024, 1536];
// What three.js draws shadows with.
const SHADOW = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }),
  SHADOW_SIDE = { [T.FrontSide]: T.BackSide, [T.BackSide]: T.FrontSide, [T.DoubleSide]: T.DoubleSide };
const point = new T.Vector3();
const pause = ms => new Promise(done => setTimeout(done, ms));

/** A lot of work in steps. Every now and then the page gets a moment to answer a tap. */
async function inSteps(steps) {
  let began = performance.now();
  while (!steps.next().done) {
    if (performance.now() - began < 12) continue;
    await pause(0);
    began = performance.now();
  }
}

export class View {
  /**
   * Takes a moment on a phone, so it happens in steps. In between, the page can answer a tap. First comes only what the
   * title page shows, see finish() for the rest. hurry(): whether nobody is going to look at the title page. Then the
   * graphics chip can get everything ready in one go. straight: the first picture is their ship at sea.
   */
  static async open(canvas, sim, tier, { hurry, straight }) {
    const view = new View(canvas, sim);
    await inSteps(view.picture(tier));
    await view.settle(!straight && hurry());
    if (straight) {
      await inSteps(view.coast()); // a rock that nobody can see still sinks ships
      await view.settle();
    }
    // These show nothing yet, so the graphics chip gets to them in finish().
    view.marks = new Marks(view);
    view.kraken = new KrakenView(view);
    view.storm = new StormView(view);
    view.flourish = new Flourish(view);
    view.shield = view.buildShield();
    return view;
  }

  /** Everything else a voyage needs. To be called when the first picture is on screen. */
  finish() {
    return (this.finishing ??= (async () => {
      const last = this.waiting.splice(0);
      await inSteps(this.rest());
      await this.settle(this.coming.length > 0); // barrels first: somebody may be sailing already
      this.fleet.expectLooks();
      this.waiting.push(...last);
      while (this.waiting.length) await this.settle();
      this.whole = true;
    })());
  }

  constructor(canvas, sim) {
    Object.assign(this, { canvas, sim, t: 0, focus: null, share: 1 });
    this.whole = false;
    this.waiting = []; // things the graphics chip does not know yet
    this.coming = []; // it is getting these ready
    this.models = []; // of cargo
    this.sound = () => {}; // (name, x, z) is called for noises only the picture knows about, like thunder
    const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: true, stencil: false }));
    if (!r.capabilities.isWebGL2) throw new Error('This game needs WebGL 2.');
    // Asking after each program whether it is all right makes the page wait for it, dozens of times.
    r.debug.checkShaderErrors = location.search.includes('debug');
    r.outputEncoding = T.sRGBEncoding;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.12;
    r.shadowMap.type = T.BasicShadowMap;
    r.shadowMap.enabled = true;
    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(FOG.clone(), 330, 1500);
    this.camera = new T.PerspectiveCamera(60, 1, 1, 3200);
    this.eye = { x: 0, z: 0, sx: 0, cz: 1, wide: 2 };
    shared.uNoise.value = noiseTexture();
    this.buildLights();
  }

  *picture(tier) {
    const { sim } = this;
    this.sky = new Sky(this);
    yield;
    this.water = new Water(this, sim.ports, this.sky.mirror);
    yield;
    this.particles = new Particles(this);
    this.effects = new Effects(this);
    this.fireworks = new Fireworks(this);
    this.fleet = new Fleet(this);
    this.rig = new Rig(this);
    this.quality(tier);
    this.land = new Land(this);
    this.tryCamera();
    while (this.land.more(true)) yield;
    this.stage = new Stage(this);
    this.stage.on = true;
  }

  /** Point the camera where the title page will, to know what is in sight. */
  tryCamera() {
    this.stage = new Stage(this);
    this.stage.on = true;
    this.stage.cast('rowboat', {});
    this.stage.sail(0);
    this.aimCamera(null, 0);
  }

  /** The islands and rocks that are out of sight on the title page. */
  *coast() {
    while (this.land.more()) yield;
  }

  /** Everything that only has to be built. The graphics chip has nothing to do with it yet. */
  *shapes() {
    yield* this.coast();
    while (this.models.length < CARGO.length) {
      this.models.push(CARGO[this.models.length]());
      yield;
    }
  }

  *rest() {
    yield* this.shapes();
    this.cargo = new Cargo(this, this.models);
  }

  /** For the parts: show these as soon as the graphics chip can draw them. */
  add(...things) {
    if (this.whole) this.scene.add(...things);
    else for (const thing of things) this.waiting.push({ thing, show: true });
  }
  /** Something the graphics chip will have to draw later. scene: another one, which is drawn into a texture. */
  expect(thing, scene) {
    this.waiting.push({ thing, scene });
  }

  /** Get the programs ready for everything that waits. later: do not wait for them, there is more to come. */
  async settle(later) {
    const all = this.waiting.splice(0);
    await inSteps(this.compile(all));
    this.coming.push(...all);
    if (later) return;
    await this.programs();
    for (const { thing, show } of this.coming.splice(0)) if (show) this.scene.add(thing);
    this.sky.photograph(this.renderer);
  }

  *compile(all) {
    const { renderer, camera, water } = this;
    for (const { thing, scene = this.scene } of all) {
      const tell = (o, texture) => {
        renderer.setRenderTarget(texture ? water.foamTarget : null);
        scene.traverse = f => f(o); // only this one, but under the lights of the scene it will be in
        renderer.compile(scene, camera);
        delete scene.traverse;
      };
      thing.traverse(o => {
        tell(o, scene !== this.scene);
        if (!o.castShadow) return;
        const { fog } = scene;
        scene.fog = null; // shadows are drawn without it. With it, this would get the wrong program ready
        SHADOW.side = SHADOW_SIDE[o.material.side];
        tell(Object.assign(Object.create(o), { material: SHADOW }), true);
        scene.fog = fog;
      });
      renderer.setRenderTarget(null);
      yield;
    }
  }

  /**
   * The graphics chip gets its programs ready by itself. Drawing before that would freeze the page. Meanwhile, build what
   * comes after.
   */
  async programs() {
    const gl = this.renderer.getContext(),
      ext = gl.getExtension('KHR_parallel_shader_compile'),
      busy = p => !gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR),
      late = performance.now() + 9000,
      shapes = this.shapes();
    while (ext && performance.now() < late && this.renderer.info.programs.some(busy))
      await pause(shapes.next().done ? 20 : 0);
  }

  buildLights() {
    const sun = (this.sun = new T.DirectionalLight(C('#ffc58a'), 3)),
      S = SHADOW_HALF;
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 10, far: 420 });
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.4;
    this.air = new T.HemisphereLight(C('#a9bfd6'), C('#5a6a62'), 1.35);
    this.scene.add(sun, sun.target, this.air);
    this.flashes = [0, 1].map(() => {
      const l = new T.PointLight(C('#ff9a45'), 0, 70, 1.6);
      this.scene.add(l);
      return l;
    });
    this.nextFlash = 0;
  }

  buildShield() {
    const m = new T.Mesh(
      new T.SphereGeometry(1, 20, 12),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { uK: { value: 0 } },
        vertexShader: `varying float vF;
          void main() {
            vec4 p = modelViewMatrix * vec4(position, 1.);
            vF = 1. - abs(dot(normalize(normalMatrix * normal), normalize(p.xyz)));
            gl_Position = projectionMatrix * p;
          }`,
        fragmentShader:
          'uniform float uK; varying float vF; void main() { gl_FragColor = vec4(vec3(.3,1.,.8) * pow(vF, 5.) * uK, 1.); }',
      }),
    );
    m.visible = false;
    this.add(m);
    return m;
  }

  /* ---------- Sharpness ---------- */

  /** Every setting draws the same picture. They differ only in how many pixels, and how fine the shadows are. */
  quality(tier) {
    this.tier = tier;
    const n = SHADOW_MAP[tier],
      { shadow } = this.sun;
    if (shadow.mapSize.x !== n) {
      shadow.mapSize.set(n, n);
      if (shadow.map) shadow.map.dispose();
      shadow.map = null;
    }
    this.resize();
  }

  /** share: how much of this setting's pixels to use. The automatic setting moves it up and down. */
  scale(share) {
    this.share = share;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight,
      fit = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXELS[this.tier] / (w * h))),
      ratio = Math.max(0.6, fit * Math.sqrt(this.share)),
      key = `${w} ${h} ${ratio}`;
    this.w = w;
    this.h = h;
    this.camera.aspect = w / h;
    if (this.sized === key) return;
    this.sized = key;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(shared.uRes.value);
  }

  /* ---------- Which sea ---------- */

  /** Show another sea. Nothing on the graphics card has to be built again. */
  show(sim) {
    this.sim = sim;
    this.focus = null;
    this.fleet.reset();
    this.flourish.reset();
    this.kraken.reset();
    this.rig.reset();
    this.land.reset();
  }

  /** The color a ship is known by: its team's, or its own. */
  flagOf(s) {
    return s.team ? TEAMS[s.team].color : s.color;
  }

  event(e) {
    this.effects.show(e);
  }

  /* ---------- Helpers for the parts ---------- */

  near(x, z, d = 260) {
    const dx = x - this.mid.x,
      dz = z - this.mid.z;
    return dx * dx + dz * dz < d * d;
  }

  /** 0 when out of sight, under 1 when about to fade out with distance, otherwise 1 or more. */
  inView(x, z, r, far) {
    const e = this.eye,
      dx = x - e.x,
      dz = z - e.z,
      f = dx * e.sx + dz * e.cz;
    if (f < -r || f > far + r || Math.abs(dx * e.cz - dz * e.sx) > f * e.wide + r + 10) return 0;
    return Math.max(0, (far - Math.hypot(dx, dz)) / 30);
  }

  flash(x, y, z, k) {
    const l = this.flashes[(this.nextFlash ^= 1)];
    l.position.set(x, y, z);
    l.intensity = k;
  }

  /** Send the graphics card only the part of a list that is in use. */
  fresh(a, n) {
    if (!n) return;
    a.updateRange.offset = 0;
    a.updateRange.count = n * a.itemSize;
    a.needsUpdate = true;
  }

  /** World point to screen pixels. z under 1 means in front of the camera. */
  project(x, y, z, out) {
    point.set(x, y, z).project(this.camera);
    out.x = ((point.x + 1) / 2) * this.w;
    out.y = ((1 - point.y) / 2) * this.h;
    out.z = point.z;
    return out;
  }

  /* ---------- Every frame ---------- */

  mid = { x: 0, z: 0 };

  frame(dt) {
    const { sim, stage } = this;
    CLOCK.value = this.t += dt;
    shared.uTime.value = sim.t;
    shared.uSurge.value = sim.surge;
    if (stage.on) stage.sail(dt);
    const star = stage.on ? stage.ship : this.focus;
    if (star) Object.assign(this.mid, { x: star.x, z: star.z });
    this.fleet.update(stage.on ? [...sim.ships, ...stage.crew] : sim.ships, star, dt);
    this.aimCamera(star, dt);
    this.marksFor(stage.on ? null : this.focus);
    this.marks.weather(sim);
    this.kraken.update(dt);
    this.storm.update(dt);
    this.cargo?.update(dt);
    this.land.update(dt);
    this.mist(dt);
    this.stirFoam(dt);
    this.fireworks.update(dt);
    this.flourish.update(dt);
    this.particles.update(dt, sim, this.fresh);
    this.water.stepFoam(sim, dt, this.fresh);
    this.weather(dt);
    this.draw(star);
  }

  aimCamera(star, dt) {
    const { camera, stage, eye } = this;
    if (stage.on) stage.film(dt);
    else {
      if (camera.view) camera.clearViewOffset();
      if (star) this.rig.chase(star, dt);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const dir = camera.getWorldDirection(point),
      flat = Math.hypot(dir.x, dir.z) || 1,
      half = Math.tan((camera.fov * Math.PI) / 360);
    eye.x = camera.position.x;
    eye.z = camera.position.z;
    eye.sx = dir.x / flat;
    eye.cz = dir.z / flat;
    eye.wide = half * camera.aspect * (stage.on ? 2.2 : 1.45);
    this.particles.points.material.uniforms.uH.value = shared.uRes.value.y / (2 * half);
    if (star && !stage.on)
      this.land.rockMat.userData.uCut.value = Math.max(
        0,
        camera.position.distanceTo(point.set(star.x, this.fleet.y(star), star.z)) - star.len * 0.5,
      );
  }

  /** Your aim, and the glow while you cannot be hurt. */
  marksFor(s) {
    const { sim } = this,
      mine = s && s === sim.player && s.alive;
    this.marks.aim(mine && !sim.locked(s) ? s : null);
    this.shield.visible = !!s && s.alive && sim.safe(s);
    if (!this.shield.visible) return;
    this.shield.position.set(s.x, this.fleet.y(s) + 2, s.z);
    this.shield.scale.setScalar(s.len * 1.2 + 1.5);
    this.shield.material.uniforms.uK.value = 0.35 + 0.12 * Math.sin(this.t * 4);
  }

  /** Spray that hangs over the hole. */
  mist(dt) {
    if (Math.random() > dt * 9 || !this.near(0, 0, 460)) return;
    const a = Math.random() * TAU,
      r = rnd(34, 105),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    this.particles.puff(x, this.sim.height(x, z) + 2, z, {
      vx: -Math.sin(a) * 24,
      vz: Math.cos(a) * 24,
      vy: rnd(5, 13),
      life: rnd(2, 3.5),
      from: 14,
      to: 42,
      color: SPRAY,
      a: 0.085,
    });
  }

  /** Foam that small whirlpools drag along. */
  stirFoam(dt) {
    for (const e of this.sim.eddies) {
      if (Math.random() > dt * 22 || !this.near(e.x, e.z, 210)) continue;
      const a = Math.random() * TAU,
        r = rnd(18, 66);
      this.water.dab(e.x + Math.cos(a) * r, e.z + Math.sin(a) * r, rnd(4, 9), 0.5, 2.6, 1);
    }
  }

  weather(dt) {
    const { sim, sun, sky, storm } = this,
      thunder = sim.sky.kind === 'thunder' ? 0.6 : 0,
      wild = Math.max(sim.surge, storm.deep, thunder, sim.kraken.state === 'sleep' ? 0 : 0.7, this.stage.on ? 0.4 : 0);
    if (sky.update(dt, this.t, this.camera, wild, (x, z) => sim.height(x, z), this.rig.calm))
      this.sound('thunder', 0, 0);
    sun.intensity = this.water.uniforms.uSunK.value =
      3 * (1 - sim.surge * 0.35) * (1 - Math.max(storm.deep * 0.75, storm.gloom * 0.7));
    this.air.intensity = 1.35 * (1 - storm.deep * 0.35) + shared.uBolt.value * 1.6;
    this.flashes.forEach((l, i) => {
      l.intensity = l.intensity < 0.02 ? 0 : l.intensity * Math.exp(-dt * 13);
      this.water.uniforms.uFl.value[i].set(l.position.x, l.position.y, l.position.z, l.intensity);
    });
  }

  draw(star) {
    const { renderer, stage, rig } = this,
      x = star ? star.x : 0,
      z = star ? star.z : 0,
      ahead = stage.on ? 0 : 1,
      sn = Math.sin(rig.h || 0) * ahead,
      cs = Math.cos(rig.h || 0) * ahead;
    this.aimSun(x + sn * 26, z + cs * 26);
    this.water.update(this.sim, this.eye, x + sn * 60, z + cs * 60, this.sun);
    this.water.drawFoam(renderer);
    renderer.render(this.scene, this.camera);
  }

  /** The shadow area moves in whole shadow pixels, so edges do not crawl. */
  aimSun(x, z) {
    const { sun } = this,
      flat = Math.hypot(SUN.x, SUN.z),
      ax = SUN.x / flat,
      az = SUN.z / flat,
      step = (SHADOW_HALF * 2) / sun.shadow.mapSize.x,
      stepA = step / SUN.y,
      a = Math.round((x * ax + z * az) / stepA) * stepA,
      b = Math.round((z * ax - x * az) / step) * step,
      y = Math.round(this.sim.height(x, z) / 4) * 4;
    sun.target.position.set(a * ax - b * az, y, a * az + b * ax);
    sun.position.copy(sun.target.position).addScaledVector(SUN, 210);
  }
}
