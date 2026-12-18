/**
 * Noise. Anything loud calls emitNoise with a radius from data/noise.json. Each wall, unbroken
 * window or closed door between the source and a zombie multiplies the radius by wallFactor (0.6).
 * A zombie that hears it goes to look, unless it is chasing a player it can see. A newer noise
 * replaces the one it is following only if it is at least as loud.
 * Milestone 6B: between floors a noise comes through the floor or ceiling (radius x0.5, walls still x0.6) or down an open
 * stairwell (x0.8); a noise upstairs heard outside goes out through that floor's walls and windows and over the ground below.
 */
import { countCrossings } from '../world/lineofsight.js';
import { investigate } from '../ai/brain.js';
import { noiseFactor } from './weather.js';

/**
 * The radius a listener actually gets once walls are counted.
 * @param {any} w world
 * @param {number} sx source
 * @param {number} sy
 * @param {number} lx listener
 * @param {number} ly
 * @param {number} radius
 * @param {number} wallFactor
 * @param {number} [z] the source's floor
 * @param {number} [lz] the listener's floor (the source's if not given)
 * @returns {number}
 */
export function muffledRadius(w, sx, sy, lx, ly, radius, wallFactor, z = 0, lz = z) {
  const d = Math.hypot(lx - sx, ly - sy);
  if (z !== lz && w.levels[1]) return acrossFloors(w, sx, sy, z, lx, ly, lz, radius, wallFactor, d);
  // Once this many walls are counted the noise could not reach the listener anyway.
  const enough = d > 0 && d < radius ? Math.floor(Math.log(d / radius) / Math.log(wallFactor)) + 1 : 1;
  const n = countCrossings(w, sx, sy, lx, ly, 'sound', z, null, enough);
  return radius * Math.pow(wallFactor, n);
}

/** Where the segment from (ax, ay), inside the box, leaves it: a fraction 0..1 along the segment. */
function exitFraction(ax, ay, bx, by, x0, y0, x1, y1) {
  let t = 1;
  const dx = bx - ax, dy = by - ay;
  if (dx > 0) t = Math.min(t, (x1 - ax) / dx); else if (dx < 0) t = Math.min(t, (x0 - ax) / dx);
  if (dy > 0) t = Math.min(t, (y1 - ay) / dy); else if (dy < 0) t = Math.min(t, (y0 - ay) / dy);
  return Math.max(0, Math.min(1, t));
}

/**
 * The radius a listener on another floor gets (Milestone 6B, data/floors.json sound). The best of: through the floor or ceiling
 * (only where the one below stands under the upper floor; otherwise out through the upper floor's walls and over the ground),
 * and down any open stairwell nearby (the noise goes round by the opening, so its radius is scaled to the straight distance).
 */
function acrossFloors(w, sx, sy, sz, lx, ly, lz, radius, wf, d) {
  const F = w.floorCfg.sound, up1 = w.levels[1];
  const below = sz < lz ? [sx, sy] : [lx, ly], above = sz < lz ? [lx, ly] : [sx, sy];
  const bx = Math.floor(below[0]), by = Math.floor(below[1]);
  const covered = bx >= 0 && by >= 0 && bx < w.width && by < w.height && up1.room[by * w.width + bx] >= 0;
  let best;
  if (covered) {
    // Through the floor: it may travel along either floor first, whichever has fewer walls.
    const n0 = countCrossings(w, sx, sy, lx, ly, 'sound', 0), n1 = countCrossings(w, sx, sy, lx, ly, 'sound', 1);
    best = radius * F.floor * Math.pow(wf, Math.min(n0, n1));
  } else {
    // The one below is outside the building: out through the upper walls, then over the ground beyond the building.
    const n1 = countCrossings(w, sx, sy, lx, ly, 'sound', 1);
    const ax = Math.floor(above[0]), ay = Math.floor(above[1]);
    const ri = ax >= 0 && ay >= 0 && ax < w.width && ay < w.height ? up1.room[ay * w.width + ax] : -1;
    let n0 = 0;
    if (ri >= 0) {
      const b = w.buildings[w.rooms[ri].building];
      const t = exitFraction(above[0], above[1], below[0], below[1], b.x, b.y, b.x + b.w, b.y + b.h);
      n0 = countCrossings(w, above[0] + (below[0] - above[0]) * t, above[1] + (below[1] - above[1]) * t, below[0], below[1], 'sound', 0);
    }
    best = radius * Math.pow(wf, n1 + n0);
  }
  for (const s of w.stairs || []) {
    // The opening (the stairwell over the flight), taken a little inside so a wall along its edge counts on the right side.
    const x0 = s.strip[0] + 0.05, y0 = s.strip[1] + 0.05, x1 = s.strip[2] - 0.05, y1 = s.strip[3] - 0.05;
    const ox = Math.max(x0, Math.min(x1, sx)), oy = Math.max(y0, Math.min(y1, sy));
    const px = Math.max(x0, Math.min(x1, lx)), py = Math.max(y0, Math.min(y1, ly));
    const total = Math.hypot(ox - sx, oy - sy) + Math.hypot(px - ox, py - oy) + Math.hypot(lx - px, ly - py);
    if (total > radius) continue;
    const n = countCrossings(w, sx, sy, ox, oy, 'sound', sz) + countCrossings(w, px, py, lx, ly, 'sound', lz);
    const eff = radius * F.stairwell * Math.pow(wf, n);
    const equiv = total > 1e-6 ? eff * (d / total) : eff;
    if (equiv > best) best = equiv;
  }
  return best;
}

/**
 * Make a noise. Zombies that hear it may go to investigate.
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @param {number} radius metres before walls
 * @param {string} kind e.g. 'walkStep', 'shout', 'zombieBash'
 * @param {any} [source] the zombie making it (it does not hear itself), or null for the player and world
 * @param {number} [lz] the floor it is made on (default: the zombie's, else the player's)
 * @returns {number} how many zombies heard it
 */
export function emitNoise(sim, x, y, radius, kind, source = null, lz) {
  // Heavy rain dulls every noise (Milestone 6).
  radius *= noiseFactor(sim);
  if (radius <= 0) return 0;
  const nd = sim.data.files.noise;
  const level = lz ?? (source ? source.z || 0 : sim.player.z || 0);
  sim.noises.push({ x, y, z: level, radius, kind, t: sim.time, source: source ? source.id : -1 });
  let heard = 0;
  for (const z of sim.zombies) {
    if (z === source || z.state === 'dead' || z.state === 'down' || z.state === 'feed') continue;
    const d = Math.hypot(z.x - x, z.y - y);
    if (d > radius) continue;
    const eff = muffledRadius(sim.world, x, y, z.x, z.y, radius, nd.wallFactor, level, z.z || 0);
    if (d > eff) continue;
    if (hear(sim, z, x, y, eff, kind, source, level)) heard++;
  }
  sim.bus.emit('noise', { x, y, z: level, radius, kind, heard, source: source ? source.id : -1 });
  return heard;
}

/**
 * A zombie hears a noise of the given (muffled) loudness at (x, y).
 * @param {any} sim
 * @param {any} z
 * @param {number} x
 * @param {number} y
 * @param {number} loud the muffled radius
 * @param {string} kind
 * @param {any} source
 * @param {number} [lz] the floor the noise was made on
 * @returns {boolean} true if it acted on it
 */
export function hear(sim, z, x, y, loud, kind, source, lz = 0) {
  // Busy: mid-attack, reeling, or already bashing its way in.
  if (z.state === 'attack' || z.state === 'stunned' || z.state === 'bash') return false;
  if (z.state === 'chase' && z.seesPlayer) return false;
  if (z.state === 'chase') {
    // Lost sight of the player: head for the noise at a run, still chasing.
    z.lastSeen = { x, y, z: lz, t: sim.time };
    z.heard = { x, y, z: lz, loud, kind, t: sim.time, byPlayer: !source };
    return true;
  }
  const zd = sim.data.files.zombies;
  const cur = z.heard;
  // Still on its way to an earlier noise: only an equally loud or louder one replaces it.
  const busy = cur && z.state === 'investigate' && z.goalKind === 'noise' && !z.searching;
  if (busy && loud < cur.loud * zd.hearing.replaceIfAtLeast) return false;
  z.heard = { x, y, z: lz, loud, kind, t: sim.time, byPlayer: !source };
  investigate(sim, z, x, y, 'noise', lz);
  return true;
}

/**
 * Forget old noise records (they are kept briefly for the debug overlay).
 * @param {any} sim
 * @returns {void}
 */
export function pruneNoises(sim) {
  const keep = sim.data.files.noise.rememberSeconds;
  let j = 0;
  for (let i = 0; i < sim.noises.length; i++) if (sim.time - sim.noises[i].t <= keep) sim.noises[j++] = sim.noises[i];
  sim.noises.length = j;
}
