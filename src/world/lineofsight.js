/**
 * Segment tests against tile edges: does a straight line from A to B pass through something?
 * mode 'move' : walls, windows, fences, closed doors and door frames block.
 * mode 'sight': walls and closed doors block; windows, fences and openings do not.
 * mode 'sound': walls, unbroken windows and closed doors count; fences, openings, open or broken
 *               doors and broken windows do not (each one counted muffles a noise).
 */
import { FEATURE, edgeIndexN, edgeIndexW, hasEdgeN, hasEdgeW } from './world.js';
import { blocksSight } from './bars.js';

/**
 * Does the edge block at a point `along` (0..1 from its start) for the given mode?
 * @param {import('./world.js').World} w
 * @param {'N'|'W'} side
 * @param {number} ex
 * @param {number} ey
 * @param {number} along
 * @param {'move'|'sight'|'sound'} mode
 * @param {number} z
 * @returns {boolean}
 */
export function edgeBlocksAt(w, side, ex, ey, along, mode, z) {
  const isN = side === 'N';
  if (isN ? !hasEdgeN(w, ex, ey) : !hasEdgeW(w, ex, ey)) return false;
  const L = w.levels[z];
  const i = isN ? edgeIndexN(w, ex, ey) : edgeIndexW(w, ex, ey);
  const type = isN ? L.edgeN[i] : L.edgeW[i];
  if (!type) return false;
  const wt = w.wallTypes[type];
  const feat = isN ? L.featN[i] : L.featW[i];
  const f = w.edgeConfig.frame;
  const inFrame = along < f || along > 1 - f;
  if (mode === 'sound') {
    if (!wt.blocksSight || feat === FEATURE.opening) return false;
    if (feat === FEATURE.door || feat === FEATURE.gate) return !w.doors[(isN ? L.doorN[i] : L.doorW[i]) - 1].open;
    if (feat === FEATURE.window) {
      const wi = isN ? (L.winN ? L.winN[i] : 0) : (L.winW ? L.winW[i] : 0);
      return !(wi && w.windows[wi - 1].broken);
    }
    return true;
  }
  if (mode === 'sight') {
    if (!wt.blocksSight) return false;
    if (feat === FEATURE.window && L.winN) {
      // Two planks or more, a sheet of metal or a tarp over a window: nothing can be seen through it.
      const k = isN ? L.winN[i] : L.winW[i], win = k ? w.windows[k - 1] : null;
      if (win && win.bar && blocksSight(w.barricadeCfg, win)) return true;
    }
    if (feat === FEATURE.window || feat === FEATURE.opening) return inFrame;
    if (feat === FEATURE.door || feat === FEATURE.gate) {
      const d = w.doors[(isN ? L.doorN[i] : L.doorW[i]) - 1];
      return d.open ? inFrame : true;
    }
    return true;
  }
  if (!wt.blocksMove) return false;
  if (feat === FEATURE.opening) return inFrame;
  if (feat === FEATURE.door || feat === FEATURE.gate) {
    const d = w.doors[(isN ? L.doorN[i] : L.doorW[i]) - 1];
    return d.open ? inFrame : true;
  }
  return true;
}

/**
 * True if the segment from (x0,y0) to (x1,y1) crosses a blocking edge.
 * An edge given in `ignore` ({side,x,y}) is skipped, so you can test reaching a door itself.
 * @param {import('./world.js').World} w
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {'move'|'sight'|'sound'} mode
 * @param {number} [z]
 * @param {{side:string, x:number, y:number}|null} [ignore]
 * @returns {boolean}
 */
export function segmentBlocked(w, x0, y0, x1, y1, mode, z = 0, ignore = null) {
  return countCrossings(w, x0, y0, x1, y1, mode, z, ignore, 1) > 0;
}

/**
 * How many blocking edges the segment from (x0,y0) to (x1,y1) crosses (stops counting at `limit`).
 * @param {import('./world.js').World} w
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {'move'|'sight'|'sound'} mode
 * @param {number} [z]
 * @param {{side:string, x:number, y:number}|null} [ignore]
 * @param {number} [limit]
 * @returns {number}
 */
export function countCrossings(w, x0, y0, x1, y1, mode, z = 0, ignore = null, limit = Infinity) {
  const dx = x1 - x0, dy = y1 - y0;
  let n = 0;
  // Crossings of vertical lines x = X (west edges).
  if (dx !== 0) {
    const step = dx > 0 ? 1 : -1;
    for (let X = dx > 0 ? Math.floor(x0) + 1 : Math.ceil(x0) - 1; dx > 0 ? X <= x1 : X >= x1; X += step) {
      const k = (X - x0) / dx;
      const y = y0 + dy * k;
      const ey = Math.floor(y);
      if (ignore && ignore.side === 'W' && ignore.x === X && ignore.y === ey) continue;
      if (edgeBlocksAt(w, 'W', X, ey, y - ey, mode, z) && ++n >= limit) return n;
    }
  }
  // Crossings of horizontal lines y = Y (north edges).
  if (dy !== 0) {
    const step = dy > 0 ? 1 : -1;
    for (let Y = dy > 0 ? Math.floor(y0) + 1 : Math.ceil(y0) - 1; dy > 0 ? Y <= y1 : Y >= y1; Y += step) {
      const k = (Y - y0) / dy;
      const x = x0 + dx * k;
      const ex = Math.floor(x);
      if (ignore && ignore.side === 'N' && ignore.x === ex && ignore.y === Y) continue;
      if (edgeBlocksAt(w, 'N', ex, Y, x - ex, mode, z) && ++n >= limit) return n;
    }
  }
  return n;
}

/**
 * How far along the segment from (x0,y0) to (x1,y1) the first blocking edge is, as a fraction
 * 0..1 (1 if nothing blocks).
 * @param {import('./world.js').World} w
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {'move'|'sight'|'sound'} mode
 * @param {number} [z]
 * @returns {number}
 */
export function firstCrossing(w, x0, y0, x1, y1, mode, z = 0) {
  const dx = x1 - x0, dy = y1 - y0;
  let best = 1;
  if (dx !== 0) {
    const step = dx > 0 ? 1 : -1;
    for (let X = dx > 0 ? Math.floor(x0) + 1 : Math.ceil(x0) - 1; dx > 0 ? X <= x1 : X >= x1; X += step) {
      const k = (X - x0) / dx;
      if (k >= best) break;
      const y = y0 + dy * k, ey = Math.floor(y);
      if (edgeBlocksAt(w, 'W', X, ey, y - ey, mode, z)) { best = k; break; }
    }
  }
  if (dy !== 0) {
    const step = dy > 0 ? 1 : -1;
    for (let Y = dy > 0 ? Math.floor(y0) + 1 : Math.ceil(y0) - 1; dy > 0 ? Y <= y1 : Y >= y1; Y += step) {
      const k = (Y - y0) / dy;
      if (k >= best) break;
      const x = x0 + dx * k, ex = Math.floor(x);
      if (edgeBlocksAt(w, 'N', ex, Y, x - ex, mode, z)) { best = k; break; }
    }
  }
  return best;
}
