/**
 * Orientation helpers for furniture and other recipes drawn in local coordinates.
 * Local frame: u along the width, v along the depth, front faces +v. "face" names where the front points.
 * Compass: N = -y (up-right on screen), E = +x, S = +y, W = -x.
 */

export const FACES = Object.freeze(['S', 'E', 'N', 'W']);

const COMPASS = { E: 0, SE: 1, S: 2, SW: 3, W: 4, NW: 5, N: 6, NE: 7 };

/**
 * Angle in radians for a compass name (E = 0, S = +pi/2), or a number passed through.
 * @param {string|number} face
 * @returns {number}
 */
export function compassToAngle(face) {
  if (typeof face === 'number') return face;
  const i = COMPASS[String(face).toUpperCase()];
  if (i === undefined) throw new Error('Unknown direction "' + face + '"');
  return i * Math.PI / 4;
}

/**
 * Footprint size after rotation.
 * @param {number} w local width
 * @param {number} d local depth
 * @param {string} face S, E, N or W
 * @returns {[number, number]} [size along x, size along y]
 */
export function orientSize(w, d, face) {
  return face === 'E' || face === 'W' ? [d, w] : [w, d];
}

/**
 * Map a local point to a world offset from the footprint's minimum corner.
 * @param {number} u
 * @param {number} v
 * @param {number} w
 * @param {number} d
 * @param {string} face
 * @returns {[number, number]}
 */
export function orientPoint(u, v, w, d, face) {
  switch (face) {
    case 'N': return [w - u, d - v];
    case 'E': return [v, w - u];
    case 'W': return [d - v, u];
    default: return [u, v];
  }
}

/**
 * Map a local box [u0,v0,z0,u1,v1,z1] to a world-offset box [x0,y0,z0,x1,y1,z1].
 * @param {number[]} b
 * @param {number} w
 * @param {number} d
 * @param {string} face
 * @returns {number[]}
 */
export function orientBox(b, w, d, face) {
  const p = orientPoint(b[0], b[1], w, d, face);
  const q = orientPoint(b[3], b[4], w, d, face);
  return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), b[2], Math.max(p[0], q[0]), Math.max(p[1], q[1]), b[5]];
}

/**
 * Map a local 2D rect [u0,v0,u1,v1] to a world-offset rect [x0,y0,x1,y1].
 * @param {number[]} r
 * @param {number} w
 * @param {number} d
 * @param {string} face
 * @returns {number[]}
 */
export function orientRect(r, w, d, face) {
  const b = orientBox([r[0], r[1], 0, r[2], r[3], 0], w, d, face);
  return [b[0], b[1], b[3], b[4]];
}

/**
 * World direction of a local face normal: 'px' (+x), 'py' (+y), 'nx' or 'ny'.
 * Only px and py faces can be seen by the camera.
 * @param {'front'|'back'|'left'|'right'} local
 * @param {string} face
 * @returns {'px'|'py'|'nx'|'ny'}
 */
export function orientFace(local, face) {
  const n = { front: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] }[local];
  if (!n) throw new Error('Unknown face "' + local + '"');
  let a = n[0], b = n[1];
  if (face === 'N') { a = -a; b = -b; } else if (face === 'E') { [a, b] = [b, -a]; } else if (face === 'W') { [a, b] = [-b, a]; }
  if (a > 0) return 'px';
  if (a < 0) return 'nx';
  return b > 0 ? 'py' : 'ny';
}
