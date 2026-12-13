/**
 * Isometric projection (2:1 diamonds, 64x32 px tiles at zoom 1).
 * u = (x - y) * 32, v = (x + y) * 16 - z * 32. The view direction is (1,1,1): larger x+y+z is nearer the camera.
 */

export const HALF_W = 32;
export const HALF_H = 16;
export const Z_PX = 32;

/**
 * Screen u (world px) of a world point.
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function isoU(x, y) {
  return (x - y) * HALF_W;
}

/**
 * Screen v (world px) of a world point at height z metres.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number}
 */
export function isoV(x, y, z) {
  return (x + y) * HALF_H - z * Z_PX;
}

/**
 * Ground point (z = 0) under a screen position in world px.
 * @param {number} u
 * @param {number} v
 * @returns {{x:number, y:number}}
 */
export function groundAt(u, v) {
  const a = u / HALF_W, b = v / HALF_H;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/**
 * Screen rectangle (world px) covering a 3D box. Writes [u0, v0, u1, v1] into out.
 * @param {number} x0
 * @param {number} y0
 * @param {number} z0
 * @param {number} x1
 * @param {number} y1
 * @param {number} z1
 * @param {Float64Array|number[]} out
 * @param {number} [o] offset into out
 * @returns {void}
 */
export function boxRect(x0, y0, z0, x1, y1, z1, out, o = 0) {
  out[o] = (x0 - y1) * HALF_W;
  out[o + 1] = (x0 + y0) * HALF_H - z1 * Z_PX;
  out[o + 2] = (x1 - y0) * HALF_W;
  out[o + 3] = (x1 + y1) * HALF_H - z0 * Z_PX;
}
