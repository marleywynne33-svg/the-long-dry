/**
 * Seeing: lines of sight through the world, view cones and the zombie detection meter.
 * Walls and closed doors block sight (src/world/lineofsight.js); props marked blocksSight (the
 * rainwater tank, tree trunks) block it with their collision circle; windows, open doors and fences
 * do not. All numbers come from data/zombies.json and data/player.json.
 */
import { zombieSightRange } from '../systems/torch.js';
import { segmentBlocked } from '../world/lineofsight.js';
import { daylight, hourOfDay } from '../core/time.js';
import { skillBonus } from '../systems/skills.js';
import { bodyHeight } from '../world/stairs.js';

/**
 * Collect sight-blocking prop circles once per world (x, y, r triples).
 * @param {any} w world
 * @returns {Float64Array}
 */
export function buildSightBlockers(w) {
  const out = [];
  for (const p of w.props) if (p.def.blocksSight && p.collide && p.collide.circle) out.push(p.x, p.y, p.collide.circle);
  return new Float64Array(out);
}

/**
 * Is there a clear line of sight from (x0,y0) to (x1,y1)?
 * @param {any} w world (with w.sightBlockers)
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {number} [z]
 * @returns {boolean}
 */
export function lineOfSight(w, x0, y0, x1, y1, z = 0) {
  if (segmentBlocked(w, x0, y0, x1, y1, 'sight', z)) return false;
  const B = w.sightBlockers;
  if (!B) return true;
  const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1e-9;
  for (let i = 0; i < B.length; i += 3) {
    const cx = B[i], cy = B[i + 1], r = B[i + 2];
    let k = ((cx - x0) * dx + (cy - y0) * dy) / len2;
    if (k <= 0 || k >= 1) continue;
    const px = x0 + dx * k - cx, py = y0 + dy * k - cy;
    if (px * px + py * py < r * r) return false;
  }
  return true;
}

/**
 * Can someone at (ax, ay) on floor az see (bx, by) on floor bz? On one floor: a clear line (above). Between floors (Milestone 6B):
 * only through a stairwell, with both within data/floors.json sight.stairwell metres of its opening and each able to see the
 * opening from their own floor. Someone on a flight of stairs (aStair / bStair, its index) is in the stairwell already.
 * @param {any} w
 * @param {number} ax
 * @param {number} ay
 * @param {number} az
 * @param {number} aStair
 * @param {number} bx
 * @param {number} by
 * @param {number} bz
 * @param {number} bStair
 * @returns {boolean}
 */
export function sightBetween(w, ax, ay, az, aStair, bx, by, bz, bStair) {
  if ((az || 0) === (bz || 0)) return lineOfSight(w, ax, ay, bx, by, az || 0);
  const R = w.floorCfg ? w.floorCfg.sight.stairwell : 3;
  for (const s of w.stairs || []) {
    const ok = (x, y, z, on) => {
      if (on === s.id) return true;
      // The nearest point of the opening, a little inside it so its own rail or wall line is not in the way.
      const ox = Math.max(s.strip[0] + 0.05, Math.min(s.strip[2] - 0.05, x)), oy = Math.max(s.strip[1] + 0.05, Math.min(s.strip[3] - 0.05, y));
      return Math.hypot(ox - x, oy - y) <= R && lineOfSight(w, x, y, ox, oy, z || 0);
    };
    if (ok(ax, ay, az, aStair) && ok(bx, by, bz, bStair)) return true;
  }
  return false;
}

/**
 * Sight range for the time of day, blended from night to day through dawn and dusk.
 * @param {any} sim
 * @param {number} dayRange
 * @param {number} nightRange
 * @returns {number}
 */
export function rangeNow(sim, dayRange, nightRange) {
  const light = daylight(hourOfDay(sim.clock), sim.data.files.time);
  return nightRange + (dayRange - nightRange) * light;
}

/**
 * Is a point inside a view cone (half-angle from the facing) and within range?
 * @param {number} ox
 * @param {number} oy
 * @param {number} facing
 * @param {number} halfFov radians
 * @param {number} range
 * @param {number} tx
 * @param {number} ty
 * @returns {boolean}
 */
export function inCone(ox, oy, facing, halfFov, range, tx, ty) {
  const dx = tx - ox, dy = ty - oy, d2 = dx * dx + dy * dy;
  if (d2 > range * range) return false;
  if (d2 < 1e-9) return true;
  const d = Math.sqrt(d2);
  return (dx * Math.cos(facing) + dy * Math.sin(facing)) / d >= Math.cos(halfFov);
}

/**
 * Can this zombie see the player right now?
 * @param {any} sim
 * @param {any} z
 * @returns {boolean}
 */
export function zombieSeesPlayer(sim, z) {
  const p = sim.player, s = sim.data.files.zombies.sight;
  if (p.dead) return false;
  // A lit torch at night gives the player away from further (systems/torch.js).
  const range = zombieSightRange(sim);
  if (!inCone(z.x, z.y, z.facing, (s.fovDeg * Math.PI) / 360, range, p.x, p.y)) return false;
  return sightBetween(sim.world, z.x, z.y, z.z, z.stair ?? -1, p.x, p.y, p.z, p.stair ?? -1);
}

/**
 * How fast the meter fills per second while the player is seen at distance d (MILESTONE2.md):
 * 1 / (base + slope * (d - 2) / (range - 2)), with d never below 2, times the player's multiplier.
 * @param {number} d metres
 * @param {number} range current sight range
 * @param {number} mult movement and cover multiplier
 * @param {any} det data/zombies.json detection
 * @returns {number}
 */
export function detectionRate(d, range, mult, det) {
  const dd = Math.max(det.minDistance, d);
  const span = Math.max(1e-6, range - det.minDistance);
  return mult / (det.base + det.slope * (dd - det.minDistance) / span);
}

/**
 * The player's detection multiplier: standing still, walking, running or sneaking, and sneaking
 * just behind saltbush (in line between the zombie and the player) halves it again.
 * @param {any} sim
 * @param {any} z the zombie looking
 * @returns {number}
 */
export function playerMultiplier(sim, z) {
  const p = sim.player, det = sim.data.files.zombies.detection, m = det.multipliers;
  // Sneak skill: detection builds 3% slower a level.
  const k = 1 - skillBonus(sim, 'sneak', 'detect');
  if (p.mode === 'sneak') return k * m.sneak * (behindCover(sim, z.x, z.y) ? det.sneakCover : 1);
  if (!p.moving) return k * m.still;
  return k * (p.mode === 'run' ? m.run : m.walk);
}

/**
 * Is there saltbush right beside the player, on the zombie's side?
 * @param {any} sim
 * @param {number} zx
 * @param {number} zy
 * @returns {boolean}
 */
export function behindCover(sim, zx, zy) {
  const p = sim.player, det = sim.data.files.zombies.detection;
  const dx = p.x - zx, dy = p.y - zy, len2 = dx * dx + dy * dy || 1e-9;
  for (const c of sim.world.cover) {
    const ox = c.x - p.x, oy = c.y - p.y;
    if (ox * ox + oy * oy > det.coverRadius * det.coverRadius) continue;
    // Point on the zombie-to-player line nearest the bush, and the bush must be between them.
    const k = ((c.x - zx) * dx + (c.y - zy) * dy) / len2;
    if (k <= 0 || k >= 1) continue;
    const px = zx + dx * k - c.x, py = zy + dy * k - c.y;
    if (px * px + py * py <= (c.r + 0.15) * (c.r + 0.15)) return true;
  }
  return false;
}

/**
 * Update one zombie's meter for this step. Returns the new value.
 * Seen: fills by the rate above. Unseen: falls by decayPerSecond. Touching: 1 at once.
 * @param {any} sim
 * @param {any} z
 * @param {number} dt
 * @returns {number}
 */
export function updateDetection(sim, z, dt) {
  const p = sim.player, det = sim.data.files.zombies.detection, s = sim.data.files.zombies.sight;
  const d = Math.hypot(p.x - z.x, p.y - z.y);
  const st = sim.world.storey || 2.7, near = Math.abs(bodyHeight(p, st) - bodyHeight(z, st)) < 1;
  if (!p.dead && near && d <= z.r + p.r + det.touchSlack && !segmentBlocked(sim.world, z.x, z.y, p.x, p.y, 'move', z.z || 0)) {
    z.seesPlayer = true; z.detection = 1; return 1;
  }
  z.seesPlayer = zombieSeesPlayer(sim, z);
  if (z.seesPlayer) {
    const range = zombieSightRange(sim);
    z.detection = Math.min(1, z.detection + detectionRate(d, range, playerMultiplier(sim, z), det) * dt);
  } else {
    z.detection = Math.max(0, z.detection - det.decayPerSecond * dt);
  }
  return z.detection;
}
