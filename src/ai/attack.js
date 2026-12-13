/**
 * A zombie's attack: a visible wind-up (0.6 s, rearing pose and a red ring), a short strike
 * (0.15 s) that lands only if the player is still in reach and in front, then a cooldown (1 s).
 * At most maxAttackers zombies attack at once; the rest wait their turn.
 */
import { range } from '../core/random.js';
import { turnToward, standStill } from './move.js';
import { angleDelta } from '../systems/control.js';
import { hurtPlayer } from '../systems/health.js';
import { segmentBlocked } from '../world/lineofsight.js';

/**
 * How many zombies are attacking right now.
 * @param {any} sim
 * @returns {number}
 */
export function attackersOn(sim) {
  let n = 0;
  for (const z of sim.zombies) if (z.state === 'attack') n++;
  return n;
}

/**
 * Advance an attacking zombie.
 * @param {any} sim
 * @param {any} z
 * @param {number} dt
 * @returns {void}
 */
export function stepZombieAttack(sim, z, dt) {
  const a = sim.data.files.zombies.attack, p = sim.player;
  standStill(z, dt);
  z.attackT += dt;
  if (z.attackPhase === 'windup') {
    // It keeps half an eye on the player while rearing back, but turns slowly: step aside to dodge.
    turnToward(z, Math.atan2(p.y - z.y, p.x - z.x), a.windupTurnRate, dt);
    if (z.attackT >= a.windup) { z.attackPhase = 'strike'; z.attackT = 0; strike(sim, z); }
    return;
  }
  if (z.attackPhase === 'strike' && z.attackT >= a.strike) {
    z.attackPhase = null;
    z.cooldown = a.cooldown;
    z.state = 'chase';
    z.stateTime = 0;
  }
}

/**
 * Does a zombie's strike reach the player right now?
 * @param {any} sim
 * @param {any} z
 * @returns {boolean}
 */
export function strikeReaches(sim, z) {
  const a = sim.data.files.zombies.attack, p = sim.player;
  if (p.dead) return false;
  const d = Math.hypot(p.x - z.x, p.y - z.y);
  if (d > a.range + a.reachGrace) return false;
  if (segmentBlocked(sim.world, z.x, z.y, p.x, p.y, 'move', z.z)) return false;
  const ang = Math.abs(angleDelta(z.facing, Math.atan2(p.y - z.y, p.x - z.x)));
  return ang <= (a.hitArcDeg * Math.PI) / 360;
}

function strike(sim, z) {
  const a = sim.data.files.zombies.attack;
  sim.bus.emit('zombieStrike', { id: z.id, x: z.x, y: z.y });
  if (!strikeReaches(sim, z)) { sim.bus.emit('zombieMiss', { id: z.id, x: z.x, y: z.y }); return; }
  z.attackHit = true;
  hurtPlayer(sim, Math.round(range(sim.rng, a.damage[0], a.damage[1])), z);
}
