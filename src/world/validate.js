/**
 * Map checks run by the tests: furniture overlap, furniture through walls,
 * doors with no room to stand either side, and every door and room reachable from the start.
 * Milestone 6B: each floor is checked on its own; the upper floor is reached by the stairs whose foot is reached.
 */
import { isFree } from './collision.js';
import { segmentBlocked } from './lineofsight.js';
import { doorCentre } from './doorgeom.js';
import { roomAt } from './world.js';

function rectsOverlap(a, b) {
  return a[0] < b[2] - 1e-6 && b[0] < a[2] - 1e-6 && a[1] < b[3] - 1e-6 && b[1] < a[3] - 1e-6;
}

/**
 * Flood fill on a half-metre grid from a start point, with every door treated as open and leaf-free.
 * @param {import('./world.js').World} w
 * @param {number} sx
 * @param {number} sy
 * @param {number} r body radius
 * @param {number} [z] level
 * @param {number[][]} [more] further start points on that level
 * @returns {{reached: Uint8Array, cols: number, rows: number, step: number}}
 */
export function reachableGrid(w, sx, sy, r, z = 0, more = []) {
  const saved = w.doors.map((d) => [d.open, d.leafRect]);
  for (const d of w.doors) { d.open = true; d.leafRect = null; }
  const step = 0.5, cols = Math.floor(w.width / step) + 1, rows = Math.floor(w.height / step) + 1;
  const free = new Int8Array(cols * rows).fill(-1);
  const reached = new Uint8Array(cols * rows);
  const isFreeAt = (i) => {
    if (free[i] === -1) free[i] = isFree(w, (i % cols) * step, Math.floor(i / cols) * step, r, z) ? 1 : 0;
    return free[i] === 1;
  };
  const queue = [];
  for (const [px, py] of [[sx, sy], ...more]) {
    const start = Math.round(py / step) * cols + Math.round(px / step);
    if (!reached[start] && isFreeAt(start)) { reached[start] = 1; queue.push(start); }
  }
  while (queue.length) {
    const i = queue.pop();
    const cx = i % cols, cy = Math.floor(i / cols);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const j = ny * cols + nx;
      if (reached[j] || !isFreeAt(j)) continue;
      if (segmentBlocked(w, cx * step, cy * step, nx * step, ny * step, 'move', z)) continue;
      reached[j] = 1;
      queue.push(j);
    }
  }
  w.doors.forEach((d, k) => { d.open = saved[k][0]; d.leafRect = saved[k][1]; });
  return { reached, cols, rows, step };
}

/**
 * Check a built world. Returns a list of problems in plain language (empty if all is well).
 * @param {import('./world.js').World} w
 * @param {number} r body radius
 * @returns {string[]}
 */
export function validateWorld(w, r) {
  const problems = [];
  const solid = w.furniture.filter((f) => f.solid);
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      if ((solid[i].z || 0) !== (solid[j].z || 0)) continue;
      if (rectsOverlap(solid[i].collide, solid[j].collide)) problems.push('Furniture overlaps: ' + solid[i].type + ' #' + solid[i].id + ' and ' + solid[j].type + ' #' + solid[j].id + '.');
    }
  }
  for (const f of solid) {
    const [x0, y0, x1, y1] = f.collide;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const z = f.z || 0;
    if (segmentBlocked(w, x0 + 0.01, cy, x1 - 0.01, cy, 'move', z) || segmentBlocked(w, cx, y0 + 0.01, cx, y1 - 0.01, 'move', z)) {
      problems.push('Furniture ' + f.type + ' #' + f.id + ' at ' + f.x + ',' + f.y + ' crosses a wall.');
    }
  }
  const grids = floorGrids(w, r);
  const at = (x, y, z = 0) => grids[z] && grids[z].reached[Math.round(y / grids[z].step) * grids[z].cols + Math.round(x / grids[z].step)] === 1;
  const reachedNear = (x, y, rad, z) => {
    const step = grids[0].step;
    for (let dy = -rad; dy <= rad + 1e-9; dy += step) for (let dx = -rad; dx <= rad + 1e-9; dx += step) if (at(x + dx, y + dy, z)) return true;
    return false;
  };
  if (!at(w.start.x, w.start.y)) problems.push('The start position ' + w.start.x + ',' + w.start.y + ' has no room to stand.');
  for (const d of w.doors) {
    const c = doorCentre(d);
    const off = 0.5, z = d.z || 0;
    const a = d.side === 'N' ? [c.x, c.y - off] : [c.x - off, c.y];
    const b = d.side === 'N' ? [c.x, c.y + off] : [c.x + off, c.y];
    if (!at(a[0], a[1], z) || !at(b[0], b[1], z)) problems.push(d.name + ' (' + d.side + ' ' + d.x + ',' + d.y + (z ? ' upstairs' : '') + ') cannot be reached from both sides.');
  }
  for (const room of w.rooms) {
    let ok = false;
    const z = room.level || 0;
    for (const [rx, ry, rw, rh] of room.rects) {
      for (let y = ry; y < ry + rh && !ok; y++) for (let x = rx; x < rx + rw && !ok; x++) if (roomAt(w, x, y, z) === room.index && reachedNear(x + 0.5, y + 0.5, 0.5, z)) ok = true;
    }
    if (!ok) problems.push('Room ' + room.id + ' cannot be reached.');
  }
  return problems;
}

/**
 * What can be walked to from the start on each floor: the ground from the start, the upper floor from the top of every flight
 * of stairs whose foot is reached (Milestone 6B).
 * @param {import('./world.js').World} w
 * @param {number} r
 * @returns {any[]} grids by level
 */
export function floorGrids(w, r) {
  const g0 = reachableGrid(w, w.start.x, w.start.y, r, 0);
  const out = [g0];
  if (w.levels[1]) {
    const tops = (w.stairs || []).filter((s) => g0.reached[Math.round(s.low.y / g0.step) * g0.cols + Math.round(s.low.x / g0.step)]).map((s) => [s.high.x, s.high.y]);
    out[1] = tops.length ? reachableGrid(w, tops[0][0], tops[0][1], r, 1, tops.slice(1)) : null;
  }
  return out;
}

/**
 * Town-wide checks (Milestone 5): no two buildings overlap and all lie on the map, and every container
 * (furniture or prop that holds things) has somewhere to stand within reach, reachable from the start.
 * Doors are treated as open (a locked one can be forced), as in validateWorld.
 * @param {import('./world.js').World} w
 * @param {number} r body radius
 * @param {number} reach how far you can reach a container from (data/loot.json reach)
 * @returns {string[]} problems in plain language
 */
export function validateTown(w, r, reach) {
  const problems = [];
  const bs = w.buildings;
  for (const b of bs) {
    if (b.x < 0 || b.y < 0 || b.x + b.w > w.width || b.y + b.h > w.height) problems.push('Building ' + b.id + ' is not wholly on the map.');
  }
  for (let i = 0; i < bs.length; i++) {
    for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], c = bs[j];
      if (a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h) problems.push('Buildings overlap: ' + a.id + ' and ' + c.id + '.');
    }
  }
  const grids = floorGrids(w, r), grid = grids[0];
  const at = (x, y, z = 0) => x >= 0 && y >= 0 && !!grids[z] && grids[z].reached[Math.round(y / grid.step) * grid.cols + Math.round(x / grid.step)] === 1;
  const standable = (box, z = 0) => {
    // Any reached half-metre point within reach of the box.
    const x0 = box[0] - reach, x1 = box[2] + reach, y0 = box[1] - reach, y1 = box[3] + reach;
    for (let y = Math.ceil(y0 / grid.step) * grid.step; y <= y1; y += grid.step) {
      for (let x = Math.ceil(x0 / grid.step) * grid.step; x <= x1; x += grid.step) {
        const px = Math.max(box[0], Math.min(box[2], x)), py = Math.max(box[1], Math.min(box[3], y));
        if (Math.hypot(px - x, py - y) <= reach && at(x, y, z)) return true;
      }
    }
    return false;
  };
  for (const f of w.furniture) if (f.def.container && !standable(f.collide, f.z || 0)) problems.push('Container ' + f.type + ' #' + f.id + ' at ' + f.x + ',' + f.y + ' has nowhere to stand.');
  for (const p of w.props) {
    if (!p.def.container) continue;
    const box = p.collide && p.collide.rect ? p.collide.rect : [p.x - 0.3, p.y - 0.3, p.x + 0.3, p.y + 0.3];
    if (!standable(box, p.z || 0)) problems.push('Container ' + p.type + ' #' + p.id + ' at ' + p.x + ',' + p.y + ' has nowhere to stand.');
  }
  return problems;
}

