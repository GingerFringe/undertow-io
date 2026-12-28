// Shader pieces that several parts share, and the light they agree on.
import * as T from 'three';
import { clamp, lerp } from '../../shared/math.js';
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

/** Tiling noise. Red: clouds. Green: foam cells. Blue and alpha: slopes of small waves. */
export function noiseTexture() {
  const N = 512,
    CELLS = 14,
    grids = new Map(),
    spots = Array.from({ length: CELLS * CELLS }, () => [Math.random(), Math.random()]),
    high = new Float32Array(N * N),
    data = new Uint8Array(N * N * 4);
  const soft = (f, x, y) => {
    if (!grids.has(f)) grids.set(f, Float32Array.from({ length: f * f }, Math.random));
    const g = grids.get(f),
      xi = Math.floor(x),
      yi = Math.floor(y),
      a = x - xi,
      b = y - yi,
      u = a * a * (3 - 2 * a),
      v = b * b * (3 - 2 * b),
      at = (i, j) => g[((yi + j) % f) * f + ((xi + i) % f)];
    return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v);
  };
  const edge = (x, y) => {
    // How close the two nearest spots are to being equally far: the walls between foam cells.
    let first = 9,
      second = 9;
    const ix = Math.floor(x),
      iy = Math.floor(y);
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const c = spots[((iy + j + CELLS) % CELLS) * CELLS + ((ix + i + CELLS) % CELLS)],
          d = Math.hypot(ix + i + c[0] - x, iy + j + c[1] - y);
        if (d < first) {
          second = first;
          first = d;
        } else if (d < second) second = d;
      }
    return second - first;
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      let s = 0,
        size = 0.5;
      for (let f = 4; f <= 128; f *= 2, size *= 0.5) s += size * soft(f, (x / N) * f, (y / N) * f);
      high[i] = s;
      data[i * 4] = clamp((s - 0.2) * 1.7, 0, 1) * 255;
      data[i * 4 + 1] = clamp(1 - edge((x / N) * CELLS, (y / N) * CELLS) * 2.6, 0, 1) * 255;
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
