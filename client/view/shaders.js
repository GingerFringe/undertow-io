// Shader pieces that several parts share, and the light they agree on.
import * as T from 'three';
import { clamp, lerp, smooth } from '../../shared/math.js';
import { WORLD } from '../../shared/rules.js';
import { BOWL, THROAT, WAVES } from '../../shared/sim/sea.js';

export const SUN = new T.Vector3(-0.62, 0.42, 0.66).normalize();
export const FOG = new T.Color(0.8, 0.4, 0.2);

/** Values every shader can use. One object, so a change reaches all of them. */
export const shared = {
  uTime: { value: 0 },
  uSurge: { value: 0 }, // how dark and wild the weather is
  uBolt: { value: 0 }, // lightning
  uGloom: { value: 0 }, // how grey rain and storms make everything
  uSun: { value: SUN },
  uNoise: { value: null },
  uRes: { value: new T.Vector2(1, 1) },
};

export const OUTPUT = `
#include <tonemapping_fragment>
#include <encodings_fragment>`;
/** Darkens the corners of the screen a little. */
export const VIGNETTE = 'vec2 vg = gl_FragCoord.xy / uRes - .5; gl_FragColor.rgb *= 1.06 - dot(vg, vg) * .42;';

/** Drains the sunset out of a color when the weather is bad. Glowing things go on top of it later. */
export const GLOOM = `gl_FragColor.rgb = mix(gl_FragColor.rgb, dot(gl_FragColor.rgb, vec3(.3, .5, .2)) * vec3(.36, .46, .58), uGloom);`;

export const SKY = `
uniform vec3 uSun; uniform sampler2D uNoise; uniform float uTime, uSurge, uBolt;
vec3 sky(vec3 d) {
  float h = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 c = mix(vec3(.88,.44,.21), vec3(.60,.36,.33), smoothstep(0., .13, h));
  c = mix(c, vec3(.16,.25,.40), smoothstep(.07, .3, h));
  c = mix(c, vec3(.03,.12,.27), smoothstep(.24, .7, h));
  c += vec3(1.,.42,.12) * pow(s, 7.) * .42 + vec3(1.,.62,.3) * pow(s, 60.) * .7;
  return mix(c, c * vec3(.62,.6,.72), uSurge * .75) + vec3(.16,.2,.3) * uBolt;
}
vec3 clouds(vec3 d, vec3 c) {
  float h = max(d.y, .02);
  vec2 p = d.xz / (h + .12);
  float n = texture2D(uNoise, p * .035 + uTime * .0006).r * .65 + texture2D(uNoise, p * .11 - uTime * .0009).r * .35;
  float k = smoothstep(.5 - uSurge * .1, .78, n) * smoothstep(.02, .2, d.y), s = pow(max(dot(d, uSun), 0.), 3.);
  return mix(c, mix(vec3(.36,.30,.36), vec3(1.15,.66,.42), .28 + s) * (1. - uSurge * .5) + vec3(.3,.36,.5) * uBolt, k * .8);
}
`;

const wave = ([x, z, t, tall]) => `
  q = ${x.toFixed(4)} * p.x + ${z.toFixed(4)} * p.y + ${t.toFixed(4)} * uTime;
  y += m * ${tall.toFixed(3)} * sin(q);
  g += m * ${tall.toFixed(3)} * cos(q) * vec2(${x.toFixed(4)}, ${z.toFixed(4)});`;

/** The same water height as shared/sim/sea.js. sea() gives the height and the slope along x and z. */
export const HEIGHT = `
float sm(float a, float b, float v) { float t = clamp((v - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
float base(float r) {
  float w = 46. + 9. * uSurge;
  return -${BOWL}. * (1. - sm(0., ${WORLD.bowl}., r)) - (${THROAT}. + 14. * uSurge) / (1. + r * r / (w * w));
}
vec3 sea(vec2 p, float far) { // far: calms waves that are too distant to see
  float r = length(p), m = (.2 + .8 * sm(60., 230., r)) * far, y = base(r), q;
  vec2 g = p / max(r, 1.) * (base(r + 1.) - base(max(r - 1., 0.))) * .5;
  ${WAVES.map(wave).join('')}
  return vec3(y, g);
}
`;

// Shadows: four samples blended by hand look smooth and cost a quarter of the built-in soft ones.
T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace(
  'shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );',
  `{ vec2 sq = shadowCoord.xy * shadowMapSize - .5, sf = fract(sq), sb = (floor(sq) + .5) / shadowMapSize, se = 1. / shadowMapSize;
  float sz = shadowCoord.z;
  shadow = mix(
    mix(texture2DCompare(shadowMap, sb, sz), texture2DCompare(shadowMap, sb + vec2(se.x, 0.), sz), sf.x),
    mix(texture2DCompare(shadowMap, sb + vec2(0., se.y), sz), texture2DCompare(shadowMap, sb + se, sz), sf.x), sf.y); }`,
);

/** See-through shapes that show from both sides, the far side first. Three.js would need two programs and two turns. */
export function bothSides(geo) {
  const all = Array.from(geo.index.array),
    far = [];
  for (let i = 0; i < all.length; i += 3) far.push(all[i], all[i + 2], all[i + 1]);
  geo.setIndex(far.concat(all));
  return geo;
}

/** For every pixel, how close the two nearest of some random spots are to being equally far: 0 is a wall between two cells. */
function foamWalls(N) {
  const CELLS = 14,
    R = CELLS + 2, // with one more cell all around, so the edges fit together
    spots = Array.from({ length: CELLS * CELLS }, () => [Math.random(), Math.random()]),
    X = new Float32Array(R * R),
    Y = new Float32Array(R * R),
    out = new Float32Array(N * N);
  for (let j = 0; j < R; j++)
    for (let i = 0; i < R; i++) {
      const [x, y] = spots[((j + CELLS - 1) % CELLS) * CELLS + ((i + CELLS - 1) % CELLS)];
      X[j * R + i] = i - 1 + x;
      Y[j * R + i] = j - 1 + y;
    }
  for (let py = 0, o = 0; py < N; py++)
    for (let px = 0; px < N; px++, o++) {
      const x = (px / N) * CELLS,
        y = (py / N) * CELLS,
        corner = Math.floor(y) * R + Math.floor(x);
      let first = 99,
        second = 99;
      for (let j = 0; j < 3 * R; j += R)
        for (let i = 0; i < 3; i++) {
          const dx = X[corner + j + i] - x,
            dy = Y[corner + j + i] - y,
            d = dx * dx + dy * dy;
          if (d < first) {
            second = first;
            first = d;
          } else if (d < second) second = d;
        }
      out[o] = Math.sqrt(second) - Math.sqrt(first);
    }
  return out;
}

/** Tiling noise. Red: clouds. Green: foam cells. Blue and alpha: slopes of small waves. */
export function noiseTexture() {
  const N = 512,
    high = new Float32Array(N * N),
    data = new Uint8Array(N * N * 4);
  // Six layers of soft hills, each twice as fine and half as high as the one before.
  for (let f = 4, tall = 0.5; f <= 128; f *= 2, tall /= 2) {
    const g = Float32Array.from({ length: f * f }, Math.random),
      step = N / f,
      ease = Float32Array.from({ length: step }, (_, i) => smooth(0, step, i));
    for (let y = 0, o = 0; y < N; y++) {
      const row = Math.floor(y / step) * f,
        below = (row + f) % (f * f),
        v = ease[y % step];
      let b = lerp(g[row], g[below], v);
      for (let i = 1; i <= f; i++) {
        const a = b;
        b = lerp(g[row + (i % f)], g[below + (i % f)], v);
        for (let k = 0; k < step; k++) high[o++] += tall * (a + (b - a) * ease[k]);
      }
    }
  }
  const walls = foamWalls(N);
  for (let i = 0; i < N * N; i++) {
    data[i * 4] = clamp((high[i] - 0.2) * 1.7, 0, 1) * 255;
    data[i * 4 + 1] = clamp(1 - walls[i] * 2.6, 0, 1) * 255;
  }
  const slope = (a, b) => clamp(0.5 + (high[a] - high[b]) * 10, 0, 1) * 255;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4,
        row = y * N;
      data[i + 2] = slope(row + ((x + 1) % N), row + ((x + N - 1) % N));
      data[i + 3] = slope(((y + 1) % N) * N + x, ((y + N - 1) % N) * N + x);
    }
  const t = new T.DataTexture(data, N, N, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}
