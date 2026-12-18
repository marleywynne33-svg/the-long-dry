/**
 * Fading, so the player is never hidden:
 * - Inside a building, its roofs disappear. Its walls in front of the player (south or east)
 *   go see-through: all exterior walls, and inside walls within a few metres.
 * - Anywhere, tall things in front of the player that cover the player on screen go see-through.
 * Opacity eases toward its target, so nothing pops.
 * Milestone 6B, a two-storey building (reference 31): from outside, both storeys and the roof (the inside of the upper floor is
 * under the roof and not drawn); downstairs inside, the upper floor and roof are hidden as a roof is; climbing its stairs, the
 * upper floor fades in over about half a second; upstairs, the roof is hidden and the ground floor shows only as a plain block
 * (its outside walls; the stairs show through the stairwell).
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
  let front = 0, back = 0;
  for (let k = 0; k < 3; k++) {
    if (a[k + 3] <= b[k] + e) back++;
    else if (b[k + 3] <= a[k] + e) front++;
  }
  // Apart along axes that disagree: neither can cover the other (see depthsort.js compareBoxes).
  if (front || back) return front > 0 && back === 0;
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
 * Where the player is, for fading: the room, the building they are inside (or -1), the floor, whether they are on a flight of
 * stairs, and their height.
 * @param {any} world
 * @param {number} x
 * @param {number} y
 * @param {number} [z] floor
 * @param {number} [stair] the flight stood on, or -1
 * @param {number} [h] height in metres
 * @returns {{room:number, inside:number, level:number, onStair:boolean, h:number}}
 */
export function playerPlace(world, x, y, z = 0, stair = -1, h = 0) {
  const tx = Math.floor(x), ty = Math.floor(y);
  const level = world.levels[z] ? z : 0;
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return { room: -1, inside: -1, level, onStair: false, h };
  const room = world.levels[level].room[ty * world.width + tx];
  const inside = room >= 0 && !world.rooms[room].outdoor ? world.rooms[room].building : -1;
  return { room, inside, level, onStair: stair >= 0, h };
}

/**
 * Is a drawable shown at all, by floors (Milestone 6B)? 1 shown, 0 hidden; other drawables are left to the usual rules.
 * @param {any} d
 * @param {{inside:number, level:number, onStair:boolean, h:number}} place
 * @param {any} cfg data/render.json fade
 * @returns {number} 0 or 1, or -1 when floors have nothing to say
 */
export function floorTarget(d, place, cfg) {
  if (!d.twoStorey || d.building === undefined || d.building < 0) return -1;
  const lv = d.level || 0, kind = d.kind;
  if (place.inside === d.building) {
    if (place.onStair) return lv === 1 ? (place.h >= (cfg.upperShowHeight ?? 0.25) ? -1 : 0) : -1;
    if (place.level === 1) {
      // Upstairs: the ground floor is a plain block, its outside walls only; the stairs show through the stairwell.
      if (lv === 0) return kind === 'stair' || ((kind === 'wall' || kind === 'door') && d.exterior) ? 1 : 0;
      return -1;
    }
    // Downstairs: the upper floor is hidden, as a roof is.
    return lv === 1 ? 0 : -1;
  }
  // Outside it: both storeys and the roof. The inside of the upper floor is under the roof: only its outside walls are drawn.
  if (lv === 1) return (kind === 'wall' || kind === 'door') && d.exterior ? -1 : 0;
  return -1;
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
  const ft = floorTarget(d, place, cfg);
  if (ft === 0) return 0;
  if (d.kind === 'roof') {
    if (d.building === place.inside) return 0;
    if (place.room >= 0 && d.covers && d.covers.includes(place.room)) return 0;
  }
  // The walls of the floor you are on fade in front of you (upstairs, not the plain block below you).
  if ((d.kind === 'wall' || d.kind === 'door') && place.inside >= 0 && d.building === place.inside && ((d.level || 0) === (place.level || 0) || place.onStair)) {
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
  // An upper floor coming into view or going comes and goes evenly over about half a second (data/render.json fade.floorSeconds).
  const lin = dt <= 0 ? 1 : dt / Math.max(0.01, cfg.floorSeconds ?? 0.5);
  for (let i = 0; i < list.length; i++) {
    const d = list[i];
    d.target = fadeTarget(d, place, px, py, pbox, prect, cfg);
    if (d.twoStorey && d.level === 1 && d.building === place.inside) {
      const delta = d.target - d.alpha;
      d.alpha += Math.sign(delta) * Math.min(Math.abs(delta), lin);
    } else d.alpha += (d.target - d.alpha) * k;
    if (Math.abs(d.target - d.alpha) < 0.004) d.alpha = d.target;
  }
}
