// Cargo, small boats, mines and the leader's crown.
import * as T from 'three';
import { TAU, lerp } from '../../shared/math.js';
import { Build, C, lit } from './build.js';
import { hull } from './hull.js';
import { BRASS, DARK, FLAG, IRON, LAMP, RED_LAMP, STEEL, WOOD } from './palette.js';

const FLAT = [Math.PI / 2, 0, 0],
  GOLD = lit(C('#ffc53d')),
  COIN = lit(C('#ffd45e'));

function chest(b, x, y, z, size, turn) {
  b.box(2.6 * size, 1.3 * size, 1.8 * size, C('#8a4a24'), { at: [x, y, z], rot: [0, turn, 0] })
    .cyl(0.9 * size, 0.9 * size, 2.6 * size, 16, C('#a5592b'), {
      at: [x, y + 0.62 * size, z],
      rot: [0, turn, Math.PI / 2],
    })
    .ball(0.42 * size, COIN, {
      at: [x + Math.sin(turn) * 0.95 * size, y + 0.5 * size, z + Math.cos(turn) * 0.95 * size],
    });
}

/** Cloth made of nu by nv squares between points at(u, v). */
function cloth(b, at, nu, nv, col) {
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++)
      b.quad(
        at(i / nu, j / nv),
        at((i + 1) / nu, j / nv),
        at((i + 1) / nu, (j + 1) / nv),
        at(i / nu, (j + 1) / nv),
        col,
      );
}

function barrelCargo() {
  const b = new Build()
    .cyl(0.85, 0.85, 2.3, 16, C('#a56a35'), { rot: FLAT })
    .cyl(1, 1, 1.2, 16, C('#b27840'), { rot: FLAT });
  for (const z of [-0.62, 0.62]) b.cyl(1.02, 1.02, 0.2, 16, BRASS, { at: [0, 0, z], rot: FLAT });
  return b.done();
}

function raftOfCrates() {
  const b = new Build();
  for (let i = 0; i < 4; i++)
    b.cyl(0.36, 0.36, 4.6, 10, C(i % 2 ? '#8f6236' : '#a37445'), { at: [(i - 1.5) * 1.05, 0, 0], rot: FLAT });
  for (const [x, y, z, turn] of [
    [-0.8, 1.15, -0.9, 0.2],
    [0.9, 1.15, -0.5, -0.15],
    [0, 1.15, 1.2, 0.5],
    [0, 2.8, -0.5, 0.1],
  ]) {
    b.box(1.7, 1.6, 1.7, C('#c89452'), { at: [x, y, z], rot: [0, turn, 0] });
    for (const d of [-0.72, 0.72]) b.box(1.8, 0.22, 1.8, DARK, { at: [x, y + d, z], rot: [0, turn, 0] });
  }
  return b.done();
}

function brokenBoat() {
  const b = new Build();
  hull(b, { L: 5, B: 2.7, H: 1.7, D: 1 }, { steps: 14, wood: C('#6d5a48') });
  b.rod([0, 0.6, 0.6], [1.3, 5.4, 0.2], 0.28, DARK, 0.2, 10).rod([-0.6, 3.6, 0.4], [2.8, 4.3, 0.2], 0.13, DARK);
  cloth(
    b,
    (u, v) => [
      lerp(-0.4, 2.6, u),
      lerp(1.6, 4, v) + u * 0.5 - (v < 0.01 ? Math.sin(u * 9) * 0.5 : 0),
      0.3 + Math.sin(u * 3.1) * 0.6,
    ],
    5,
    4,
    C('#cdbfa2'),
  );
  chest(b, -0.6, 1.9, -2.2, 0.85, 0.4);
  return b.done();
}

function treasureHulk() {
  const b = new Build();
  hull(b, { L: 8.6, B: 5, H: 3.4, D: 1.6 }, { steps: 20, wood: C('#4d4038') });
  b.box(5.6, 2.6, 3.6, C('#5a4a3e'), { at: [0, 4.6, -6] }).box(6.2, 0.4, 4, DARK, { at: [0, 6, -6] });
  for (const x of [-1.7, 0, 1.7]) b.box(0.9, 1, 0.2, LAMP, { at: [x, 4.6, -7.9] });
  b.rod([0, 2, 2.5], [-0.8, 9.5, 2], 0.45, DARK, 0.32, 12)
    .rod([0, 2, -2], [1.4, 6.5, -2], 0.42, DARK, 0.36, 12)
    .ball(2.3, GOLD, { at: [0, 2.6, 0.4], scale: [1.35, 0.62, 1.5] });
  chest(b, 2.4, 3.2, 3, 1, 0.8);
  chest(b, -2.3, 3.2, -1.6, 1, -0.7);
  return b.done();
}

const relic = () =>
  new Build()
    .ball(1.15, lit(C('#ffb52e')), { at: [0, 2.1, 0], scale: [0.85, 1.25, 0.85] })
    .add(new T.TorusGeometry(1.75, 0.16, 10, 36), lit(C('#ffe19a')), { at: [0, 2.1, 0], rot: [Math.PI / 2.3, 0, 0] })
    .cone(0.55, 0.9, 12, COIN, { at: [0, 3.8, 0] })
    .cyl(1.3, 1.7, 0.7, 20, STEEL, { at: [0, 0.2, 0] })
    .done();

/** The Kraken's Pearl in its open shell. */
function pearl() {
  const b = new Build(),
    SHELL = C('#b5678f'),
    INSIDE = C('#f3c4da');
  b.ball(2.9, SHELL, { at: [0, 0.7, 0.2], scale: [1.1, 0.42, 1] })
    .ball(2.6, INSIDE, { at: [0, 1.15, 0.2], scale: [1.05, 0.3, 0.95] })
    .ball(2.9, SHELL, { at: [0, 3, -2.5], rot: [-1.15, 0, 0], scale: [1.1, 0.36, 1] })
    .ball(2.55, INSIDE, { at: [0, 3, -2.1], rot: [-1.15, 0, 0], scale: [1.05, 0.28, 0.95] });
  for (let i = -2; i <= 2; i++) b.rod([i * 0.45, 1.4, -2.7], [i * 1.25, 5.3, -3.7], 0.17, SHELL, 0.1);
  return b.ball(1.65, lit(C('#ffd3f4')), { at: [0, 2.6, 0.3] }).done();
}

/** A rubber duck as big as a ship, in a pirate hat. It looks along +z, like the ships. */
function duck() {
  const b = new Build(),
    YELLOW = C('#ffbe0a'),
    WING = C('#ffad00'),
    BEAK = C('#ff7a14'),
    FELT = C('#22252e'),
    BONE = C('#fff3d9'),
    globe = new T.SphereGeometry(1, 32, 22),
    ball = (r, col, at, scale = [1, 1, 1], rot = [0, 0, 0]) =>
      b.add(globe, col, { at, scale: scale.map(k => k * r), rot });
  ball(6, YELLOW, [0, 2.6, -0.6], [0.98, 0.78, 1.2]);
  ball(2.7, YELLOW, [0, 5.6, -7], [0.95, 0.75, 1.15], [0.75, 0, 0]);
  ball(4.1, YELLOW, [0, 9.4, 3.2]);
  for (const x of [-1, 1]) {
    ball(3.3, WING, [x * 5.1, 4, -1.6], [0.42, 0.72, 1.15], [0.28, x * 0.12, x * -0.2]);
    ball(0.95, C('#ffffff'), [x * 2.05, 10.2, 6.35], [0.9, 1.15, 0.6], [0, x * 0.45, 0]);
    ball(0.58, C('#14161c'), [x * 2.1, 10.15, 6.85], [0.9, 1.15, 0.6], [0, x * 0.45, 0]);
  }
  ball(1.7, BEAK, [0, 8.7, 7.5], [1.25, 0.36, 1.15], [-0.16, 0, 0]);
  ball(1.5, BEAK, [0, 8, 7.2], [1.05, 0.3, 1], [0.16, 0, 0]);
  // The hat: a crown, a brim turned up in front and pulled into three corners, and a skull and crossbones.
  ball(3.1, FELT, [0, 12.7, 2.7], [1, 0.86, 1]);
  const edge = (u, v) => {
    const a = u * TAU,
      corner = 0.5 - 0.5 * Math.cos(3 * a),
      r = lerp(2.9, 4.3 + 1.5 * corner * corner, v);
    return [Math.sin(a) * r, lerp(12.3, 13.5 + 1.6 * (1 - corner), v * v), 2.7 + Math.cos(a) * r];
  };
  cloth(b, edge, 72, 6, FELT);
  for (let i = 0; i < 72; i++) b.rod(edge(i / 72, 1), edge((i + 1.15) / 72, 1), 0.22, BONE, 0.22, 10);
  for (const x of [-1, 1])
    b.rod([x * 1.35, 12.95, 6.45], [x * -1.35, 14.15, 7.15], 0.17, BONE, 0.17, 8)
      .ball(0.28, BONE, { at: [x * 1.35, 12.95, 6.45] })
      .ball(0.28, BONE, { at: [x * -1.35, 14.15, 7.15] });
  ball(0.82, BONE, [0, 13.75, 7], [1, 0.95, 0.55], [0.5, 0, 0]);
  b.box(0.8, 0.5, 0.45, BONE, { at: [0, 13.05, 6.68], rot: [0.5, 0, 0] });
  for (const x of [-0.31, 0.31]) ball(0.22, FELT, [x, 13.68, 7.4], [1, 1.15, 0.6], [0.5, 0, 0]);
  return b.done();
}

/** One model per kind of cargo, in the order of LOOT in shared/rules.js. */
export const cargoModels = () => [
  barrelCargo(),
  raftOfCrates(),
  brokenBoat(),
  treasureHulk(),
  relic(),
  pearl(),
  duck(),
];

/** An attack boat, or a ghost boat. Its sail takes its owner's color. */
export function skiffModel() {
  const b = new Build();
  hull(b, { L: 2.1, B: 0.85, H: 0.75, D: 0.5 }, { steps: 12, wood: WOOD });
  b.rod([0, 0.4, 0.2], [0, 3.6, 0.2], 0.07, DARK);
  cloth(
    b,
    (u, v) => [
      (u - 0.5) * lerp(2.1, 1.3, v),
      lerp(1, 3.3, v),
      0.3 + Math.sin(u * Math.PI) * Math.sin(v * 2.6 + 0.3) * 0.5,
    ],
    6,
    5,
    FLAG,
  );
  return b.done();
}

export function mineModel() {
  const b = new Build().ball(1.35, IRON);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.cone(0.24, 0.8, 9, STEEL, { at: [Math.cos(a) * 1.55, 0.25, Math.sin(a) * 1.55], rot: [0, -a, -Math.PI / 2] });
  }
  return b.ball(0.42, RED_LAMP, { at: [0, 1.4, 0] }).done();
}

export function crownModel() {
  const RUBY = lit(C('#ff7a5c')),
    b = new Build().cyl(1.55, 1.35, 0.8, 24, GOLD);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU,
      x = Math.cos(a) * 1.2,
      z = Math.sin(a) * 1.2;
    b.cone(0.42, 1.5, 10, GOLD, { at: [x, 0.95, z] }).ball(0.22, RUBY, { at: [x, 1.8, z] });
  }
  return b.done();
}
