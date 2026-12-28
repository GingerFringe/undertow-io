// Distances to a ship's hull. A hull is a line along the keel with a width around it.
import { clamp } from '../math.js';

/** Distance from a point to a ship's keel line. Subtract s.wid to get the distance to the hull. */
export function pointGap(s, x, z) {
  const fx = Math.sin(s.h),
    fz = Math.cos(s.h),
    half = s.len - s.wid,
    t = clamp((x - s.x) * fx + (z - s.z) * fz, -half, half);
  return Math.hypot(x - s.x - fx * t, z - s.z - fz * t);
}

/** Closest gap between two keels, sampled along both. */
export function keelGap(a, b) {
  const ka = a.len - a.wid,
    kb = b.len - b.wid,
    ax = Math.sin(a.h),
    az = Math.cos(a.h),
    bx = Math.sin(b.h),
    bz = Math.cos(b.h),
    best = { d: 1e9, x: 0, z: 0 };
  const keep = (x, z) => {
    const d = Math.hypot(x, z);
    if (d < best.d) {
      best.d = d;
      best.x = x;
      best.z = z;
    }
  };
  for (let i = -2; i <= 2; i++) {
    const px = a.x + (ax * ka * i) / 2,
      pz = a.z + (az * ka * i) / 2,
      u = clamp((px - b.x) * bx + (pz - b.z) * bz, -kb, kb);
    keep(b.x + bx * u - px, b.z + bz * u - pz);
    const qx = b.x + (bx * kb * i) / 2,
      qz = b.z + (bz * kb * i) / 2,
      t = clamp((qx - a.x) * ax + (qz - a.z) * az, -ka, ka);
    keep(qx - a.x - ax * t, qz - a.z - az * t);
  }
  return best;
}
