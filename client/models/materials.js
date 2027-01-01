// The one material everything solid is made of: simple shading, a warm edge light, glowing parts, and paint slots.
import * as T from 'three';
import { SKIN } from '../../shared/skins.js';
import { SHIPS } from '../../shared/ships.js';
import { TEAMS } from '../../shared/rules.js';
import { C } from './build.js';
import { sailArt } from './sails.js';

const VERTEX_HEAD = 'attribute float tint; varying float vTint; varying vec3 vPaint;\n';
const VERTEX_COLOR = `vTint = tint; vPaint = color; vColor = tint > 2.5 ? vec3(1.) : color;
#ifdef USE_INSTANCING_COLOR
if (tint > .5 && tint < 1.5) vColor *= instanceColor;
#endif`;
const FRAGMENT_HEAD = `uniform vec3 uFlag, uHull, uDeck, uTrim, uSailA, uSailB, uGlowC; uniform float uFlash, uGlow, uCut, uGlowK, uLiving, uNow;
uniform sampler2D uArt; varying float vTint; varying vec3 vPaint;\n`;
const FRAGMENT_COLOR = `#include <color_fragment>
vec3 shine = vec3(0.);
#ifdef CUT
if (length(vViewPosition) < uCut * (.7 + .3 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))))) discard;
#endif
#ifdef SHIP
#ifdef ART
float art = texture2D(uArt, vPaint.xy).r;
#else
float art = step(.5, vPaint.z);
#endif
if (vTint > 5.5) { diffuseColor.rgb = mix(uSailA, uSailB, art); shine = uGlowC * art * uGlowK * 1.6 * (1. + min(uLiving, 1.) * sin(uNow * uLiving * 4. - vPaint.y * 7.)); }
else if (vTint > 4.5) { diffuseColor.rgb = uTrim * vPaint; shine = uGlowC * uGlowK * .7; }
else if (vTint > 3.5) diffuseColor.rgb = uDeck * vPaint;
else if (vTint > 2.5) diffuseColor.rgb = uHull * vPaint;
#endif
if (vTint > .5 && vTint < 1.5) { diffuseColor.rgb *= uFlag; shine = uGlowC * uGlowK * 1.3; }
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), uFlash * .6);`;
const FRAGMENT_LIGHT = `totalEmissiveRadiance += shine + vec3(1., .5, .3) * uFlash * .35;
if (vTint > 1.5 && vTint < 2.5) totalEmissiveRadiance += vColor * 1.5 * uGlow;`;
const FRAGMENT_RIM = `float rim = 1. - abs(dot(normal, normalize(vViewPosition))); rim *= rim * rim;
reflectedLight.indirectDiffuse += (diffuseColor.rgb * .8 + .05) * rim * vec3(1., .66, .46);`;

/** Seconds, for skins whose glow moves. */
export const CLOCK = { value: 0 };
const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blank.needsUpdate = true;

/**
 * flag: the captain's color. cut: see-through when it is between the camera and your ship.
 * ship: uses the paint slots. Values can be changed later through material.userData.
 */
export function solidMat(flag = '#ffffff', { cut = false, ship = false, ...options } = {}) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, ...options }),
    white = () => ({ value: new T.Color(1, 1, 1) }),
    u = (m.userData = {
      uFlag: { value: C(flag) },
      uFlash: { value: 0 },
      uGlow: { value: 1 },
      uCut: { value: 0 },
      uHull: white(),
      uDeck: white(),
      uTrim: white(),
      uSailA: white(),
      uSailB: white(),
      uGlowC: white(),
      uGlowK: { value: 0 },
      uLiving: { value: 0 },
      uNow: CLOCK,
      uArt: { value: blank },
    });
  m.defines = {};
  if (cut) m.defines.CUT = 1;
  if (ship) m.defines.SHIP = 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = VERTEX_HEAD + s.vertexShader.replace('#include <color_vertex>', VERTEX_COLOR);
    s.fragmentShader =
      FRAGMENT_HEAD +
      s.fragmentShader
        .replace('#include <color_fragment>', FRAGMENT_COLOR)
        .replace('#include <emissivemap_fragment>', FRAGMENT_LIGHT)
        .replace('#include <aomap_fragment>', FRAGMENT_RIM);
  };
  m.customProgramCacheKey = () => 'solid' + Object.keys(m.defines).join();
  return m;
}

/** One for each program that ships need, to get those ready in advance: plain, with a skin, and the same for ghosts. */
export const shipPrograms = () =>
  [false, true].flatMap(transparent => {
    const skin = solidMat('#ffffff', { ship: true, transparent });
    skin.defines.ART = 1;
    return [solidMat('#ffffff', { ship: true, transparent }), skin];
  });

const CLOTH = '#f6ecd6',
  DECK = '#c79a63',
  TRIM = '#d9a35c';

/** A ship's material. In teams the big sail areas take the team's color, whatever the skin. */
export function shipMat({ kind, color, skin, team }) {
  const base = SHIPS[kind].look,
    look = SKIN[skin]?.look || null,
    side = team ? TEAMS[team].color : null,
    m = solidMat(side || (look ? look.trim : color), { ship: true, transparent: !!SHIPS[kind].cloak }),
    u = m.userData,
    dark = look && C(look.sail).getHSL({}).l < 0.3;
  u.uHull.value = C(look ? look.hull : base.hull || '#8a5630');
  u.uDeck.value = C(look ? look.deck : DECK);
  u.uTrim.value = C(look ? look.trim : TRIM);
  u.uSailA.value = C(look ? look.sail : base.ghost ? '#bfeee6' : base.iron ? '#cfc9bd' : CLOTH);
  u.uSailB.value = C(look ? look.sail2 : side || color);
  if (look) {
    m.defines.ART = 1;
    u.uArt.value = sailArt(look.pattern);
    if (side) {
      u.uSailA.value = C(side);
      u.uSailB.value = C(dark ? '#20151a' : '#fff6e8');
    }
    if (look.glow) {
      u.uGlowC.value = C(look.glow);
      u.uGlowK.value = look.glowK;
      u.uLiving.value = look.living || 0;
    }
  }
  return m;
}
