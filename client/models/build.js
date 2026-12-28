// Collects triangles for a model, then shades them smoothly except across sharp edges.
import * as T from 'three';

/** A color. "k" says how the shader treats it; see PAINT. */
export const C = hex => new T.Color(hex).convertSRGBToLinear();

// Paint slots. Slots from HULL up take their color from the ship's skin, so one model serves every skin.
export const PAINT = { OWN: 0, FLAG: 1, LIT: 2, HULL: 3, DECK: 4, TRIM: 5, SAIL: 6 };
export const slot = (k, r = 1, g = r, b = r) => Object.assign(new T.Color(r, g, b), { k });
export const lit = c => Object.assign(c.clone(), { k: PAINT.LIT });

const box = new T.Matrix4(),
  spin = new T.Quaternion(),
  turn = new T.Euler();

export class Build {
  constructor() {
    this.p = []; // corners
    this.c = []; // colors
    this.k = []; // paint slots
  }

  tri(a, b, c, col) {
    this.corner(a, col);
    this.corner(b, col);
    this.corner(c, col);
  }

  corner(v, col) {
    this.p.push(v[0], v[1], v[2]);
    this.c.push(col.r, col.g, col.b);
    this.k.push(col.k || 0);
  }

  quad(a, b, c, d, col) {
    this.tri(a, b, c, col);
    this.tri(a, c, d, col);
  }

  /** Any three.js shape. o: at, rot, scale. */
  add(geo, col, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo,
      a = g.attributes.position;
    spin.setFromEuler(turn.set(...rot));
    a.applyMatrix4(box.compose(new T.Vector3(...at), spin, new T.Vector3(...scale)));
    for (let i = 0; i < a.count; i++) this.corner([a.getX(i), a.getY(i), a.getZ(i)], col);
    return this;
  }
  box(w, h, d, col, o) {
    return this.add(new T.BoxGeometry(w, h, d), col, o);
  }
  cyl(top, bottom, h, n, col, o) {
    return this.add(new T.CylinderGeometry(top, bottom, h, n), col, o);
  }
  ball(r, col, o) {
    return this.add(new T.IcosahedronGeometry(r, r < 0.5 ? 1 : 2), col, o);
  }
  cone(r, h, n, col, o) {
    return this.add(new T.ConeGeometry(r, h, n), col, o);
  }

  /** A round bar from p to q. */
  rod(p, q, r, col, r2 = r, n = 6) {
    const a = new T.Vector3(...p),
      b = new T.Vector3(...q),
      d = b.clone().sub(a),
      m = a.clone().add(b).multiplyScalar(0.5);
    turn.setFromQuaternion(spin.setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()));
    return this.cyl(r2, r, d.length(), n, col, { at: m.toArray(), rot: [turn.x, turn.y, turn.z] });
  }

  /** Smooth normals, then share corners that are the same, so the graphics card works each one out once. */
  done(crease = 0.62) {
    const { p: P, c: K, k: slots } = this,
      n = P.length / 3,
      limit = Math.cos(crease),
      faces = this.faces(),
      { spot, at } = this.spots(),
      out = { pos: [], nor: [], col: [], tint: [] },
      made = at.map(() => []),
      index = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      const f = ((i / 3) | 0) * 4,
        N = [0, 0, 0];
      for (const t of at[spot[i]]) {
        const g = t * 4;
        if (faces[f] * faces[g] + faces[f + 1] * faces[g + 1] + faces[f + 2] * faces[g + 2] <= limit) continue;
        for (let a = 0; a < 3; a++) N[a] += faces[g + a] * faces[g + 3];
      }
      const l = Math.hypot(...N) || 1,
        q = i * 3;
      for (let a = 0; a < 3; a++) N[a] /= l;
      const same = v => {
        const a = v * 3,
          { nor, col, tint } = out;
        return (
          tint[v] === slots[i] &&
          nor[a] * N[0] + nor[a + 1] * N[1] + nor[a + 2] * N[2] > 0.9995 &&
          Math.abs(col[a] - K[q]) + Math.abs(col[a + 1] - K[q + 1]) + Math.abs(col[a + 2] - K[q + 2]) < 1e-4
        );
      };
      let v = made[spot[i]].find(same);
      if (v === undefined) {
        v = out.tint.length;
        made[spot[i]].push(v);
        out.pos.push(P[q], P[q + 1], P[q + 2]);
        out.nor.push(...N);
        out.col.push(K[q], K[q + 1], K[q + 2]);
        out.tint.push(slots[i]);
      }
      index[i] = v;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(out.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(out.nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(out.col, 3));
    g.setAttribute('tint', new T.Float32BufferAttribute(out.tint, 1));
    g.setIndex(new T.BufferAttribute(out.tint.length < 65536 ? new Uint16Array(index) : index, 1));
    g.computeBoundingSphere();
    return g;
  }

  /** Direction and size of every triangle. */
  faces() {
    const P = this.p,
      F = new Float32Array((P.length / 9) * 4);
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
        l = Math.hypot(x, y, z) || 1;
      F[t] = x / l;
      F[t + 1] = y / l;
      F[t + 2] = z / l;
      F[t + 3] = l;
    }
    return F;
  }

  /** Which corners sit in the same place, and the triangles that meet there. */
  spots() {
    const P = this.p,
      n = P.length / 3,
      spot = new Int32Array(n),
      at = [],
      ids = new Map(),
      grid = v => Math.round(v * 200) + 65536;
    for (let i = 0; i < n; i++) {
      const key = grid(P[i * 3]) * 17179869184 + grid(P[i * 3 + 1]) * 131072 + grid(P[i * 3 + 2]);
      let id = ids.get(key);
      if (id === undefined) {
        ids.set(key, (id = at.length));
        at.push([]);
      }
      spot[i] = id;
      at[id].push((i / 3) | 0);
    }
    return { spot, at };
  }
}
