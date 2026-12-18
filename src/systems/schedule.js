/**
 * When things fail and when it storms (data/utilities.json). Everything here is a pure function of the world seed and the day, so
 * a game and its save always agree and nothing is drawn from the game's random stream (which would change what loot rolls).
 */
import { hashFloat } from '../core/random.js';

const DAY = 1440;

/**
 * A day number in an inclusive range, from the seed.
 * @param {number} seed
 * @param {number} salt which thing (water, power, storm)
 * @param {number[]} range [first, last]
 * @param {number} [after] the day must come after this one (a game that is already under way): the range is then laid after it
 * @returns {number}
 */
export function rollDay(seed, salt, range, after = 0) {
  const span = range[1] - range[0] + 1;
  const d = range[0] + Math.floor(hashFloat(salt, 1, seed) * span);
  if (d > after) return d;
  return after + 1 + Math.floor(hashFloat(salt, 2, seed) * span);
}

/**
 * The game minute at which something happens on a day, at an hour from the seed within a range.
 * @param {number} seed
 * @param {number} salt
 * @param {number} day
 * @param {number[]} hours [from, to] clock hours
 * @returns {number} minutes since the start of the game's day 1 (which is minute 0 of that day, 00:00)
 */
export function minuteOnDay(seed, salt, day, hours) {
  const h = hours[0] + (hours[1] - hours[0]) * hashFloat(salt, 3 + day, seed);
  return (day - 1) * DAY + Math.round(h * 60);
}

/**
 * The storm on a day, or null: the first storm is on the seeded first day, then a day in six or so. A storm is short and heavy.
 * @param {number} seed
 * @param {any} cfg data/utilities.json storm
 * @param {number} first the first storm day
 * @param {number} day
 * @returns {{start:number, end:number, power:number}|null}
 */
export function stormOnDay(seed, cfg, first, day) {
  if (day < first) return null;
  if (day !== first && hashFloat(day, 811, seed) >= cfg.chance) return null;
  const start = minuteOnDay(seed, 812, day, cfg.startHour);
  const len = (cfg.hours[0] + (cfg.hours[1] - cfg.hours[0]) * hashFloat(day, 813, seed)) * 60;
  const power = cfg.litresPerHour[0] + (cfg.litresPerHour[1] - cfg.litresPerHour[0]) * hashFloat(day, 814, seed);
  return { start, end: Math.round(start + len), power };
}

/**
 * Starting litres in the rainwater tank with this prop number (40 to 80, from the seed).
 * @param {number} seed
 * @param {any} cfg data/utilities.json tank
 * @param {number} n
 * @returns {number}
 */
export function tankLitres(seed, cfg, n) {
  return Math.round(cfg.litres[0] + (cfg.litres[1] - cfg.litres[0]) * hashFloat(n, 701, seed));
}
