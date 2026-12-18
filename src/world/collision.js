/**
 * Circle collision against walls, closed doors, windows, fences, door frames, open door leaves,
 * solid furniture, props, unwalkable terrain and the map edge.
 * Movement is split into short substeps; each is resolved by pushing out of overlaps.
 * If a substep cannot be resolved, the mover slides on one axis or stays put: it never ends inside anything.
 */
import { FEATURE, edgeIndexN, edgeIndexW } from './world.js';
import { SHAPE_RECT, queryColliders, collidersOf } from './colliders.js';

const ids = new Int32Array(256);
const EPS = 1e-6;

function pushRect(pos, r, x0, y0, x1, y1) {
  const cx = pos.x < x0 ? x0 : pos.x > x1 ? x1 : pos.x;
  const cy = pos.y < y0 ? y0 : pos.y > y1 ? y1 : pos.y;
  const dx = pos.x - cx, dy = pos.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return 0;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    const k = (r - d) / d;
    pos.x += dx * k; pos.y += dy * k;
    return r - d;
  }
  const l = pos.x - x0, rt = x1 - pos.x, t = pos.y - y0, b = y1 - pos.y;
  const m = Math.min(l, rt, t, b);
  if (m === l) pos.x = x0 - r; else if (m === rt) pos.x = x1 + r; else if (m === t) pos.y = y0 - r; else pos.y = y1 + r;
  return r + m;
}

function pushCircle(pos, r, cx, cy, cr) {
  const dx = pos.x - cx, dy = pos.y - cy;
  const rr = r + cr;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return 0;
  const d = Math.sqrt(d2);
  if (d < 1e-9) { pos.x += rr; return rr; }
  const k = (rr - d) / d;
  pos.x += dx * k; pos.y += dy * k;
  return rr - d;
}

/**
 * Push out of one edge's solid parts. Returns penetration depth before the push.
 * @param {import('./world.js').World} w
 * @param {{x:number, y:number}} pos
 * @param {number} r
 * @param {'N'|'W'} side
 * @param {number} ex
 * @param {number} ey
 * @param {number} z
 * @returns {number}
 */
export function pushEdge(w, pos, r, side, ex, ey, z) {
  const L = w.levels[z];
  const isN = side === 'N';
  const i = isN ? edgeIndexN(w, ex, ey) : edgeIndexW(w, ex, ey);
  const type = isN ? L.edgeN[i] : L.edgeW[i];
  if (!type) return 0;
  const wt = w.wallTypes[type];
  if (!wt.blocksMove) return 0;
  const feat = isN ? L.featN[i] : L.featW[i];
  const t = wt.thickness / 2, f = w.edgeConfig.frame;
  const a0 = isN ? ex : ey, c = isN ? ey : ex;
  let full = feat === FEATURE.none || feat === FEATURE.window;
  let door = null;
  if (feat === FEATURE.door || feat === FEATURE.gate) {
    door = w.doors[(isN ? L.doorN[i] : L.doorW[i]) - 1];
    full = !door.open;
  }
  let worst = 0;
  if (full) {
    worst = isN ? pushRect(pos, r, a0 - t, c - t, a0 + 1 + t, c + t) : pushRect(pos, r, c - t, a0 - t, c + t, a0 + 1 + t);
    return worst;
  }
  // Frame posts at both ends of an opening.
  worst = Math.max(worst, isN ? pushRect(pos, r, a0 - t, c - t, a0 + f, c + t) : pushRect(pos, r, c - t, a0 - t, c + t, a0 + f));
  worst = Math.max(worst, isN ? pushRect(pos, r, a0 + 1 - f, c - t, a0 + 1 + t, c + t) : pushRect(pos, r, c - t, a0 + 1 - f, c + t, a0 + 1 + t));
  if (door && door.leafRect) {
    const lr = door.leafRect;
    worst = Math.max(worst, pushRect(pos, r, lr[0], lr[1], lr[2], lr[3]));
  }
  return worst;
}

/**
 * One pass of pushing out of everything nearby. Returns the worst penetration found.
 * @param {import('./world.js').World} w
 * @param {{x:number, y:number}} pos
 * @param {number} r
 * @param {number} z
 * @returns {number}
 */
export function pushOutOnce(w, pos, r, z) {
  let worst = 0;
  const level = w.levels[z];
  // A floor the world does not have is nothing to stand on: push nowhere, report it as solid.
  if (!level) return r;
  if (pos.x < r) { worst = Math.max(worst, r - pos.x); pos.x = r; }
  if (pos.y < r) { worst = Math.max(worst, r - pos.y); pos.y = r; }
  if (pos.x > w.width - r) { worst = Math.max(worst, pos.x - (w.width - r)); pos.x = w.width - r; }
  if (pos.y > w.height - r) { worst = Math.max(worst, pos.y - (w.height - r)); pos.y = w.height - r; }
  const reach = r + 0.2;
  const tx0 = Math.max(0, Math.floor(pos.x - reach)), tx1 = Math.min(w.width - 1, Math.floor(pos.x + reach));
  const ty0 = Math.max(0, Math.floor(pos.y - reach)), ty1 = Math.min(w.height - 1, Math.floor(pos.y + reach));
  for (let ey = ty0; ey <= ty1 + 1; ey++) {
    for (let ex = tx0; ex <= tx1; ex++) worst = Math.max(worst, pushEdge(w, pos, r, 'N', ex, ey, z));
  }
  for (let ey = ty0; ey <= ty1; ey++) {
    for (let ex = tx0; ex <= tx1 + 1; ex++) worst = Math.max(worst, pushEdge(w, pos, r, 'W', ex, ey, z));
  }
  const ix = collidersOf(w, z);
  if (ix) {
    const n = queryColliders(ix, pos.x - r, pos.y - r, pos.x + r, pos.y + r, ids);
    for (let k = 0; k < n; k++) {
      const s = ids[k], o = s * 4;
      const d = ix.kind[s] === SHAPE_RECT
        ? pushRect(pos, r, ix.data[o], ix.data[o + 1], ix.data[o + 2], ix.data[o + 3])
        : pushCircle(pos, r, ix.data[o], ix.data[o + 1], ix.data[o + 2]);
      if (d > worst) worst = d;
    }
  }
  const terrain = level.terrain, types = w.terrainTypes;
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (types[terrain[ty * w.width + tx]].walkable === false) worst = Math.max(worst, pushRect(pos, r, tx, ty, tx + 1, ty + 1));
    }
  }
  return worst;
}

const probe = { x: 0, y: 0 };

/**
 * How deep a circle at (x,y) overlaps anything solid (0 = free). Does not move anything.
 * @param {import('./world.js').World} w
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {number} [z]
 * @returns {number}
 */
export function penetration(w, x, y, r, z = 0) {
  probe.x = x; probe.y = y;
  const d = pushOutOnce(w, probe, r, z);
  return d;
}

/**
 * True if a circle fits at (x,y).
 * @param {import('./world.js').World} w
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {number} [z]
 * @returns {boolean}
 */
export function isFree(w, x, y, r, z = 0) {
  return penetration(w, x, y, r, z) <= 1e-4;
}

/**
 * Push a circle out of overlaps. Returns true if it ends up free.
 * @param {import('./world.js').World} w
 * @param {{x:number, y:number}} pos
 * @param {number} r
 * @param {number} z
 * @param {number} iterations
 * @returns {boolean}
 */
export function resolveCircle(w, pos, r, z, iterations) {
  for (let it = 0; it < iterations; it++) {
    if (pushOutOnce(w, pos, r, z) <= EPS) return true;
  }
  return isFree(w, pos.x, pos.y, r, z);
}

function tryStep(w, pos, ox, oy, nx, ny, r, z, iters) {
  pos.x = nx; pos.y = ny;
  if (resolveCircle(w, pos, r, z, iters) && Math.abs(pos.x - ox) < 0.5 && Math.abs(pos.y - oy) < 0.5) return true;
  pos.x = ox; pos.y = oy;
  return false;
}

/**
 * Move a circle by (dx,dy), sliding along obstacles. pos is updated in place.
 * @param {import('./world.js').World} w
 * @param {{x:number, y:number}} pos
 * @param {number} dx
 * @param {number} dy
 * @param {number} r
 * @param {number} z
 * @param {{maxSubstep:number, iterations:number}} o
 * @returns {boolean} true if movement was stopped short somewhere
 */
export function moveCircle(w, pos, dx, dy, r, z, o) {
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-9) return false;
  const n = Math.max(1, Math.ceil(dist / o.maxSubstep));
  const sx = dx / n, sy = dy / n;
  let blocked = false;
  for (let i = 0; i < n; i++) {
    const ox = pos.x, oy = pos.y;
    if (tryStep(w, pos, ox, oy, ox + sx, oy + sy, r, z, o.iterations)) {
      if (Math.abs(pos.x - (ox + sx)) > 1e-6 || Math.abs(pos.y - (oy + sy)) > 1e-6) blocked = true;
      continue;
    }
    blocked = true;
    if (tryStep(w, pos, ox, oy, ox + sx, oy, r, z, o.iterations)) continue;
    if (tryStep(w, pos, ox, oy, ox, oy + sy, r, z, o.iterations)) continue;
    break;
  }
  return blocked;
}

/**
 * Nearest free spot to (x,y) for a circle, searching outward in rings. Returns null if none within maxRadius.
 * @param {import('./world.js').World} w
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {number} [z]
 * @param {number} [maxRadius]
 * @returns {{x:number, y:number}|null}
 */
export function findFreeSpot(w, x, y, r, z = 0, maxRadius = 6) {
  if (isFree(w, x, y, r, z)) return { x, y };
  for (let ring = 0.1; ring <= maxRadius; ring += 0.1) {
    const steps = Math.max(8, Math.ceil(ring * 24));
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const px = x + Math.cos(a) * ring, py = y + Math.sin(a) * ring;
      if (isFree(w, px, py, r, z)) return { x: px, y: py };
    }
  }
  return null;
}
