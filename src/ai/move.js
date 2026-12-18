/**
 * Zombie movement: turn toward where it is heading, ease its velocity toward the wanted speed,
 * move with the same circle collision the player uses (so it never walks through walls, closed
 * doors or furniture), advance its walking phase, and notice when it is stuck.
 * Route finding round walls is in src/ai/path.js; this file follows whatever point it is given.
 */
import { moveBody } from '../world/stairs.js';
import { angleDelta } from '../systems/control.js';

const STRIDE = 0.62;

/**
 * Turn a body toward an angle at a limited rate.
 * @param {any} b body with facing
 * @param {number} target radians
 * @param {number} rate radians per second
 * @param {number} dt
 * @returns {void}
 */
export function turnToward(b, target, rate, dt) {
  const d = angleDelta(b.facing, target);
  const m = rate * dt;
  b.facing += Math.max(-m, Math.min(m, d));
  if (b.facing > Math.PI) b.facing -= Math.PI * 2;
  if (b.facing < -Math.PI) b.facing += Math.PI * 2;
}

/**
 * Step toward a point at a speed. Returns the distance left to it.
 * @param {any} sim
 * @param {any} z zombie
 * @param {number} tx
 * @param {number} ty
 * @param {number} speed metres per second
 * @param {number} dt
 * @returns {number}
 */
export function stepToward(sim, z, tx, ty, speed, dt) {
  const zd = sim.data.files.zombies, pd = sim.data.files.player;
  const dx = tx - z.x, dy = ty - z.y, dist = Math.hypot(dx, dy);
  // On a flight of stairs a zombie goes at 60% (Milestone 6B, data/floors.json).
  if (z.stair >= 0 && sim.world.floorCfg) speed *= sim.world.floorCfg.stairs.zombieSpeed;
  let wx = 0, wy = 0;
  if (dist > 0.05) {
    const s = Math.min(speed, dist / dt);
    wx = (dx / dist) * s; wy = (dy / dist) * s;
    turnToward(z, Math.atan2(dy, dx), zd.turnRateRadPerSec, dt);
  }
  // Ease toward the wanted velocity, and walk slower while facing well away from it.
  const k = Math.min(1, zd.accel * dt);
  z.vx += (wx - z.vx) * k; z.vy += (wy - z.vy) * k;
  const along = dist > 0.05 ? (Math.cos(z.facing) * dx + Math.sin(z.facing) * dy) / dist : 1;
  const ease = 0.35 + 0.65 * Math.max(0, along);
  const ox = z.x, oy = z.y;
  moveBody(sim.world, z, z.vx * ease * dt, z.vy * ease * dt, z.r, { maxSubstep: pd.maxSubstepMetres, iterations: pd.collisionIterations });
  afterMove(z, ox, oy, dt);
  return Math.hypot(tx - z.x, ty - z.y);
}

/**
 * Stand still this step (velocity eases to zero).
 * @param {any} z
 * @param {number} dt
 * @returns {void}
 */
export function standStill(z, dt) {
  z.vx *= Math.max(0, 1 - 10 * dt); z.vy *= Math.max(0, 1 - 10 * dt);
  z.moving = false;
  z.speed = 0;
}

/**
 * Book-keeping after any movement: speed, moving flag and walking phase.
 * @param {any} z
 * @param {number} ox position before
 * @param {number} oy
 * @param {number} dt
 * @returns {void}
 */
export function afterMove(z, ox, oy, dt) {
  const moved = Math.hypot(z.x - ox, z.y - oy);
  z.moving = moved > 1e-4;
  z.speed = moved / dt;
  z.phase += moved / STRIDE;
}

/**
 * Is the zombie making headway? Call every step while it is trying to move. Returns true once it
 * has covered less than stuckDistance over stuckSeconds.
 * @param {any} sim
 * @param {any} z
 * @param {number} dt
 * @returns {boolean}
 */
export function checkStuck(sim, z, dt) {
  const p = sim.data.files.zombies.path;
  z.progressT += dt;
  if (Math.hypot(z.x - z.progressX, z.y - z.progressY) >= p.stuckDistance) {
    z.progressX = z.x; z.progressY = z.y; z.progressT = 0;
    return false;
  }
  if (z.progressT < p.stuckSeconds) return false;
  z.progressX = z.x; z.progressY = z.y; z.progressT = 0;
  return true;
}

/**
 * Reset the stuck timer (after arriving, or when it starts on a new goal).
 * @param {any} z
 * @returns {void}
 */
export function resetProgress(z) {
  z.progressX = z.x; z.progressY = z.y; z.progressT = 0; z.stuckCount = 0;
}
