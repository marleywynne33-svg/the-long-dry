/**
 * Zombies far from you (Milestone 5). The simulation runs in full for the zombies in the 5 x 5 chunks
 * round the player (plus a margin so one standing on the line does not flicker). Further out a zombie
 * is dormant: it keeps its place and every so often drifts a few steps (collision still applies, so it
 * never goes through a wall), with no senses and no route finding. Nobody is added, lost or copied
 * when the line is crossed; waking one just makes it idle where it stands.
 */
import { hashFloat } from '../core/random.js';
import { isFree, findFreeSpot } from '../world/collision.js';
import { moveBody } from '../world/stairs.js';
import { stopNavigating } from './navigate.js';
import { resetProgress } from './move.js';

/** States a zombie can be put to sleep in (the others are fights, which happen near you). */
const CALM = new Set(['idle', 'wander', 'investigate', 'chase']);

/**
 * The window of the map (in tiles) that is simulated in full.
 * @param {any} sim
 * @returns {number[]} [x0, y0, x1, y1] in tiles, half-open
 */
export function activeWindow(sim) {
  const w = sim.world, r = sim.data.files.zombies.lod.chunkRadius, S = w.chunkSize, p = sim.player;
  const cx = Math.floor(p.x / S), cy = Math.floor(p.y / S);
  return [(cx - r) * S, (cy - r) * S, (cx + r + 1) * S, (cy + r + 1) * S];
}

/**
 * Decide who is dormant. A zombie wakes when it is inside the window and sleeps only once it is
 * `marginTiles` outside it. Call every step before the zombies move (it is cheap).
 * @param {any} sim
 * @returns {void}
 */
export function updateTiers(sim) {
  const [x0, y0, x1, y1] = activeWindow(sim), m = sim.data.files.zombies.lod.marginTiles;
  for (const z of sim.zombies) {
    if (z.dormant) {
      if (z.x >= x0 && z.x < x1 && z.y >= y0 && z.y < y1) wake(sim, z);
    } else if ((z.x < x0 - m || z.x >= x1 + m || z.y < y0 - m || z.y >= y1 + m) && CALM.has(z.state) && !(z.visitUntil > sim.time)) {
      sleep(z);
    }
  }
}

/** Put one to sleep: it stops where it is. */
function sleep(z) {
  z.dormant = true;
  z.state = 'idle'; z.stateTime = 0; z.moving = false; z.speed = 0; z.vx = 0; z.vy = 0;
  z.goal = null; z.lastSeen = null; z.heard = null; z.detection = 0; z.seesPlayer = false;
  stopNavigating(z); resetProgress(z);
  z.homeX = z.x; z.homeY = z.y;
}

/**
 * Wake one: it is where it was (on free ground, or the nearest free spot) and starts idle.
 * @param {any} sim
 * @param {any} z
 * @returns {void}
 */
export function wake(sim, z) {
  z.dormant = false;
  if (!isFree(sim.world, z.x, z.y, z.r, z.z)) {
    const spot = findFreeSpot(sim.world, z.x, z.y, z.r, z.z, 3);
    if (spot) { z.x = spot.x; z.y = spot.y; }
  }
  z.prevX = z.x; z.prevY = z.y;
  z.state = 'idle'; z.stateTime = 0;
  z.timer = 1 + hashFloat(z.id, Math.floor(sim.time), sim.seed) * 6;
  z.progressX = z.x; z.progressY = z.y; z.progressT = 0;
}

/**
 * A dormant zombie's turn: once every driftEverySteps (staggered by id) it takes a short walk in a
 * heading that changes every turnSeconds, kept within leashMetres of where it went to sleep, and stops
 * at anything in the way. Uses no random generator state (a hash of the zombie, the time and the seed).
 * @param {any} sim
 * @param {any} z
 * @returns {void}
 */
export function driftDormant(sim, z) {
  const L = sim.data.files.zombies.lod;
  if ((sim.tick + z.id) % L.driftEverySteps !== 0) return;
  const epoch = Math.floor(sim.time / L.turnSeconds);
  let heading = hashFloat(z.id, epoch, sim.seed) * Math.PI * 2;
  const hx = z.homeX ?? z.x, hy = z.homeY ?? z.y, away = Math.hypot(z.x - hx, z.y - hy);
  if (away > L.leashMetres) heading = Math.atan2(hy - z.y, hx - z.x);
  // Only about half of them wander at any one time; the rest stand.
  if (hashFloat(z.id + 7, epoch, sim.seed) < 0.5 && away <= L.leashMetres) return;
  z.prevX = z.x; z.prevY = z.y;
  const pd = sim.data.files.player;
  moveBody(sim.world, z, Math.cos(heading) * L.driftMetres, Math.sin(heading) * L.driftMetres, z.r, { maxSubstep: pd.maxSubstepMetres, iterations: pd.collisionIterations });
  z.prevX = z.x; z.prevY = z.y;
  z.facing = z.prevFacing = heading;
}
