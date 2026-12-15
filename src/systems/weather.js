/**
 * The storm today and whether it is raining now (data/utilities.json storm; days from src/systems/schedule.js). Kept apart from the
 * rest of the utilities so noise can ask about the weather without importing everything that makes noise.
 */
import { dayNumber } from '../core/time.js';
import { stormOnDay } from './schedule.js';

const CACHE = new WeakMap();

/**
 * The storm (if any) on the current day: {start, end, power} in game minutes, worked out once a day.
 * @param {any} sim
 * @returns {{start:number, end:number, power:number}|null}
 */
export function stormToday(sim) {
  const u = sim.util, day = dayNumber(sim.clock);
  // A storm started by hand (the debug panel) stands in for the day's own until it has passed.
  if (u.storm) { if (u.storm.end + 40 > sim.clock.minutes) return u.storm; delete u.storm; }
  let c = CACHE.get(sim);
  // The cache lives outside the simulation (it is not game state), and is made again if the first storm day changes (a load).
  if (!c || c.day !== day || c.first !== u.stormFirst) CACHE.set(sim, c = { day, first: u.stormFirst, storm: stormOnDay(sim.seed, sim.data.files.utilities.storm, u.stormFirst, day) });
  return c.storm;
}

/**
 * Start a storm now (a debug tool): it lasts two hours and fills collectors at 11 L an hour. It is part of the saved game.
 * @param {any} sim
 * @returns {void}
 */
export function startStorm(sim) {
  if (!sim.util) return;
  const m = sim.clock.minutes;
  sim.util.storm = { start: m, end: m + 120, power: 11 };
}

/**
 * Is it raining hard now?
 * @param {any} sim
 * @returns {boolean}
 */
export function raining(sim) {
  if (!sim.util) return false;
  const s = stormToday(sim), m = sim.clock.minutes;
  return !!s && m >= s.start && m < s.end;
}

/**
 * How much a noise is dulled by the weather (1 when it is dry).
 * @param {any} sim
 * @returns {number}
 */
export function noiseFactor(sim) {
  return raining(sim) ? sim.data.files.utilities.storm.noiseFactor : 1;
}

/**
 * How dark the sky is for a storm right now, 0 to the configured darkness (it comes and goes over the first and last half hour).
 * @param {any} sim
 * @returns {number}
 */
export function stormDarkness(sim) {
  if (!sim.util) return 0;
  const s = stormToday(sim), m = sim.clock.minutes;
  if (!s || m < s.start - 20 || m > s.end + 20) return 0;
  const ramp = Math.min(1, Math.max(0, (m - (s.start - 20)) / 30), Math.max(0, (s.end + 20 - m) / 30));
  return sim.data.files.utilities.storm.darkness * ramp;
}
