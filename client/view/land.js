// Islands, their lighthouse beams, and rocks.
import * as T from 'three';
import { TAU, rnd, smooth } from '../../shared/math.js';
import { TEAMS, WORLD } from '../../shared/rules.js';
import { BOWL } from '../../shared/sim/sea.js';
import { C } from '../models/build.js';
import { islandModel, rockModel } from '../models/land.js';
import { solidMat } from '../models/materials.js';

const FLAGS = ['#d5553a', '#2f7de1', '#d99a3a', '#1fa67a', '#8a4bd6', '#e0568f'],
  BEAM = 170;

export class Land {
  constructor(view) {
    this.view = view;
    const { scene, sim } = view;
    this.beams = [];
    this.islands = sim.ports.map(p => {
      const g = islandModel(p),
        m = new T.Mesh(g.geo, solidMat(FLAGS[p.i]));
      m.position.set(p.ix, 0, p.iz);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      this.beams.push(this.beam(g.light));
      return m;
    });
    this.rockMat = solidMat('#ffffff', { cut: true });
    for (const o of sim.rocks) {
      const m = new T.Mesh(rockModel(o), this.rockMat);
      m.position.set(o.x, -BOWL * (1 - smooth(0, WORLD.bowl, Math.hypot(o.x, o.z))), o.z);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
    }
  }

  beam(light) {
    const g = new T.ConeGeometry(15, BEAM, 14, 1, true);
    g.translate(0, -BEAM / 2, 0);
    g.rotateX(-Math.PI / 2 - 0.05);
    const m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        vertexShader: `varying float vL;
          void main() { vL = length(position) / ${BEAM}.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader:
          'varying float vL; void main() { gl_FragColor = vec4(vec3(1.,.78,.5) * .20 * pow(1. - vL, 2.2), 1.); }',
      }),
    );
    m.position.set(...light);
    this.view.scene.add(m);
    return m;
  }

  /** In teams, harbors fly the color of the side they belong to. */
  reset() {
    for (const p of this.view.sim.ports)
      this.islands[p.i].material.userData.uFlag.value = C(p.team ? TEAMS[p.team].color : FLAGS[p.i]);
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
