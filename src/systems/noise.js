/**
 * Noise. Anything loud calls emitNoise with a radius from data/noise.json. Each wall, unbroken
 * window or closed door between the source and a zombie multiplies the radius by wallFactor (0.6).
 * A zombie that hears it goes to look, unless it is chasing a player it can see. A newer noise
 * replaces the one it is following only if it is at least as loud.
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
 * @param {number} [z]
 * @returns {number}
 */
export function muffledRadius(w, sx, sy, lx, ly, radius, wallFactor, z = 0) {
  const d = Math.hypot(lx - sx, ly - sy);
  // Once this many walls are counted the noise could not reach the listener anyway.
  const enough = d > 0 && d < radius ? Math.floor(Math.log(d / radius) / Math.log(wallFactor)) + 1 : 1;
  const n = countCrossings(w, sx, sy, lx, ly, 'sound', z, null, enough);
  return radius * Math.pow(wallFactor, n);
}

/**
 * Make a noise. Zombies that hear it may go to investigate.
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @param {number} radius metres before walls
 * @param {string} kind e.g. 'walkStep', 'shout', 'zombieBash'
 * @param {any} [source] the zombie making it (it does not hear itself), or null for the player and world
 * @returns {number} how many zombies heard it
 */
export function emitNoise(sim, x, y, radius, kind, source = null) {
  // Heavy rain dulls every noise (Milestone 6).
  radius *= noiseFactor(sim);
  if (radius <= 0) return 0;
  const nd = sim.data.files.noise;
  sim.noises.push({ x, y, radius, kind, t: sim.time, source: source ? source.id : -1 });
  let heard = 0;
  for (const z of sim.zombies) {
    if (z === source || z.state === 'dead' || z.state === 'down' || z.state === 'feed') continue;
    const d = Math.hypot(z.x - x, z.y - y);
    if (d > radius) continue;
    const eff = muffledRadius(sim.world, x, y, z.x, z.y, radius, nd.wallFactor, z.z);
    if (d > eff) continue;
    if (hear(sim, z, x, y, eff, kind, source)) heard++;
  }
  sim.bus.emit('noise', { x, y, radius, kind, heard, source: source ? source.id : -1 });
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
 * @returns {boolean} true if it acted on it
 */
export function hear(sim, z, x, y, loud, kind, source) {
  // Busy: mid-attack, reeling, or already bashing its way in.
  if (z.state === 'attack' || z.state === 'stunned' || z.state === 'bash') return false;
  if (z.state === 'chase' && z.seesPlayer) return false;
  if (z.state === 'chase') {
    // Lost sight of the player: head for the noise at a run, still chasing.
    z.lastSeen = { x, y, t: sim.time };
    z.heard = { x, y, loud, kind, t: sim.time, byPlayer: !source };
    return true;
  }
  const zd = sim.data.files.zombies;
  const cur = z.heard;
  // Still on its way to an earlier noise: only an equally loud or louder one replaces it.
  const busy = cur && z.state === 'investigate' && z.goalKind === 'noise' && !z.searching;
  if (busy && loud < cur.loud * zd.hearing.replaceIfAtLeast) return false;
  z.heard = { x, y, loud, kind, t: sim.time, byPlayer: !source };
  investigate(sim, z, x, y, 'noise');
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
