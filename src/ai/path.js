/**
 * Route finding: A* over the 1 m tile grid. A tile is blocked if furniture, a prop or water fills
 * its middle. Moving between tiles crosses an edge, which is free (nothing there, an opening, an
 * open or broken door), costed (a closed door, gate or window the zombie would have to bash, or a
 * broken window it would have to climb) or impossible (a wall or fence). Diagonal steps are only
 * taken when both side-by-side steps are free, so routes never cut a corner.
 * Milestone 6B: the search covers both floors (a node is a level and a tile); each flight of stairs links the tile at its foot
 * on the ground floor with the tile at its top upstairs. Upstairs, a tile with no floor (outside the building, or the
 * stairwell) is blocked, so no route ever stands in the hole.
 */
import { FEATURE, edgeIndexN, edgeIndexW, hasFloor } from '../world/world.js';
import { isFree } from '../world/collision.js';
import { barHp } from '../world/bars.js';
import { stairAt, stairLocal } from '../world/stairs.js';

const SQ2 = Math.SQRT2;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * Build the walkable-tile grid and the reusable search arrays for a world. Call once per world.
 * @param {any} w
 * @returns {any}
 */
export function buildNavGrid(w) {
  const N = w.width * w.height, levels = w.levels[1] ? 2 : 1, n = N * levels;
  const blocked = new Uint8Array(n), water = new Uint8Array(N);
  const L = w.levels[0];
  for (let y = 0; y < w.height; y++) {
    for (let x = 0; x < w.width; x++) {
      const i = y * w.width + x;
      if (w.terrainTypes[L.terrain[i]].walkable === false) water[i] = 1;
      if (!isFree(w, x + 0.5, y + 0.5, 0.22, 0)) blocked[i] = 1;
    }
  }
  if (levels > 1) {
    for (let y = 0; y < w.height; y++) {
      for (let x = 0; x < w.width; x++) {
        const i = N + y * w.width + x;
        blocked[i] = !hasFloor(w, x, y, 1) || !isFree(w, x + 0.5, y + 0.5, 0.22, 1) ? 1 : 0;
      }
    }
  }
  // Stairs: a link each way between the tile at the foot (ground floor) and the tile at the top (upper floor).
  const links = new Map();
  const zs = w.floorCfg ? w.floorCfg.stairs.zombieSpeed : 0.6;
  for (const s of w.stairs || []) {
    if (levels < 2) break;
    const a = s.lowTile[1] * w.width + s.lowTile[0], b = N + s.highTile[1] * w.width + s.highTile[0], cost = (s.len + 1) / zs;
    if (!links.has(a)) links.set(a, []);
    if (!links.has(b)) links.set(b, []);
    links.get(a).push({ to: b, cost, stair: s.id });
    links.get(b).push({ to: a, cost, stair: s.id });
  }
  return {
    blocked, water, width: w.width, height: w.height, levels, N, links,
    g: new Float32Array(n), from: new Int32Array(n), seen: new Uint32Array(n), done: new Uint32Array(n), stamp: 0,
    heap: new Int32Array(n * 2), heapF: new Float32Array(n * 2), size: 0,
  };
}

/**
 * Work out again which tiles in a box are blocked (after furniture is taken away or something is built).
 * @param {any} w world with w.nav
 * @param {number[]} box [x0, y0, x1, y1] in metres
 * @param {number} [z] level
 * @returns {void}
 */
export function refreshNav(w, box, z = 0) {
  const nav = w.nav;
  if (!nav || z >= nav.levels) return;
  const base = z * nav.N;
  for (let y = Math.max(0, Math.floor(box[1]) - 1); y <= Math.min(w.height - 1, Math.floor(box[3]) + 1); y++) {
    for (let x = Math.max(0, Math.floor(box[0]) - 1); x <= Math.min(w.width - 1, Math.floor(box[2]) + 1); x++) {
      nav.blocked[base + y * w.width + x] = (z && !hasFloor(w, x, y, z)) || !isFree(w, x + 0.5, y + 0.5, 0.22, z) ? 1 : 0;
    }
  }
}

/**
 * What it costs to cross an edge between two neighbouring tiles: 0 free, a number for a barrier
 * the zombie would have to break or climb (with o.bash), Infinity if it cannot pass.
 * @param {any} w
 * @param {'N'|'W'} side
 * @param {number} ex
 * @param {number} ey
 * @param {{bash:boolean}} o
 * @param {any} pc data/zombies.json path
 * @param {number} [z] level
 * @returns {number}
 */
export function edgeCost(w, side, ex, ey, o, pc, z = 0) {
  const b = edgeBarrier(w, side, ex, ey, z);
  if (b === null) return 0;
  if (b === false) return Infinity;
  if (!o.bash) return Infinity;
  // Pieces fixed over it make it worth going round.
  const extra = b.bar ? barHp(b) * (pc.barricadePerHp || 0) : 0;
  if (b.struct) return (pc.structureCost || 12) + b.hp * (pc.barricadePerHp || 0);
  if (b.kind) return pc.closedDoorCost + extra;
  return (b.broken ? pc.brokenWindowCost : pc.windowCost) + extra;
}

/**
 * The thing in the way on an edge: null if nothing blocks, false for a wall or fence that never
 * opens, or the door, gate or window record that could be broken or climbed.
 * @param {any} w
 * @param {'N'|'W'} side
 * @param {number} ex
 * @param {number} ey
 * @param {number} [z] level
 * @returns {any}
 */
export function edgeBarrier(w, side, ex, ey, z = 0) {
  const L = w.levels[z];
  if (!L) return false;
  const isN = side === 'N';
  if (isN ? (ex < 0 || ex >= w.width || ey < 0 || ey > w.height) : (ex < 0 || ex > w.width || ey < 0 || ey >= w.height)) return false;
  const i = isN ? edgeIndexN(w, ex, ey) : edgeIndexW(w, ex, ey);
  const type = isN ? L.edgeN[i] : L.edgeW[i];
  if (!type || !w.wallTypes[type].blocksMove) return null;
  // A wall or fence somebody built: a barrier with hit points (zombies break it; nothing walks through).
  const sk = L.structN ? (isN ? L.structN[i] : L.structW[i]) : 0;
  if (sk) return w.structs[sk - 1];
  const feat = isN ? L.featN[i] : L.featW[i];
  if (feat === FEATURE.opening) return null;
  if (feat === FEATURE.door || feat === FEATURE.gate) {
    const d = w.doors[(isN ? L.doorN[i] : L.doorW[i]) - 1];
    return d.open || d.broken ? null : d;
  }
  if (feat === FEATURE.window && L.winN) {
    const k = isN ? L.winN[i] : L.winW[i];
    return k ? w.windows[k - 1] : false;
  }
  return false;
}

/** Edge crossed stepping from tile (x,y) by (dx,dy) with one of them zero. */
function stepEdge(x, y, dx, dy) {
  if (dx === 1) return ['W', x + 1, y];
  if (dx === -1) return ['W', x, y];
  if (dy === 1) return ['N', x, y + 1];
  return ['N', x, y];
}

function heapPush(nav, node, f) {
  let i = nav.size++;
  const H = nav.heap, F = nav.heapF;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (F[p] <= f) break;
    H[i] = H[p]; F[i] = F[p]; i = p;
  }
  H[i] = node; F[i] = f;
}

function heapPop(nav) {
  const H = nav.heap, F = nav.heapF;
  const top = H[0];
  const n = --nav.size;
  const node = H[n], f = F[n];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= n) break;
    if (c + 1 < n && F[c + 1] < F[c]) c++;
    if (F[c] >= f) break;
    H[i] = H[c]; F[i] = F[c]; i = c;
  }
  H[i] = node; F[i] = f;
  return top;
}

/**
 * Find a route from (sx,sy) on level sz to (gx,gy) on level gz. Returns waypoints [{x, y, z, barrier, stair}] where `barrier`
 * is the door or window crossed on the way to that waypoint (or null) and `stair` the flight climbed or gone down to reach it
 * (or -1); the last waypoint is the goal itself. Null if there is no route within maxNodes. A body on a flight starts from both
 * of its ends (whichever is better); a goal on a flight is reached from the nearer end, then walked to.
 * @param {any} w
 * @param {any} nav from buildNavGrid
 * @param {number} sx
 * @param {number} sy
 * @param {number} gx
 * @param {number} gy
 * @param {{bash:boolean}} o
 * @param {any} pc data/zombies.json path
 * @param {number} [sz] start level
 * @param {number} [gz] goal level
 * @returns {{x:number, y:number, z:number, barrier:any, stair:number}[]|null}
 */
export function findPath(w, nav, sx, sy, gx, gy, o, pc, sz = 0, gz = 0) {
  const W = nav.width, Hh = nav.height, N = W * Hh;
  if (sz >= nav.levels) sz = 0;
  if (gz >= nav.levels) gz = 0;
  /** @type {number[][]} [node, g] */
  const starts = [];
  const fromStair = nav.levels > 1 ? stairAt(w, sx, sy) : null;
  if (fromStair) {
    const q = stairLocal(fromStair, sx, sy);
    starts.push([fromStair.lowTile[1] * W + fromStair.lowTile[0], Math.max(0, q.a + 0.5)]);
    starts.push([N + fromStair.highTile[1] * W + fromStair.highTile[0], Math.max(0, fromStair.len - q.a + 0.5)]);
  } else {
    const tx = Math.floor(sx), ty = Math.floor(sy);
    if (tx < 0 || ty < 0 || tx >= W || ty >= Hh) return null;
    starts.push([sz * N + ty * W + tx, 0]);
  }
  let gtx = Math.floor(gx), gty = Math.floor(gy), glev = gz;
  if (gtx < 0 || gty < 0 || gtx >= W || gty >= Hh) return null;
  // A goal on a flight of stairs: aim for the nearer end of it, then walk up or down to the goal.
  const toStair = nav.levels > 1 ? stairAt(w, gx, gy) : null;
  if (toStair) {
    const q = stairLocal(toStair, gx, gy);
    if (q.a < toStair.len / 2) { gtx = toStair.lowTile[0]; gty = toStair.lowTile[1]; glev = 0; } else { gtx = toStair.highTile[0]; gty = toStair.highTile[1]; glev = 1; }
  }
  let moved = !!toStair;
  if (nav.blocked[glev * N + gty * W + gtx]) {
    // The goal is on furniture: aim for the nearest open neighbour.
    let best = -1, bd = Infinity;
    for (const [dx, dy] of DIRS) {
      const x = gtx + dx, y = gty + dy;
      if (x < 0 || y < 0 || x >= W || y >= Hh || nav.blocked[glev * N + y * W + x]) continue;
      const d = Math.hypot(x + 0.5 - gx, y + 0.5 - gy);
      if (d < bd) { bd = d; best = y * W + x; }
    }
    if (best < 0) return null;
    gtx = best % W; gty = (best - gtx) / W;
    moved = true;
  }
  const goal = glev * N + gty * W + gtx;
  nav.stamp = (nav.stamp + 1) >>> 0;
  if (nav.stamp === 0) { nav.seen.fill(0); nav.done.fill(0); nav.stamp = 1; }
  const st = nav.stamp, G = nav.g, from = nav.from, seen = nav.seen, done = nav.done, links = nav.links;
  nav.size = 0;
  const h = (i) => { const t = i % N, x = t % W, y = (t - x) / W, dx = Math.abs(x - gtx), dy = Math.abs(y - gty); return Math.max(dx, dy) + (SQ2 - 1) * Math.min(dx, dy); };
  for (const [s, g0] of starts) {
    if (seen[s] === st && G[s] <= g0) continue;
    G[s] = g0; from[s] = -1; seen[s] = st;
    heapPush(nav, s, g0 + h(s));
  }
  let expanded = 0, found = false;
  while (nav.size > 0) {
    const cur = heapPop(nav);
    if (done[cur] === st) continue;
    done[cur] = st;
    if (cur === goal) { found = true; break; }
    if (++expanded > pc.maxNodes) break;
    const lev = cur >= N ? 1 : 0, base = lev * N, t = cur - base, cx = t % W, cy = (t - cx) / W;
    for (let k = 0; k < 8; k++) {
      const dx = DIRS[k][0], dy = DIRS[k][1];
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= Hh) continue;
      const ni = base + ny * W + nx;
      if (nav.blocked[ni] || done[ni] === st) continue;
      let cost;
      if (dx === 0 || dy === 0) {
        const [side, ex, ey] = stepEdge(cx, cy, dx, dy);
        const e = edgeCost(w, side, ex, ey, o, pc, lev);
        if (e === Infinity) continue;
        cost = 1 + e;
      } else {
        // Diagonal: both orthogonal neighbours open and all four edges round the corner free.
        if (nav.blocked[base + cy * W + nx] || nav.blocked[base + ny * W + cx]) continue;
        const a = stepEdge(cx, cy, dx, 0), b = stepEdge(cx, cy, 0, dy), c = stepEdge(nx, cy, 0, dy), d = stepEdge(cx, ny, dx, 0);
        if (edgeBarrier(w, a[0], a[1], a[2], lev) !== null || edgeBarrier(w, b[0], b[1], b[2], lev) !== null) continue;
        if (edgeBarrier(w, c[0], c[1], c[2], lev) !== null || edgeBarrier(w, d[0], d[1], d[2], lev) !== null) continue;
        cost = SQ2;
      }
      const ng = G[cur] + cost;
      if (seen[ni] === st && ng >= G[ni]) continue;
      seen[ni] = st; G[ni] = ng; from[ni] = cur;
      heapPush(nav, ni, ng + h(ni));
    }
    const ls = links && links.get(cur);
    if (ls) {
      for (const lk of ls) {
        if (nav.blocked[lk.to] || done[lk.to] === st) continue;
        const ng = G[cur] + lk.cost;
        if (seen[lk.to] === st && ng >= G[lk.to]) continue;
        seen[lk.to] = st; G[lk.to] = ng; from[lk.to] = cur;
        heapPush(nav, lk.to, ng + h(lk.to));
      }
    }
  }
  if (!found) return null;
  const nodes = [];
  for (let i = goal; i !== -1; i = from[i]) nodes.push(i);
  nodes.reverse();
  const out = [];
  // Starting on a flight: the first waypoint is the end it walks off by.
  if (fromStair) { const n0 = nodes[0], t0 = n0 % N, x0 = t0 % W; out.push({ x: x0 + 0.5, y: (t0 - x0) / W + 0.5, z: n0 >= N ? 1 : 0, barrier: null, stair: fromStair.id }); }
  for (let k = 1; k < nodes.length; k++) {
    const a = nodes[k - 1], b = nodes[k], la = a >= N ? 1 : 0, lb = b >= N ? 1 : 0, ta = a - la * N, tb = b - lb * N;
    const ax = ta % W, ay = (ta - ax) / W, bx = tb % W, by = (tb - bx) / W;
    let barrier = null, stair = -1;
    if (la !== lb) {
      const lk = links.get(a).find((q) => q.to === b);
      stair = lk ? lk.stair : -1;
    } else if (ax === bx || ay === by) {
      const [side, ex, ey] = stepEdge(ax, ay, bx - ax, by - ay);
      const e = edgeBarrier(w, side, ex, ey, la);
      // Only where it is (the door or window is found again when the zombie gets there), so a route can be saved as plain numbers.
      if (e) barrier = { side, ex, ey, z: la };
    }
    out.push({ x: bx + 0.5, y: by + 0.5, z: lb, barrier, stair });
  }
  // End exactly at the goal, unless the goal was on furniture and moved to a neighbouring tile; a goal on a flight is walked to.
  if (toStair) out.push({ x: gx, y: gy, z: glev, barrier: null, stair: toStair.id });
  else if (out.length === 0) out.push({ x: moved ? gtx + 0.5 : gx, y: moved ? gty + 0.5 : gy, z: glev, barrier: null, stair: -1 });
  else if (!moved) { out[out.length - 1].x = gx; out[out.length - 1].y = gy; }
  return out;
}

/**
 * Which tiles a zombie could get to from (sx, sy) on level sz if it broke through doors and windows: a flood fill over the
 * walkable tiles of both floors (stairs included), crossing any edge that is not a wall or fence. Used so new zombies never
 * start somewhere they could never reach the player from. Index a level-1 tile at N + y * width + x (N = width * height).
 * @param {any} w
 * @param {any} nav from buildNavGrid
 * @param {number} sx
 * @param {number} sy
 * @param {any} pc data/zombies.json path
 * @param {number} [sz] level
 * @returns {Uint8Array} 1 for reachable tiles
 */
export function reachableFrom(w, nav, sx, sy, pc, sz = 0) {
  const W = nav.width, H = nav.height, N = W * H, n = N * nav.levels, out = new Uint8Array(n);
  const start = Math.min(sz, nav.levels - 1) * N + Math.floor(sy) * W + Math.floor(sx);
  const queue = new Int32Array(n);
  let head = 0, tail = 0;
  out[start] = 1; queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++], lev = cur >= N ? 1 : 0, base = lev * N, t = cur - base, cx = t % W, cy = (t - cx) / W;
    for (let k = 0; k < 4; k++) {
      const dx = DIRS[k][0], dy = DIRS[k][1], nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = base + ny * W + nx;
      if (out[ni] || nav.blocked[ni]) continue;
      const [side, ex, ey] = stepEdge(cx, cy, dx, dy);
      if (edgeCost(w, side, ex, ey, { bash: true }, pc, lev) === Infinity) continue;
      out[ni] = 1; queue[tail++] = ni;
    }
    const ls = nav.links && nav.links.get(cur);
    if (ls) for (const lk of ls) if (!out[lk.to] && !nav.blocked[lk.to]) { out[lk.to] = 1; queue[tail++] = lk.to; }
  }
  return out;
}
