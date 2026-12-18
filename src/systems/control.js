/**
 * Player control: screen-relative WASD movement, run/sneak modes, facing the mouse, footsteps.
 * Input arrives as plain data; this file never sees the DOM.
 */
import { moveBody } from '../world/stairs.js';
import { terrainAt } from '../world/world.js';
import { keepPlayerOut } from '../ai/crowd.js';

/**
 * @typedef {Object} ControlInput
 * @property {number} moveX     screen-space, -1 left .. +1 right
 * @property {number} moveY     screen-space, -1 up .. +1 down
 * @property {boolean} run      held
 * @property {{x:number, y:number}|null} aim  world point under the mouse, or null
 */

/**
 * Convert a screen-space direction to a world direction (W = up the screen = north-west).
 * Returns a vector with length 0..1.
 * @param {number} sx
 * @param {number} sy
 * @returns {{x:number, y:number}}
 */
export function screenToWorldDir(sx, sy) {
  let len = Math.hypot(sx, sy);
  if (len < 1e-6) return { x: 0, y: 0 };
  const k = len > 1 ? 1 / len : 1;
  sx *= k; sy *= k;
  return { x: (sx + sy) / Math.SQRT2, y: (sy - sx) / Math.SQRT2 };
}

/**
 * Shortest signed angle from a to b.
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Advance the player one step.
 * @param {any} sim
 * @param {ControlInput} input
 * @param {number} dt
 * @returns {void}
 */
export function stepPlayerControl(sim, input, dt) {
  const p = sim.player, pd = sim.data.files.player, w = sim.world;
  p.prevX = p.x; p.prevY = p.y; p.prevFacing = p.facing; p.prevPhase = p.phase; p.prevH = p.h;

  if (p.dead || p.down) {
    p.moving = false; p.speed = 0; p.idleTime += dt;
    return;
  }
  const c = sim.data.files.combat;
  const dir = screenToWorldDir(input.moveX, input.moveY);
  const wants = Math.hypot(dir.x, dir.y) > 0.01;
  const act = p.action;
  // Load, needs and wounds (player.mods) can stop you running and slow you, never below x0.35.
  const canRun = !p.winded && p.stamina > 0 && !act && (p.mods ? p.mods.run : !p.load || p.load.run);
  p.mode = wants && input.run && canRun ? 'run' : p.sneakToggled ? 'sneak' : 'walk';
  let speed = pd.speeds[p.mode];
  if (p.mods) speed *= p.mods.speed;
  else if (p.load) speed *= p.load.speed;
  if (act) speed *= c.moveWhileAttacking;
  // Stairs: 70% of whatever you are doing (Milestone 6B, data/floors.json).
  if (p.stair >= 0 && w.floorCfg) speed *= w.floorCfg.stairs.playerSpeed;

  // Facing: the mouse while walking or sneaking; the direction of travel while running; held
  // still through an attack's wind-up and strike.
  let target = p.facing;
  if (p.mode === 'run' && wants) target = Math.atan2(dir.y, dir.x);
  else if (input.aim && Math.hypot(input.aim.x - p.x, input.aim.y - p.y) > 0.15) target = Math.atan2(input.aim.y - p.y, input.aim.x - p.x);
  else if (wants && !input.aim) target = Math.atan2(dir.y, dir.x);
  if (act && act.t < act.windup + act.active) target = p.facing;
  const turn = angleDelta(p.facing, target);
  const maxTurn = pd.turnRateRadPerSec * dt;
  p.facing += Math.max(-maxTurn, Math.min(maxTurn, turn));
  if (p.facing > Math.PI) p.facing -= Math.PI * 2;
  if (p.facing < -Math.PI) p.facing += Math.PI * 2;

  let moved = 0;
  if (wants) {
    const ox = p.x, oy = p.y;
    moveBody(w, p, dir.x * speed * dt, dir.y * speed * dt, p.r, { maxSubstep: pd.maxSubstepMetres, iterations: pd.collisionIterations });
    keepPlayerOut(sim);
    moved = Math.hypot(p.x - ox, p.y - oy);
    p.backwards = dir.x * Math.cos(p.facing) + dir.y * Math.sin(p.facing) < -0.3;
  }
  p.moving = moved > 1e-4;
  p.speed = moved / dt;
  p.idleTime = p.moving ? 0 : p.idleTime + dt;
  if (!p.moving) return;

  p.distance += moved;
  const before = Math.floor(p.phase);
  p.phase += moved / pd.strideMetres[p.mode];
  if (Math.floor(p.phase) !== before) {
    // On a flight of stairs, footfalls are on timber and carry further (a stair step).
    const onStair = p.stair >= 0;
    const t = w.terrainTypes[terrainAt(w, Math.floor(p.x), Math.floor(p.y), onStair ? 0 : p.z)];
    sim.bus.emit('footstep', { x: p.x, y: p.y, z: p.z, surface: onStair ? 'timber' : t.step, mode: p.mode, who: 'player', stair: onStair });
  }
}

/**
 * Toggle sneaking (C).
 * @param {any} sim
 * @returns {void}
 */
export function toggleSneak(sim) {
  sim.player.sneakToggled = !sim.player.sneakToggled;
  sim.bus.emit('mode', { sneak: sim.player.sneakToggled });
}
