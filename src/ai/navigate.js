/**
 * Getting a zombie to a point: straight there when the way is clear, otherwise along an A* route
 * (src/ai/path.js), asked for at most searchesPerStep times per simulation step across all zombies.
 * At a closed door, gate or window on its route a chasing or investigating zombie bashes it; at a
 * broken window it climbs through (2 s, and can be hit meanwhile). A zombie that makes no headway
 * for 2 s asks for a new route; after giveUpAfter fruitless routes it gives up.
 * Returns 'arrived', 'moving', 'bashing', 'stuck' or 'unreachable'.
 */
import { findPath, edgeBarrier } from './path.js';
import { stepToward, standStill, checkStuck, resetProgress, turnToward, afterMove } from './move.js';
import { segmentBlocked } from '../world/lineofsight.js';
import { queryColliders, SHAPE_RECT, collidersOf } from '../world/colliders.js';
import { stairAt } from '../world/stairs.js';
import { resolveCircle } from '../world/collision.js';
import { damageBarrier } from '../world/barriers.js';
import { emitNoise } from '../systems/noise.js';
import { setState } from './brain.js';

const ARRIVE = 0.35;
const ids = new Int32Array(128);

/**
 * Forget the current route (the goal changed).
 * @param {any} z
 * @returns {void}
 */
export function stopNavigating(z) {
  z.path = null; z.pathIndex = 0; z.pathGoal = null; z.pathAge = 0; z.pathFails = 0;
  if (z.state !== 'bash') z.bash = null;
}

/**
 * Can a circle of radius r slide straight from (x0,y0) to (x1,y1) without touching a wall, closed
 * door, fence, furniture, prop or water?
 * @param {any} w
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {number} r
 * @param {number} [z] level
 * @returns {boolean}
 */
export function clearLine(w, x0, y0, x1, y1, r, z = 0) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  if (len < 1e-6) return true;
  if (segmentBlocked(w, x0, y0, x1, y1, 'move', z)) return false;
  const nx = (-dy / len) * r * 0.9, ny = (dx / len) * r * 0.9;
  if (segmentBlocked(w, x0 + nx, y0 + ny, x1 + nx, y1 + ny, 'move', z)) return false;
  if (segmentBlocked(w, x0 - nx, y0 - ny, x1 - nx, y1 - ny, 'move', z)) return false;
  const ix = collidersOf(w, z);
  if (ix) {
    const n = queryColliders(ix, Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r, ids);
    for (let k = 0; k < n; k++) {
      const s = ids[k], o = s * 4, D = ix.data;
      if (ix.kind[s] === SHAPE_RECT) { if (segmentHitsBox(x0, y0, x1, y1, D[o] - r, D[o + 1] - r, D[o + 2] + r, D[o + 3] + r)) return false; }
      else if (segmentPointDist(x0, y0, x1, y1, D[o], D[o + 1]) < D[o + 2] + r) return false;
    }
  }
  const nav = w.nav;
  if (nav) {
    const steps = Math.ceil(len / 0.5);
    // Water on the ground; upstairs, the edge of the floor and the stairwell.
    const blk = z ? nav.blocked : nav.water, base = z ? z * nav.N : 0;
    for (let i = 0; i <= steps; i++) {
      const x = Math.floor(x0 + (dx * i) / steps), y = Math.floor(y0 + (dy * i) / steps);
      if (z && !w.levels[z]) return false;
      if (z ? !(w.levels[z].room[y * nav.width + x] >= 0) || (w.levels[z].hole && w.levels[z].hole[y * nav.width + x]) : blk[base + y * nav.width + x]) return false;
    }
  }
  return true;
}

function segmentPointDist(x0, y0, x1, y1, px, py) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-12;
  const k = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l2));
  return Math.hypot(x0 + dx * k - px, y0 + dy * k - py);
}

function segmentHitsBox(x0, y0, x1, y1, bx0, by0, bx1, by1) {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q] of [[-dx, x0 - bx0], [dx, bx1 - x0], [-dy, y0 - by0], [dy, by1 - y0]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t0 <= t1;
}

/** Middle of a tile edge and its unit normal (pointing to +x for W edges, +y for N edges). */
function edgeMid(side, ex, ey) {
  return side === 'N' ? { x: ex + 0.5, y: ey, nx: 0, ny: 1 } : { x: ex, y: ey + 0.5, nx: 1, ny: 0 };
}

/**
 * Move a zombie toward (gx, gy). See the file comment for the results.
 * @param {any} sim
 * @param {any} z
 * @param {number} gx
 * @param {number} gy
 * @param {number} speed
 * @param {number} dt
 * @param {{bash?:boolean, chase?:boolean, gz?:number}} [o] gz: the goal's floor (default: the zombie's own)
 * @returns {string}
 */
export function navigate(sim, z, gx, gy, speed, dt, o = {}) {
  const w = sim.world, pc = sim.data.files.zombies.path;
  if (z.climb) return stepClimb(sim, z, dt);
  const gz = o.gz ?? z.z, onStair = z.stair >= 0;
  // Milestone 6B: straight lines and arriving only count on the same floor (or the same flight of stairs).
  const goalStair = w.stairs && w.stairs.length ? stairAt(w, gx, gy) : null;
  const same = goalStair ? onStair && z.stair === goalStair.id : !onStair && gz === (z.z || 0);
  if (same && Math.hypot(gx - z.x, gy - z.y) <= ARRIVE) { standStill(z, dt); resetProgress(z); return 'arrived'; }
  if (z.state === 'bash' && z.bash) return stepBash(sim, z, dt);
  const near = Math.hypot(gx - z.x, gy - z.y) <= pc.straightMax;
  if (same && near && (onStair || clearLine(w, z.x, z.y, gx, gy, z.r, z.z || 0))) {
    z.path = null;
    stepToward(sim, z, gx, gy, speed, dt);
    return stuckOrMoving(sim, z, dt, o);
  }
  z.pathAge += dt;
  const moved = !z.pathGoal || Math.hypot(z.pathGoal.x - gx, z.pathGoal.y - gy) > (o.chase ? 0.75 : 0.3) || (z.pathGoal.z ?? 0) !== gz;
  const stale = o.chase ? z.pathAge >= pc.chaseRepathSeconds && moved : moved;
  if (!z.path || stale) {
    // After a failed search, wait a moment before asking again so one zombie that cannot get
    // there does not use up every zombie's searches.
    if (!z.path && sim.time < (z.pathRetryAt || 0)) { standStill(z, dt); return 'unreachable'; }
    if (sim.pathBudget <= 0) { if (!z.path) { standStill(z, dt); return 'moving'; } }
    else {
      sim.pathBudget--;
      z.path = findPath(w, w.nav, z.x, z.y, gx, gy, { bash: !!o.bash }, pc, z.z || 0, gz);
      z.pathIndex = 0; z.pathGoal = { x: gx, y: gy, z: gz }; z.pathAge = 0;
      if (!z.path) { z.pathRetryAt = sim.time + pc.retrySeconds; standStill(z, dt); return 'unreachable'; }
    }
  }
  const path = z.path;
  if (!path || z.pathIndex >= path.length) { standStill(z, dt); return 'arrived'; }
  // Skip ahead to the next waypoint when it is directly reachable on this floor (no barrier in between, no flight of stairs).
  const lv = z.z || 0, flat = (q) => (q.stair ?? -1) < 0 && (q.z ?? 0) === lv;
  while (z.pathIndex + 1 < path.length && !onStair && !path[z.pathIndex].barrier && !path[z.pathIndex + 1].barrier
    && (flat(path[z.pathIndex]) || (path[z.pathIndex].z ?? 0) === lv) && flat(path[z.pathIndex + 1])
    && clearLine(w, z.x, z.y, path[z.pathIndex + 1].x, path[z.pathIndex + 1].y, z.r, lv)) z.pathIndex++;
  const wp = path[z.pathIndex];
  if (wp.barrier) {
    const b = edgeBarrier(w, wp.barrier.side, wp.barrier.ex, wp.barrier.ey, wp.barrier.z ?? 0);
    if (b) {
      const m = edgeMid(wp.barrier.side, wp.barrier.ex, wp.barrier.ey);
      const sideSign = Math.sign((z.x - m.x) * m.nx + (z.y - m.y) * m.ny) || 1;
      // Several zombies spread along the door instead of queueing for one spot; any of them
      // within arm's reach of it can bash.
      const tx = m.ny, ty = m.nx, off = ((z.id % 3) - 1) * 0.28;
      const sx = m.x + tx * off + m.nx * sideSign * (z.r + 0.2), sy = m.y + ty * off + m.ny * sideSign * (z.r + 0.2);
      const along = Math.max(-0.5, Math.min(0.5, (z.x - m.x) * tx + (z.y - m.y) * ty));
      const reachEdge = Math.hypot(z.x - (m.x + tx * along), z.y - (m.y + ty * along));
      if (reachEdge > z.r + 0.45) { stepToward(sim, z, sx, sy, speed, dt); return stuckOrMoving(sim, z, dt, o); }
      turnToward(z, Math.atan2(m.y - z.y, m.x - z.x), 8, dt);
      if (!b.kind && b.broken) {
        z.climb = { fx: z.x, fy: z.y, tx: m.x - m.nx * sideSign * (z.r + 0.25), ty: m.y - m.ny * sideSign * (z.r + 0.25), t: 0 };
        sim.bus.emit('zombieClimb', { id: z.id, x: z.x, y: z.y });
        return 'moving';
      }
      if (!o.bash) { standStill(z, dt); return 'unreachable'; }
      // At most two can bash one door or window at once; the rest wait their turn beside them.
      let at = 0;
      for (const q of sim.zombies) if (q.state === 'bash' && q.bash && q.bash.ref === b) at++;
      if (at >= sim.data.files.barricades.maxAttackers) { standStill(z, dt); return 'moving'; }
      z.bash = { ref: b, side: wp.barrier.side, ex: wp.barrier.ex, ey: wp.barrier.ey, z: wp.barrier.z ?? 0, from: z.state };
      z.bashT = 0;
      setState(z, 'bash');
      return 'bashing';
    }
    wp.barrier = null;
  }
  const left = stepToward(sim, z, wp.x, wp.y, speed, dt);
  // A waypoint across a flight is reached only on its own floor (off the stairs).
  if (left < 0.3 && z.pathIndex < path.length - 1 && ((wp.stair ?? -1) < 0 || (z.stair < 0 && (z.z || 0) === (wp.z ?? 0)))) z.pathIndex++;
  return stuckOrMoving(sim, z, dt, o);
}

function stuckOrMoving(sim, z, dt, o) {
  if (!checkStuck(sim, z, dt)) return 'moving';
  z.stuckCount++;
  z.path = null;
  if (z.stuckCount > sim.data.files.zombies.path.giveUpAfter) { z.gaveUp = (z.gaveUp || 0) + 1; resetProgress(z); return 'stuck'; }
  return 'moving';
}

function stepBash(sim, z, dt) {
  const zd = sim.data.files.zombies, w = sim.world, bash = z.bash;
  standStill(z, dt);
  const still = edgeBarrier(w, bash.side, bash.ex, bash.ey, bash.z ?? 0);
  if (!still || still !== bash.ref || bash.ref.broken) { endBash(z); return 'moving'; }
  const m = edgeMid(bash.side, bash.ex, bash.ey);
  turnToward(z, Math.atan2(m.y - z.y, m.x - z.x), 8, dt);
  z.bashT += dt;
  if (z.bashT < zd.bash.everySeconds) return 'bashing';
  z.bashT -= zd.bash.everySeconds;
  const b = bash.ref;
  const broke = damageBarrier(w, b, zd.bash.damage, w.barrierCfg.shakeSeconds);
  sim.bus.emit('zombieBash', { id: z.id, x: m.x, y: m.y, kind: b.kind || 'window', hp: b.hp, maxHp: b.maxHp, bar: !!b.bar, built: !!(b.struct || b.built) });
  if (b.fell) sim.bus.emit('plankFell', { x: m.x, y: m.y, n: b.fell, kind: b.kind || 'window', door: !!b.kind });
  emitNoise(sim, m.x, m.y, sim.data.files.noise.radius.zombieBash, 'zombieBash', z);
  if (broke) {
    sim.bus.emit('barrierBroken', { kind: b.kind || 'window', name: b.name || 'window', x: m.x, y: m.y });
    if (!b.kind) emitNoise(sim, m.x, m.y, sim.data.files.noise.radius.windowSmash, 'windowSmash', z);
    endBash(z);
  }
  return 'bashing';
}

function endBash(z) {
  const from = z.bash ? z.bash.from : 'chase';
  z.bash = null;
  z.state = from === 'bash' ? 'chase' : from;
  z.stateTime = 0;
  z.path = null;
  resetProgress(z);
}

function stepClimb(sim, z, dt) {
  const c = z.climb, secs = sim.data.files.zombies.bash.climbSeconds;
  c.t += dt;
  const k = Math.min(1, c.t / secs);
  const ox = z.x, oy = z.y;
  z.x = c.fx + (c.tx - c.fx) * k;
  z.y = c.fy + (c.ty - c.fy) * k;
  afterMove(z, ox, oy, dt);
  z.climbing = true;
  if (k < 1) return 'moving';
  z.climb = null;
  z.climbing = false;
  resolveCircle(sim.world, z, z.r, z.z || 0, 4);
  z.path = null;
  resetProgress(z);
  return 'moving';
}
