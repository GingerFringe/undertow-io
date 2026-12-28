// A kraken arm: a tube that is bent into shape again every frame.
import * as T from 'three';
import { TAU } from '../../shared/math.js';
import { C } from './build.js';

const ALONG = 26,
  AROUND = 10,
  RING = AROUND + 1;

const FRAGMENT_COLOR = `#include <color_fragment>
{
  float under = smoothstep(.15, .5, cos(vArm.y)), along = vArm.x * 24.;
  vec2 cell = vec2(fract(along) - .5, (abs(sin(vArm.y)) - .33) * 2.6);
  float d = length(cell), cup = smoothstep(.44, .36, d) * step(.5, cos(vArm.y)) * step(vArm.x, .94), hole = smoothstep(.22, .15, d) * cup;
  float spots = smoothstep(.6, .85, sin(vArm.x * 70.) * sin(vArm.y * 4. + floor(vArm.x * 11.14) * 1.6)) * (1. - under), bands = sin(vArm.x * 40.) * .5 + .5;
  vec3 skin = mix(uDark * (.72 + .5 * bands), uPale, under * .75 + spots * .22);
  diffuseColor.rgb = mix(mix(skin, uPale * 1.5, cup), uDark * .7, hole);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .75, .7), uFlash * .6);
  glowK = spots * (.8 + uFlash);
}`;

function tentacleMat() {
  const m = new T.MeshLambertMaterial({ side: T.FrontSide }),
    u = (m.userData = {
      uDark: { value: C('#4c1538') },
      uPale: { value: C('#d98d86') },
      uGlowA: { value: C('#37e0a4') },
      uFlash: { value: 0 },
    });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader =
      'attribute vec2 arm; varying vec2 vArm;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvArm = arm;');
    s.fragmentShader =
      'uniform vec3 uDark, uPale, uGlowA; uniform float uFlash; varying vec2 vArm; float glowK;\n' +
      s.fragmentShader
        .replace('#include <color_fragment>', FRAGMENT_COLOR)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uGlowA * glowK;')
        .replace(
          '#include <aomap_fragment>',
          `float rim = 1. - abs(dot(normal, normalize(vViewPosition)));
          reflectedLight.indirectDiffuse += (diffuseColor.rgb + .06) * rim * rim * rim * vec3(1.2, .7, .55);`,
        );
  };
  m.customProgramCacheKey = () => 'tentacle';
  return m;
}

const index = [];
for (let i = 0; i < ALONG; i++)
  for (let j = 0; j < AROUND; j++) {
    const a = i * RING + j,
      b = a + RING;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }

export class Tentacle {
  constructor(scene) {
    const n = (ALONG + 1) * RING,
      g = new T.BufferGeometry(),
      arm = new Float32Array(n * 2);
    for (let i = 0; i <= ALONG; i++)
      for (let j = 0; j <= AROUND; j++) arm.set([i / ALONG, (j / AROUND) * TAU], (i * RING + j) * 2);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('arm', new T.BufferAttribute(arm, 2));
    g.setIndex(index);
    this.mesh = new T.Mesh(g, tentacleMat());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.path = new Float32Array((ALONG + 1) * 4); // x, y, z, radius
    scene.add(this.mesh);
  }

  /**
   * Bend it. It starts at (x, y, z) and grows in the vertical plane through heading h.
   * angle(u): 0 is straight up, half PI is flat along the heading. sway(u): sideways push. floor(x, z): lowest y.
   */
  bend({ x, y, z, h, length, radius, angle, sway = null, floor = null }) {
    const p = this.path,
      step = length / ALONG,
      fx = Math.sin(h),
      fz = Math.cos(h);
    let f = 0,
      up = y;
    for (let i = 0; i <= ALONG; i++) {
      const u = i / ALONG,
        r = radius * (0.1 + 0.9 * Math.pow(1 - u, 0.8)),
        l = sway ? sway(u) : 0,
        px = x + fx * f + fz * l,
        pz = z + fz * f - fx * l;
      p[i * 4] = px;
      p[i * 4 + 1] = floor ? Math.max(up, floor(px, pz) + r * 0.35) : up;
      p[i * 4 + 2] = pz;
      p[i * 4 + 3] = r;
      const a = angle(u + 0.5 / ALONG);
      f += Math.sin(a) * step;
      up += Math.cos(a) * step;
    }
    this.skin(fz, -fx);
  }

  /** Wrap the tube around the path. (sx, sz) points sideways, square to the plane it bends in. */
  skin(sx, sz) {
    const { position, normal } = this.mesh.geometry.attributes,
      p = this.path;
    for (let i = 0; i <= ALONG; i++) {
      const a = Math.max(0, i - 1) * 4,
        b = Math.min(ALONG, i + 1) * 4,
        o = i * 4;
      let tx = p[b] - p[a],
        ty = p[b + 1] - p[a + 1],
        tz = p[b + 2] - p[a + 2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl;
      ty /= tl;
      tz /= tl;
      // n: toward the belly of the arm, the side with the suckers.
      let nx = ty * sz,
        ny = tz * sx - tx * sz,
        nz = -ty * sx;
      const nl = -(Math.hypot(nx, ny, nz) || 1);
      nx /= nl;
      ny /= nl;
      nz /= nl;
      for (let j = 0; j <= AROUND; j++) {
        const c = Math.cos((j / AROUND) * TAU),
          s = Math.sin((j / AROUND) * TAU),
          vx = nx * c + sx * s,
          vy = ny * c,
          vz = nz * c + sz * s,
          v = i * RING + j;
        position.setXYZ(v, p[o] + vx * p[o + 3], p[o + 1] + vy * p[o + 3], p[o + 2] + vz * p[o + 3]);
        normal.setXYZ(v, vx, vy, vz);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  }

  show(on) {
    this.mesh.visible = on;
  }
  flash(k) {
    this.mesh.material.userData.uFlash.value = k;
  }
}
