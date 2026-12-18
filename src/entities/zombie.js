/**
 * A zombie's simulation state. The brain (src/ai/brain.js) changes it; rendering only reads it.
 * Looks, health and speeds are picked from the simulation's seeded random generator.
 */
import { range, pick } from '../core/random.js';

/**
 * @typedef {'idle'|'wander'|'investigate'|'chase'|'attack'|'bash'|'feed'|'stunned'|'down'|'dead'} ZombieState
 */

/**
 * Create a zombie.
 * @param {number} id
 * @param {number} x
 * @param {number} y
 * @param {number} facing radians
 * @param {any} zd data/zombies.json
 * @param {any} rng the simulation's random generator
 * @returns {any}
 */
export function createZombie(id, x, y, facing, zd, rng) {
  const L = zd.looks, v = zd.speeds.vary;
  const health = Math.round(range(rng, zd.health[0], zd.health[1]));
  return {
    id, kind: 'zombie', x, y, z: 0, h: 0, prevH: 0, stair: -1, prevX: x, prevY: y, r: zd.radius,
    facing, prevFacing: facing,
    health, maxHealth: health,
    walkSpeed: zd.speeds.walk * range(rng, 1 - v, 1 + v),
    chaseSpeed: zd.speeds.chase * range(rng, 1 - v, 1 + v),
    /** @type {ZombieState} */
    state: 'idle', stateTime: 0, timer: range(rng, zd.wander.idleSeconds[0], zd.wander.idleSeconds[1]),
    detection: 0, seesPlayer: false,
    goal: null, lastSeen: null, heard: null, searchCentre: null, searchUntil: 0,
    path: null, pathIndex: 0, pathGoal: null, pathAge: 0, pathPending: false, pathFails: 0,
    progressX: x, progressY: y, progressT: 0, stuckCount: 0,
    vx: 0, vy: 0, moving: false, speed: 0, phase: range(rng, 0, 2), prevPhase: 0,
    attackPhase: null, attackT: 0, attackHit: false, cooldown: 0,
    bash: null, bashT: 0, climb: null,
    lastCry: -1e9, nextGroan: range(rng, zd.groanSeconds[0], zd.groanSeconds[1]),
    flash: 0, getUp: 0, killedBy: null,
    seenByPlayer: false,
    /** Far from the player the zombie is dormant (src/ai/lod.js): it keeps its place and drifts within a leash of home. */
    dormant: false, homeX: x, homeY: y,
    look: {
      skin: pick(rng, L.skin), hair: pick(rng, L.hair), shirt: pick(rng, L.shirt), pants: pick(rng, L.pants),
      boots: pick(rng, L.boots), blood: L.blood, hat: null,
      hunch: range(rng, L.hunch[0], L.hunch[1]), limp: range(rng, L.limp[0], L.limp[1]), sway: range(rng, L.sway[0], L.sway[1]),
      bloodSpot: range(rng, -0.6, 0.6), hairStyle: Math.floor(range(rng, 0, 3)),
    },
  };
}

/**
 * Is the zombie out of the fight (dead, or lying down)?
 * @param {any} z
 * @returns {boolean}
 */
export function isHelpless(z) {
  return z.state === 'dead' || z.state === 'down';
}
