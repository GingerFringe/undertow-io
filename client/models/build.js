// Collects triangles for a model, then shades them smoothly except across sharp edges.
import * as T from 'three';

/** A color. "k" says how the shader treats it; see PAINT. */
export const C = hex => new T.Color(hex).convertSRGBToLinear();

// Paint slots. Slots from HULL up take their color from the ship's skin, so one model serves every skin.
export const PAINT = { OWN: 0, FLAG: 1, LIT: 2, HULL: 3, DECK: 4, TRIM: 5, SAIL: 6 };
export const slot = (k, r = 1, g = r, b = r) => Object.assign(new T.Color(r, g, b), { k });
export const lit = c => Object.assign(c.clone(), { k: PAINT.LIT });

// Ships and islands are built while somebody waits for the game to start. So shapes are worked out with plain numbers here,
// without making three.js geometries that are thrown away again.
const matrix = new T.Matrix4(),
  e = matrix.elements,
  spin = new T.Quaternion(),
  turn = new T.Euler(),
  from = new T.Vector3(),
  to = new T.Vector3(),
  spot = new T.Vector3(),
  size = new T.Vector3(),
  UP = new T.Vector3(0, 1, 0),
  NONE = [0, 0, 0],
  ONE = [1, 1, 1],
  GRID = 200; // corners closer than one part of this are the same corner

const kept = make => {
  const all = new Map();
  return n => all.get(n) || all.set(n, make(n)).get(n);
};
/** Sine and cosine all around a circle of n sides. */
const circle = kept(n =>
  Array.from({ length: n + 1 }, (_, i) => [Math.sin((i / n) * 2 * Math.PI), Math.cos((i / n) * 2 * Math.PI)]),
);
/** An even ball of radius 1: its points, and three of them for every triangle. */
export const ball = kept(detail => {
  const all = new T.IcosahedronGeometry(1, detail).attributes.position,
    points = [],
    known = new Map(),
    index = [];
  for (let i = 0; i < all.count; i++) {
    const p = [all.getX(i), all.getY(i), all.getZ(i)],
      key = p.map(v => Math.round(v * 1e4)).join();
    if (!known.has(key)) known.set(key, points.push(p) - 1);
    index.push(known.get(key));
  }
  return { points, index };
});
// The corners of a box of size 1, two triangles a side.
const BOX = (() => {
  const g = new T.BoxGeometry(1, 1, 1),
    p = g.attributes.position;
  return Array.from(g.index.array, i => [p.getX(i), p.getY(i), p.getZ(i)]);
})();

export class Build {
  constructor() {
    this.n = 0; // how many corners there are
    this.p = new Float64Array(6000); // where they are
    this.c = []; // their colors
  }

  corner(x, y, z, col) {
    const o = this.n++ * 3;
    if (o === this.p.length) {
      const more = new Float64Array(o * 2);
      more.set(this.p);
      this.p = more;
    }
    this.p[o] = x;
    this.p[o + 1] = y;
    this.p[o + 2] = z;
    this.c.push(col);
  }

  tri(a, b, c, col) {
    this.corner(a[0], a[1], a[2], col);
    this.corner(b[0], b[1], b[2], col);
    this.corner(c[0], c[1], c[2], col);
  }

  quad(a, b, c, d, col) {
    this.tri(a, b, c, col);
    this.tri(a, c, d, col);
  }

  /** A corner of a shape that was moved, turned and sized with aim(). */
  aimed(x, y, z, col) {
    this.corner(
      e[0] * x + e[4] * y + e[8] * z + e[12],
      e[1] * x + e[5] * y + e[9] * z + e[13],
      e[2] * x + e[6] * y + e[10] * z + e[14],
      col,
    );
  }
  aim({ at = NONE, rot = NONE, scale = ONE } = {}, x = 1, y = x, z = x) {
    spin.setFromEuler(turn.set(...rot));
    matrix.compose(spot.set(...at), spin, size.set(scale[0] * x, scale[1] * y, scale[2] * z));
  }

  /** Any three.js shape. o: at, rot, scale. */
  add(geo, col, o) {
    const a = geo.attributes.position,
      n = geo.index ? geo.index.count : a.count;
    this.aim(o);
    for (let i = 0; i < n; i++) {
      const v = geo.index ? geo.index.getX(i) : i;
      this.aimed(a.getX(v), a.getY(v), a.getZ(v), col);
    }
    return this;
  }
  /** points: where they are. index: three of them for every triangle. */
  mesh({ points, index }, col, o, r = 1) {
    this.aim(o, r);
    for (const i of index) this.aimed(...points[i], col);
    return this;
  }
  box(w, h, d, col, o) {
    this.aim(o, w, h, d);
    for (const q of BOX) this.aimed(q[0], q[1], q[2], col);
    return this;
  }
  ball(r, col, o) {
    return this.mesh(ball(r < 0.5 ? 1 : 2), col, o, r);
  }
  cyl(top, bottom, h, n, col, o) {
    this.aim(o);
    return this.tube(top, bottom, h / 2, n, col);
  }
  cone(r, h, n, col, o) {
    return this.cyl(0, r, h, n, col, o);
  }

  /** A round bar from p to q. */
  rod(p, q, r, col, r2 = r, n = 6) {
    from.set(...p);
    to.set(...q);
    spot.addVectors(from, to).multiplyScalar(0.5);
    to.sub(from);
    const l = to.length();
    matrix.compose(spot, spin.setFromUnitVectors(UP, to.divideScalar(l || 1)), size.set(1, 1, 1));
    return this.tube(r2, r, l / 2, n, col);
  }

  /** A closed tube with n sides, as high as h above and below the middle. */
  tube(top, bottom, h, n, col) {
    const round = circle(n);
    for (let i = 0; i < n; i++) {
      const [s, c] = round[i],
        [s2, c2] = round[i + 1];
      if (top) {
        this.aimed(top * s, h, top * c, col);
        this.aimed(bottom * s, -h, bottom * c, col);
        this.aimed(top * s2, h, top * c2, col);
      }
      this.aimed(bottom * s, -h, bottom * c, col);
      this.aimed(bottom * s2, -h, bottom * c2, col);
      this.aimed(top * s2, h, top * c2, col);
    }
    for (const [r, y] of [
      [top, h],
      [bottom, -h],
    ])
      for (let i = 0; r && i < n; i++) {
        const [s, c] = round[y > 0 ? i : i + 1],
          [s2, c2] = round[y > 0 ? i + 1 : i];
        this.aimed(r * s, y, r * c, col);
        this.aimed(r * s2, y, r * c2, col);
        this.aimed(0, y, 0, col);
      }
    return this;
  }

  /** Smooth normals, then share corners that are the same, so the graphics card works each one out once. */
  done(crease = 0.62) {
    const { n, c: colors } = this,
      P = this.p.subarray(0, n * 3),
      limit = Math.cos(crease),
      faces = this.faces(P),
      { at, first, next } = this.spots(P),
      made = new Int32Array(n).fill(-1), // the newest finished corner at each spot, and the one before it
      before = new Int32Array(n),
      pos = new Float32Array(n * 3),
      nor = new Float32Array(n * 3),
      col = new Float32Array(n * 3),
      tint = new Float32Array(n),
      index = new Uint32Array(n);
    let count = 0;
    for (let i = 0, q = 0; i < n; i++, q += 3) {
      const f = ((i / 3) | 0) * 4,
        x = faces[f],
        y = faces[f + 1],
        z = faces[f + 2];
      let nx = 0,
        ny = 0,
        nz = 0;
      for (let j = first[at[i]]; j >= 0; j = next[j]) {
        const g = ((j / 3) | 0) * 4;
        if (x * faces[g] + y * faces[g + 1] + z * faces[g + 2] <= limit) continue;
        nx += faces[g] * faces[g + 3];
        ny += faces[g + 1] * faces[g + 3];
        nz += faces[g + 2] * faces[g + 3];
      }
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1,
        { r, g, b, k = 0 } = colors[i];
      nx /= l;
      ny /= l;
      nz /= l;
      let v = made[at[i]];
      for (; v >= 0; v = before[v]) {
        const a = v * 3;
        if (
          tint[v] === k &&
          nor[a] * nx + nor[a + 1] * ny + nor[a + 2] * nz > 0.9995 &&
          Math.abs(col[a] - r) + Math.abs(col[a + 1] - g) + Math.abs(col[a + 2] - b) < 1e-4
        )
          break;
      }
      if (v < 0) {
        v = count++;
        before[v] = made[at[i]];
        made[at[i]] = v;
        const a = v * 3;
        pos[a] = P[q];
        pos[a + 1] = P[q + 1];
        pos[a + 2] = P[q + 2];
        nor[a] = nx;
        nor[a + 1] = ny;
        nor[a + 2] = nz;
        col[a] = r;
        col[a + 1] = g;
        col[a + 2] = b;
        tint[v] = k;
      }
      index[i] = v;
    }
    const geo = new T.BufferGeometry(),
      put = (name, a, size) => geo.setAttribute(name, new T.BufferAttribute(a.slice(0, count * size), size));
    put('position', pos, 3);
    put('normal', nor, 3);
    put('color', col, 3);
    put('tint', tint, 1);
    geo.setIndex(new T.BufferAttribute(count < 65536 ? new Uint16Array(index) : index, 1));
    geo.computeBoundingSphere();
    return geo;
  }

  /** Direction and size of every triangle. */
  faces(P) {
    const F = new Float64Array((P.length / 9) * 4);
    for (let o = 0, t = 0; o < P.length; o += 9, t += 4) {
      const ax = P[o + 3] - P[o],
        ay = P[o + 4] - P[o + 1],
        az = P[o + 5] - P[o + 2],
        bx = P[o + 6] - P[o],
        by = P[o + 7] - P[o + 1],
        bz = P[o + 8] - P[o + 2],
        x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx,
        l = Math.sqrt(x * x + y * y + z * z) || 1;
      F[t] = x / l;
      F[t + 1] = y / l;
      F[t + 2] = z / l;
      F[t + 3] = l;
    }
    return F;
  }

  /** Which corners sit in the same place. at: the first corner there. first and next: all corners of a place in a row. */
  spots(P) {
    const n = P.length / 3,
      grid = new Int32Array(P.length),
      at = new Int32Array(n),
      first = new Int32Array(n).fill(-1),
      last = new Int32Array(n),
      next = new Int32Array(n).fill(-1);
    for (let i = 0; i < P.length; i++) grid[i] = Math.round(P[i] * GRID);
    let room = 16;
    while (room < n * 2) room *= 2;
    const table = new Int32Array(room).fill(-1);
    for (let i = 0, q = 0; i < n; i++, q += 3) {
      const x = grid[q],
        y = grid[q + 1],
        z = grid[q + 2];
      let h = Math.imul(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791), 0x9e3779b1) >>> 0;
      for (h %= room; table[h] >= 0; h = (h + 1) % room) {
        const o = table[h] * 3;
        if (grid[o] === x && grid[o + 1] === y && grid[o + 2] === z) break;
      }
      if (table[h] < 0) table[h] = i;
      const a = (at[i] = table[h]);
      if (first[a] < 0) first[a] = i;
      else next[last[a]] = i;
      last[a] = i;
    }
    return { at, first, next };
  }
}
