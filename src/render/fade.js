/**
 * Fading, so the player is never hidden:
 * - Inside a building, its roofs disappear. Its walls in front of the player (south or east)
 *   go see-through: all exterior walls, and inside walls within a few metres.
 * - Anywhere, tall things in front of the player that cover the player on screen go see-through.
 * Opacity eases toward its target, so nothing pops.
 */

import { tieBreak } from './depthsort.js';

const PAIR = new Float64Array(12);

/**
 * True if box a is in front of box b (same separating-plane rule as the depth sort).
 * @param {number[]} a
 * @param {number[]} b
 * @returns {boolean}
 */
export function boxInFront(a, b) {
  const e = 1e-6;
  if (a[3] <= b[0] + e) return false;
  if (b[3] <= a[0] + e) return true;
  if (a[4] <= b[1] + e) return false;
  if (b[4] <= a[1] + e) return true;
  if (a[5] <= b[2] + e) return false;
  if (b[5] <= a[2] + e) return true;
  PAIR[0] = a[0]; PAIR[1] = a[1]; PAIR[2] = a[2]; PAIR[3] = a[3]; PAIR[4] = a[4]; PAIR[5] = a[5];
  PAIR[6] = b[0]; PAIR[7] = b[1]; PAIR[8] = b[2]; PAIR[9] = b[3]; PAIR[10] = b[4]; PAIR[11] = b[5];
  return tieBreak(PAIR, 0, 6) > 0;
}

const HEX = new Float64Array(12);

/**
 * Does the outline a box makes on screen (a hexagon: u = (x - y) 32, v = (x + y) 16 - z 32, world px) overlap the rectangle r?
 * The bounding rectangle of a long building lying across the screen covers a lot of empty ground beside it; this does not.
 * Separating-axis test with the rectangle's two axes and the hexagon's six edges.
 * @param {number[]} b box [x0, y0, z0, x1, y1, z1]
 * @param {number[]} r [u0, v0, u1, v1]
 * @returns {boolean}
 */
export function outlineHits(b, r) {
  const P = HEX;
  const put = (k, x, y, z) => { P[k * 2] = (x - y) * 32; P[k * 2 + 1] = (x + y) * 16 - z * 32; };
  put(0, b[0], b[1], b[5]); put(1, b[3], b[1], b[5]); put(2, b[3], b[1], b[2]);
  put(3, b[3], b[4], b[2]); put(4, b[0], b[4], b[2]); put(5, b[0], b[4], b[5]);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let k = 0; k < 6; k++) { u0 = Math.min(u0, P[k * 2]); u1 = Math.max(u1, P[k * 2]); v0 = Math.min(v0, P[k * 2 + 1]); v1 = Math.max(v1, P[k * 2 + 1]); }
  if (u1 < r[0] || u0 > r[2] || v1 < r[1] || v0 > r[3]) return false;
  for (let k = 0; k < 6; k++) {
    const ax = P[k * 2], ay = P[k * 2 + 1], bx = P[((k + 1) % 6) * 2], by = P[((k + 1) % 6) * 2 + 1];
    const nx = by - ay, ny = ax - bx;
    if (Math.abs(nx) + Math.abs(ny) < 1e-9) continue;
    let pMin = Infinity, pMax = -Infinity;
    for (let j = 0; j < 6; j++) { const d = P[j * 2] * nx + P[j * 2 + 1] * ny; if (d < pMin) pMin = d; if (d > pMax) pMax = d; }
    const c0 = r[0] * nx + r[1] * ny, c1 = r[2] * nx + r[1] * ny, c2 = r[0] * nx + r[3] * ny, c3 = r[2] * nx + r[3] * ny;
    if (Math.max(c0, c1, c2, c3) < pMin || Math.min(c0, c1, c2, c3) > pMax) return false;
  }
  return true;
}

/**
 * Where the player is, for fading: the room, and the building they are inside (or -1).
 * @param {any} world
 * @param {number} x
 * @param {number} y
 * @returns {{room:number, inside:number}}
 */
export function playerPlace(world, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return { room: -1, inside: -1 };
  const room = world.levels[0].room[ty * world.width + tx];
  const inside = room >= 0 && !world.rooms[room].outdoor ? world.rooms[room].building : -1;
  return { room, inside };
}

/**
 * Target opacity for one drawable.
 * @param {any} d drawable
 * @param {{room:number, inside:number}} place
 * @param {number} px player x
 * @param {number} py player y
 * @param {number[]} pbox player sort box
 * @param {number[]} prect player screen rect (padded)
 * @param {any} cfg data/render.json fade
 * @returns {number}
 */
export function fadeTarget(d, place, px, py, pbox, prect, cfg) {
  if (d.kind === 'roof') {
    if (d.building === place.inside) return 0;
    if (place.room >= 0 && d.covers && d.covers.includes(place.room)) return 0;
  }
  if ((d.kind === 'wall' || d.kind === 'door') && place.inside >= 0 && d.building === place.inside) {
    const ahead = d.side === 'N' ? d.c > py : d.c > px;
    if (ahead) {
      if (d.exterior) return cfg.alpha;
      const along = d.side === 'N' ? Math.abs(d.x + 0.5 - px) : Math.abs(d.y + 0.5 - py);
      const across = d.side === 'N' ? d.c - py : d.c - px;
      if (Math.max(along, across) <= cfg.insideRadius) return cfg.alpha;
    }
  }
  if (!d.occluder) return 1;
  const r = d.rect;
  if (r[2] < prect[0] || r[0] > prect[2] || r[3] < prect[1] || r[1] > prect[3]) return 1;
  if (!outlineHits(d.box, prect)) return 1;
  return boxInFront(d.box, pbox) ? (d.fadeTo ?? cfg.alpha) : 1;
}

/**
 * Ease every drawable's opacity toward its target.
 * @param {any[]} list drawables
 * @param {{room:number, inside:number}} place
 * @param {number} px
 * @param {number} py
 * @param {number[]} pbox
 * @param {number[]} prect
 * @param {any} cfg data/render.json fade
 * @param {number} dt real seconds
 * @returns {void}
 */
export function updateFades(list, place, px, py, pbox, prect, cfg, dt) {
  const k = dt <= 0 ? 1 : 1 - Math.exp(-cfg.speed * dt);
  for (let i = 0; i < list.length; i++) {
    const d = list[i];
    d.target = fadeTarget(d, place, px, py, pbox, prect, cfg);
    d.alpha += (d.target - d.alpha) * k;
    if (Math.abs(d.target - d.alpha) < 0.004) d.alpha = d.target;
  }
}
