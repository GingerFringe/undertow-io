// Small helpers used everywhere.
export const TAU = Math.PI * 2;
export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Any angle, brought back to between -PI and PI. */
export const wrap = a => {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};
export const rnd = (min, max) => min + Math.random() * (max - min);
export const pick = list => list[(Math.random() * list.length) | 0];
/** Roughly a bell curve between -1 and 1. */
export const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
