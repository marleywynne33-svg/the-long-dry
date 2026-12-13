/**
 * Drawable records: everything drawn in the depth-sorted pass (walls, fences, door leaves,
 * furniture, props, characters, roofs). Each has a 3D sort box in metres, a screen rectangle in
 * world px that covers every pixel it paints, a draw function and its fade state.
 */
import { boxRect } from './iso.js';

/**
 * @typedef {Object} Drawable
 * @property {string} kind
 * @property {number[]} box   [x0,y0,z0,x1,y1,z1] sort box, metres
 * @property {number[]} rect  [u0,v0,u1,v1] painted extent, world px
 * @property {(ctx: CanvasRenderingContext2D, d: Drawable, rc: any) => void} draw
 * @property {((d: Drawable, rc: any) => void)|null} update  per-frame refresh for moving things
 * @property {number} alpha   current opacity (fading)
 * @property {number} target  opacity being eased toward
 * @property {boolean} occluder  may fade when it hides the player
 * @property {number} building  building index or -1
 */

/**
 * Create a drawable. Extra fields are copied on.
 * @param {string} kind
 * @param {number[]} box
 * @param {(ctx: CanvasRenderingContext2D, d: Drawable, rc: any) => void} draw
 * @param {Object} [extra]
 * @returns {Drawable & Object}
 */
export function makeDrawable(kind, box, draw, extra = {}) {
  const d = { kind, box: box.slice(), rect: [0, 0, 0, 0], draw, update: null, alpha: 1, target: 1, occluder: false, building: -1, pad: 2, ...extra };
  refreshRect(d);
  return d;
}

/**
 * Recompute the screen rectangle from the sort box (plus padding for outlines).
 * Drawables whose picture spills outside their box set their own rect instead.
 * @param {any} d
 * @returns {void}
 */
export function refreshRect(d) {
  const b = d.box;
  boxRect(b[0], b[1], b[2], b[3], b[4], b[5], d.rect, 0);
  d.rect[0] -= d.pad; d.rect[1] -= d.pad; d.rect[2] += d.pad; d.rect[3] += d.pad;
}

/**
 * Set a box in place without allocating.
 * @param {any} d
 * @param {number} x0
 * @param {number} y0
 * @param {number} z0
 * @param {number} x1
 * @param {number} y1
 * @param {number} z1
 * @returns {void}
 */
export function setBox(d, x0, y0, z0, x1, y1, z1) {
  const b = d.box;
  b[0] = x0; b[1] = y0; b[2] = z0; b[3] = x1; b[4] = y1; b[5] = z1;
}
