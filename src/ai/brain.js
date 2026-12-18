/**
 * Zombie brain: one state machine per zombie (transition table in ARCHITECTURE.md).
 *   idle -> wander after a while; wander -> idle on arrival
 *   idle / wander / investigate -> investigate when the meter passes 0.35 or a noise is heard
 *   any awake state -> chase when the meter reaches 1 (or the player touches it)
 *   chase -> attack in reach; attack -> chase after the strike
 *   chase -> investigate (search) at the last place it saw the player
 *   investigate -> search for 30-90 s -> wander
 *   chase / investigate -> bash when a closed door or window is in the way (src/ai/navigate.js)
 *   any -> stunned (hit), down (knocked over), dead (health 0); stunned / down -> chase
 *   chase / attack / bash -> feed once the player is dead
 */
import { range } from '../core/random.js';
import { updateDetection } from './senses.js';
import { navigate, stopNavigating } from './navigate.js';
import { turnToward, standStill, resetProgress, stepToward } from './move.js';
import { emitNoise } from '../systems/noise.js';
import { stepZombieAttack, attackersOn } from './attack.js';
import { findFreeSpot, isFree } from '../world/collision.js';
import { moveBody, heightGap } from '../world/stairs.js';
import { segmentBlocked } from '../world/lineofsight.js';
import { updateTiers, driftDormant } from './lod.js';

/**
 * Switch state, resetting the time spent in it.
 * @param {any} z
 * @param {string} state
 * @returns {void}
 */
export function setState(z, state) {
  if (z.state === state) return;
  z.prevState = z.state;
  z.state = state;
  z.stateTime = 0;
  if (state !== 'investigate') z.searching = false;
}

/**
 * Go and look at a point (a noise, or where the player was glimpsed).
 * @param {any} sim
 * @param {any} z
 * @param {number} x
 * @param {number} y
 * @param {'noise'|'sight'|'lost'|'light'|'visit'} why
 * @param {number} [gz] the floor the point is on (default: the zombie's own)
 * @returns {void}
 */
export function investigate(sim, z, x, y, why, gz) {
  if (z.state === 'dead' || z.state === 'down' || z.state === 'stunned' || z.state === 'feed' || z.state === 'attack') return;
  const wasNew = z.state !== 'investigate' || z.goalKind !== why;
  setState(z, 'investigate');
  z.goal = { x, y, z: gz ?? (z.z || 0) };
  z.goalKind = why;
  z.searching = false;
  if (wasNew) { resetProgress(z); stopNavigating(z); }
  if (why === 'noise' && z.heard && z.heard.byPlayer) sim.bus.emit('zombieHeard', { id: z.id, x: z.x, y: z.y, kind: z.heard.kind });
}

/**
 * Start chasing the player: a cry (at most once per alertCryCooldown seconds) that other zombies hear.
 * @param {any} sim
 * @param {any} z
 * @returns {void}
 */
export function startChase(sim, z) {
  const zd = sim.data.files.zombies, p = sim.player;
  if (z.state !== 'chase') { setState(z, 'chase'); resetProgress(z); stopNavigating(z); }
  z.detection = 1;
  z.lastSeen = { x: p.x, y: p.y, z: p.z || 0, t: sim.time };
  sim.bus.emit('zombieChase', { id: z.id, x: z.x, y: z.y });
  if (sim.time - z.lastCry >= zd.alertCryCooldown) {
    z.lastCry = sim.time;
    sim.bus.emit('zombieCry', { id: z.id, x: z.x, y: z.y });
    emitNoise(sim, z.x, z.y, sim.data.files.noise.radius.alertCry, 'alertCry', z);
  }
}

/**
 * Advance every zombie one step.
 * @param {any} sim
 * @param {number} dt
 * @returns {void}
 */
export function stepZombies(sim, dt) {
  // Start with a different zombie each step, so the route-search budget is shared fairly.
  const zs = sim.zombies, n = zs.length;
  updateTiers(sim);
  const first = n ? sim.tick % n : 0;
  for (let i = 0; i < n; i++) {
    const z = zs[(first + i) % n];
    if (z.dormant) driftDormant(sim, z); else stepZombie(sim, z, dt);
  }
}

/**
 * Advance one zombie one step.
 * @param {any} sim
 * @param {any} z
 * @param {number} dt
 * @returns {void}
 */
export function stepZombie(sim, z, dt) {
  z.prevX = z.x; z.prevY = z.y; z.prevFacing = z.facing; z.prevPhase = z.phase; z.prevH = z.h;
  z.stateTime += dt;
  if (z.flash > 0) z.flash = Math.max(0, z.flash - dt);
  if (z.knock) knockStep(sim, z, dt);
  if (z.cooldown > 0) z.cooldown = Math.max(0, z.cooldown - dt);
  const zd = sim.data.files.zombies;
  switch (z.state) {
    case 'dead': return;
    case 'down': stepDown(sim, z, dt); return;
    case 'stunned': standStill(z, dt); z.timer -= dt; if (z.timer <= 0) wakeUp(sim, z); return;
    case 'feed': stepFeed(sim, z, dt); return;
    case 'attack': stepZombieAttack(sim, z, dt); return;
    default: break;
  }
  if (sim.player.dead) { feedOrWander(sim, z); }
  sense(sim, z, dt);
  groan(sim, z, dt, zd);
  switch (z.state) {
    case 'idle': stepIdle(sim, z, dt); break;
    case 'wander': stepWander(sim, z, dt); break;
    case 'investigate': stepInvestigate(sim, z, dt); break;
    case 'chase': stepChase(sim, z, dt); break;
    case 'bash': navigate(sim, z, z.goal ? z.goal.x : z.x, z.goal ? z.goal.y : z.y, z.chaseSpeed, dt, { gz: z.goal ? z.goal.z : z.z }); break;
    default: break;
  }
}

/** Knockback from a blow, spread over a few steps; collision keeps it out of walls and doors. */
function knockStep(sim, z, dt) {
  const k = z.knock, f = Math.min(dt, k.left) / k.t;
  const pd = sim.data.files.player;
  moveBody(sim.world, z, k.x * f, k.y * f, z.r, { maxSubstep: pd.maxSubstepMetres, iterations: pd.collisionIterations });
  k.left -= dt;
  if (k.left <= 0) z.knock = null;
}

function sense(sim, z, dt) {
  const det = sim.data.files.zombies.detection;
  if (sim.player.dead) return;
  const before = z.detection;
  updateDetection(sim, z, dt);
  if (z.detection >= det.chaseAt) {
    if (z.state !== 'chase' && z.state !== 'bash') startChase(sim, z);
    else if (z.seesPlayer) z.lastSeen = { x: sim.player.x, y: sim.player.y, z: sim.player.z || 0, t: sim.time };
    return;
  }
  if (z.seesPlayer && z.detection >= det.investigateAt && (before < det.investigateAt || z.goalKind === 'sight' || z.state !== 'investigate')) {
    if (z.state === 'idle' || z.state === 'wander' || z.state === 'investigate') investigate(sim, z, sim.player.x, sim.player.y, 'sight', sim.player.z || 0);
  }
}

function groan(sim, z, dt, zd) {
  z.nextGroan -= dt;
  if (z.nextGroan > 0) return;
  z.nextGroan = range(sim.rng, zd.groanSeconds[0], zd.groanSeconds[1]);
  sim.bus.emit('zombieGroan', { id: z.id, x: z.x, y: z.y });
}

function stepIdle(sim, z, dt) {
  standStill(z, dt);
  z.timer -= dt;
  if (z.timer > 0) return;
  const zd = sim.data.files.zombies;
  const spot = pickNearbySpot(sim, z, z.x, z.y, zd.wander.radius);
  if (spot) { setState(z, 'wander'); z.goal = spot; z.goalKind = 'wander'; resetProgress(z); stopNavigating(z); }
  else z.timer = range(sim.rng, zd.wander.idleSeconds[0], zd.wander.idleSeconds[1]);
}

function stepWander(sim, z, dt) {
  const zd = sim.data.files.zombies;
  if (!z.goal) {
    // Set wandering without a destination (a scenario, say): pick one, or stand a while.
    z.goal = pickNearbySpot(sim, z, z.x, z.y, zd.wander.radius);
    if (!z.goal) { goIdle(sim, z); return; }
  }
  const res = navigate(sim, z, z.goal.x, z.goal.y, zd.speeds.wander * (z.walkSpeed / zd.speeds.walk), dt, { bash: false, gz: z.goal.z });
  if (res === 'arrived' || res === 'stuck' || res === 'unreachable') goIdle(sim, z);
}

function stepInvestigate(sim, z, dt) {
  const zd = sim.data.files.zombies;
  if (!z.searching && !z.goal) { goIdle(sim, z); return; }
  if (!z.searching) {
    const res = navigate(sim, z, z.goal.x, z.goal.y, z.walkSpeed, dt, { bash: true, gz: z.goal.z });
    if (res === 'arrived' || res === 'stuck' || res === 'unreachable') {
      z.searching = true;
      // It searches round where it got to (if it could not get there, the spot it is on: another floor stays out of reach).
      z.searchCentre = res === 'arrived' || (z.goal.z ?? 0) === (z.z || 0) ? { x: z.goal.x, y: z.goal.y, z: z.goal.z ?? 0 } : { x: z.x, y: z.y, z: z.z || 0 };
      z.searchUntil = sim.time + range(sim.rng, zd.search.seconds[0], zd.search.seconds[1]);
      z.timer = range(sim.rng, zd.search.pauseSeconds[0], zd.search.pauseSeconds[1]);
      z.goal = null;
      sim.bus.emit('zombieSearch', { id: z.id, x: z.x, y: z.y });
    }
    return;
  }
  // Searching: short walks to random spots near where it lost track, with pauses.
  if (sim.time >= z.searchUntil) { goIdle(sim, z); return; }
  if (!z.goal) {
    standStill(z, dt);
    z.timer -= dt;
    if (z.timer <= 0) {
      z.goal = pickNearbySpot(sim, z, z.searchCentre.x, z.searchCentre.y, zd.search.radius);
      if (!z.goal) z.timer = 1;
      else { resetProgress(z); stopNavigating(z); }
    }
    return;
  }
  const res = navigate(sim, z, z.goal.x, z.goal.y, zd.speeds.search * (z.walkSpeed / zd.speeds.walk), dt, { bash: false, gz: z.goal.z });
  if (res !== 'moving' && res !== 'bashing') {
    z.goal = null;
    z.timer = range(sim.rng, zd.search.pauseSeconds[0], zd.search.pauseSeconds[1]);
  }
}

function stepChase(sim, z, dt) {
  const zd = sim.data.files.zombies, p = sim.player;
  const d = Math.hypot(p.x - z.x, p.y - z.y);
  // In reach with nothing between them (glass counts: a window must be broken first).
  if (!z.climb && z.seesPlayer && d <= zd.attack.range && heightGap(z, p, sim.world.storey || 2.7) <= 1 && !segmentBlocked(sim.world, z.x, z.y, p.x, p.y, 'move', z.z || 0)) {
    turnToward(z, Math.atan2(p.y - z.y, p.x - z.x), zd.turnRateRadPerSec, dt);
    if (z.cooldown <= 0 && attackersOn(sim) < zd.attack.maxAttackers) {
      standStill(z, dt);
      setState(z, 'attack');
      z.attackPhase = 'windup'; z.attackT = 0; z.attackHit = false;
      sim.bus.emit('zombieWindup', { id: z.id, x: z.x, y: z.y });
    } else if (d > z.r + p.r + zd.attack.pressGap) {
      // Waiting for a turn to strike: crowd in and get a hand on the player.
      stepToward(sim, z, p.x, p.y, z.walkSpeed * zd.attack.pressSpeed, dt);
    } else standStill(z, dt);
    return;
  }
  const gx = z.seesPlayer ? p.x : z.lastSeen ? z.lastSeen.x : p.x;
  const gy = z.seesPlayer ? p.y : z.lastSeen ? z.lastSeen.y : p.y;
  // Milestone 6B: the floor of the last known position goes with it, so a chaser follows up or down the stairs.
  const gz = z.seesPlayer ? p.z || 0 : z.lastSeen ? z.lastSeen.z ?? 0 : p.z || 0;
  z.goal = { x: gx, y: gy, z: gz };
  const res = navigate(sim, z, gx, gy, z.chaseSpeed, dt, { bash: true, chase: true, gz });
  if (!z.seesPlayer && (res === 'arrived' || res === 'stuck' || res === 'unreachable')) investigate(sim, z, gx, gy, 'lost', gz);
}

function stepDown(sim, z, dt) {
  standStill(z, dt);
  z.timer -= dt;
  if (z.timer > 0) return;
  z.getUp += dt;
  if (z.getUp >= sim.data.files.zombies.hit.getUpSeconds) { z.getUp = 0; wakeUp(sim, z); }
}

function wakeUp(sim, z) {
  if (sim.player.dead) { feedOrWander(sim, z); return; }
  // It was in a fight: back after the player.
  z.detection = 1;
  setState(z, 'chase');
  z.lastSeen = { x: sim.player.x, y: sim.player.y, z: sim.player.z || 0, t: sim.time };
  resetProgress(z); stopNavigating(z);
}

/** Feeding: walk up to the body first, then crouch over it. */
function stepFeed(sim, z, dt) {
  const p = sim.player, f = sim.data.files.zombies.feed;
  const d = Math.hypot(p.x - z.x, p.y - z.y);
  if (d > f.reach) { navigate(sim, z, p.x, p.y, z.walkSpeed, dt, { bash: false, gz: p.z || 0 }); return; }
  standStill(z, dt);
  turnToward(z, Math.atan2(p.y - z.y, p.x - z.x), 4, dt);
}

function goIdle(sim, z) {
  const zd = sim.data.files.zombies;
  setState(z, 'idle');
  z.goal = null; z.goalKind = null;
  z.timer = range(sim.rng, zd.wander.idleSeconds[0], zd.wander.idleSeconds[1]);
  stopNavigating(z);
}

function feedOrWander(sim, z) {
  const p = sim.player, f = sim.data.files.zombies.feed;
  if (Math.hypot(p.x - z.x, p.y - z.y) <= f.radius && (z.state === 'chase' || z.state === 'attack' || z.state === 'bash' || z.state === 'down' || z.state === 'stunned')) {
    setState(z, 'feed');
    z.facing = Math.atan2(p.y - z.y, p.x - z.x);
    return;
  }
  if (z.state === 'chase' || z.state === 'bash') goIdle(sim, z);
}

/**
 * A free, directly reachable spot within a radius of (cx, cy), or null.
 * @param {any} sim
 * @param {any} z
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @returns {{x:number, y:number}|null}
 */
export function pickNearbySpot(sim, z, cx, cy, radius) {
  const w = sim.world;
  for (let i = 0; i < 8; i++) {
    const a = range(sim.rng, 0, Math.PI * 2), d = range(sim.rng, radius * 0.3, radius);
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    if (x < 1 || y < 1 || x > w.width - 1 || y > w.height - 1) continue;
    if (!isFree(w, x, y, z.r + 0.05, z.z || 0)) continue;
    if (segmentBlocked(w, z.x, z.y, x, y, 'move', z.z || 0)) continue;
    return { x, y, z: z.z || 0 };
  }
  const spot = findFreeSpot(w, cx, cy, z.r + 0.05, z.z || 0, 2);
  return spot && !segmentBlocked(w, z.x, z.y, spot.x, spot.y, 'move', z.z || 0) ? { x: spot.x, y: spot.y, z: z.z || 0 } : null;
}
