// Islands, their lighthouse beams, and rocks.
import * as T from 'three';
import { TAU, rnd, smooth } from '../../shared/math.js';
import { TEAMS, WORLD } from '../../shared/rules.js';
import { BOWL } from '../../shared/sim/sea.js';
import { C } from '../models/build.js';
import { islandModel, rockModel } from '../models/land.js';
import { solidMat } from '../models/materials.js';
import { bothSides } from './shaders.js';

const FLAGS = ['#d5553a', '#2f7de1', '#d99a3a', '#1fa67a', '#8a4bd6', '#e0568f'],
  BEAM = 170;

/** The beam of a lighthouse. */
function lighthouse() {
  const g = new T.ConeGeometry(15, BEAM, 14, 1, true);
  g.translate(0, -BEAM / 2, 0);
  g.rotateX(-Math.PI / 2 - 0.05);
  return new T.Mesh(
    bothSides(g),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying float vL;
        void main() { vL = length(position) / ${BEAM}.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader:
        'varying float vL; void main() { gl_FragColor = vec4(vec3(1.,.78,.5) * .20 * pow(1. - vL, 2.2), 1.); }',
    }),
  );
}

export class Land {
  constructor(view) {
    this.view = view;
    this.islands = []; // by harbor
    this.beams = [];
    this.shine = lighthouse();
    this.rockMat = solidMat('#ffffff', { cut: true });
    const { ports, rocks } = view.sim,
      spot = (x, z, r, build) => ({ x, z, r, build });
    this.todo = [
      ...ports.map(p => spot(p.ix, p.iz, p.ir, () => this.island(p))),
      ...rocks.map(o => spot(o.x, o.z, o.r, () => this.rock(o))),
    ];
  }

  /** Build the next island or rock. seen: only one that is in sight. Returns whether there was any. */
  more(seen) {
    const i = this.todo.findIndex(o => !seen || this.view.inView(o.x, o.z, o.r, 2000));
    if (i < 0) return false;
    this.todo.splice(i, 1)[0].build();
    return true;
  }

  island(p) {
    const { geo, light } = islandModel(p),
      m = new T.Mesh(geo, solidMat(FLAGS[p.i])),
      beam = new T.Mesh(this.shine.geometry, this.shine.material);
    m.position.set(p.ix, 0, p.iz);
    m.castShadow = m.receiveShadow = true;
    beam.position.set(...light);
    this.islands[p.i] = m;
    this.beams[p.i] = beam;
    this.view.add(m, beam);
  }

  rock(o) {
    const m = new T.Mesh(rockModel(o), this.rockMat);
    m.position.set(o.x, -BOWL * (1 - smooth(0, WORLD.bowl, Math.hypot(o.x, o.z))), o.z);
    m.castShadow = m.receiveShadow = true;
    this.view.add(m);
  }

  /** In teams, harbors fly the color of the side they belong to. */
  reset() {
    const { ports } = this.view.sim;
    this.islands.forEach((m, i) => {
      const { team } = ports[i];
      m.material.userData.uFlag.value = C(team ? TEAMS[team].color : FLAGS[i]);
    });
  }

  update(dt) {
    const { view } = this;
    this.beams.forEach((b, i) => (b.rotation.y = view.t * 0.45 + i));
    for (const o of view.sim.rocks) {
      if (Math.random() > dt * 3 || !view.near(o.x, o.z, 190)) continue;
      const a = Math.random() * TAU,
        r = o.r * 1.02;
      view.water.dab(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r, 5, 0.5, rnd(2, 2.5), 2.5);
    }
  }
}
