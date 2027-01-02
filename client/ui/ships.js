// Pictures of ships and the bars that compare them, used by the guide, the shipyard and the choice of a new ship.
import * as T from 'three';
import { clamp } from '../../shared/math.js';
import { SHIPS } from '../../shared/ships.js';
import { shipMat } from '../models/materials.js';
import { shipModel } from '../models/ship.js';
import { el } from './dom.js';

export const ABILITY = { charge: 'Ram charge', broadside: 'Full broadside', smoke: 'Smoke screen', harpoon: 'Harpoon' };
export const KINDS_SHOWN = Object.keys(SHIPS).filter(k => k !== 'trader');

// Drawn at twice this size and shrunk, for smooth edges.
const SMALL = [300, 240],
  W = SMALL[0] * 2,
  H = SMALL[1] * 2;

/** Draws small pictures with the game's own renderer, one a frame, so opening a menu never stutters. */
export class Studio {
  constructor(renderer) {
    this.renderer = renderer;
    this.jobs = [];
    this.done = new Map();
  }

  /** An image element that fills itself in soon. look: { color, skin }. */
  picture(kind, look, first) {
    const img = el('img', 'pic'),
      key = [kind, look.color, look.skin].join('/');
    img.alt = '';
    if (this.done.has(key)) img.src = this.done.get(key);
    else this.jobs[first ? 'unshift' : 'push']({ kind, look, key, img });
    return img;
  }

  /** Call once a frame. Pictures that nobody can see yet have to wait. */
  work() {
    if (!this.jobs.length) return;
    this.jobs = this.jobs.filter(job => job.img.isConnected);
    const next = this.jobs.findIndex(job => !job.img.closest('[hidden], dialog:not([open])'));
    if (next < 0) return;
    const [job] = this.jobs.splice(next, 1);
    if (!this.done.has(job.key)) this.done.set(job.key, this.draw(job.kind, job.look));
    job.img.src = this.done.get(job.key);
  }

  build() {
    // Marked like a headset's screen so three.js gives it the same colors as the page.
    this.target = Object.assign(new T.WebGLRenderTarget(W, H), { isXRRenderTarget: true });
    Object.assign(this.target.texture, { encoding: T.sRGBEncoding, internalFormat: 'RGBA8' });
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(30, W / H, 1, 260);
    const sun = new T.DirectionalLight(0xffe2bd, 3.4),
      back = new T.DirectionalLight(0x7fe6ff, 1.3);
    sun.position.set(-4, 6, 5);
    back.position.set(5, 2, -6);
    this.hull = new T.Mesh();
    this.turret = new T.Mesh();
    this.scene.add(sun, back, new T.HemisphereLight(0xc7f1f5, 0x2f5a62, 1.15), this.hull, this.turret);
    this.pixels = new Uint8Array(W * H * 4);
    this.big = Object.assign(document.createElement('canvas'), { width: W, height: H });
    this.small = Object.assign(document.createElement('canvas'), { width: SMALL[0], height: SMALL[1] });
  }

  draw(kind, look) {
    if (!this.scene) this.build();
    const { renderer, target, scene, camera, hull, turret, pixels, big, small } = this,
      model = shipModel(kind),
      old = hull.material,
      { center, radius } = model.geo.boundingSphere,
      far = radius * 3.1;
    hull.geometry = model.geo;
    hull.material = turret.material = shipMat({ kind, ...look });
    turret.visible = !!model.turret;
    if (model.turret) {
      turret.geometry = model.turret;
      turret.position.set(0, model.ty, model.tz);
      turret.rotation.y = 0.5;
    }
    camera.position.set(center.x + far * 0.72, center.y + far * 0.34, center.z + far * 0.62);
    camera.lookAt(center.x, center.y - SHIPS[kind].len * 0.04, center.z);
    const alpha = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha);
    old.dispose();
    const c = big.getContext('2d'),
      out = small.getContext('2d'),
      image = c.createImageData(W, H);
    image.data.set(pixels);
    c.putImageData(image, 0, 0);
    out.setTransform(1, 0, 0, -1, 0, SMALL[1]); // the graphics card stores pictures upside down
    out.clearRect(0, 0, ...SMALL);
    out.drawImage(big, 0, 0, ...SMALL);
    return small.toDataURL('image/webp', 0.9);
  }
}

function facts(kind) {
  const S = SHIPS[kind],
    broad = S.guns[0]?.at === 'side',
    main = g => g.at === 'side' || !broad || g.kind === 'mine' || g.kind === 'skiff',
    dps = S.guns.reduce((n, g) => n + ((g.dmg * (g.alt ? 1 : g.n)) / g.reload) * (main(g) ? 1 : 0.4), 0) * S.bal;
  return [
    S.hp,
    Math.max(dps, S.ram >= 2 ? S.ram * S.bal * 12 : 0),
    Math.max(8, ...S.guns.map(g => g.range)),
    S.speed - 20,
  ];
}

/** Four bars that say what a ship is like next to others of its size. */
export function bars(kind) {
  const mine = facts(kind),
    all = KINDS_SHOWN.filter(k => SHIPS[k].tier === SHIPS[kind].tier).map(facts),
    box = el('div', 'bars');
  ['Health', 'Damage', 'Range', 'Speed'].forEach((label, i) => {
    const bar = el('i');
    bar.style.setProperty('--v', clamp((mine[i] / Math.max(...all.map(f => f[i]))) * 100, 6, 100) + '%');
    box.append(el('span', '', label), bar);
  });
  return box;
}
