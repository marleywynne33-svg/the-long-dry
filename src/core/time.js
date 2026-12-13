/**
 * Game clock. 1 real second = 1 game minute at 1x (configurable in data/time.json).
 * Minutes count from 00:00 on the start date (14 January), so the game opens at 420 (07:00).
 */
import { hashFloat } from './random.js';

/**
 * @typedef {Object} TimeData
 * @property {{month:number, day:number, hour:number, minute:number}} start
 * @property {number} gameMinutesPerRealSecond
 * @property {number[]} speeds  multipliers; index 0 must be 0 (paused)
 * @property {number} sunriseHour
 * @property {number} sunsetHour
 * @property {number} twilightHours
 * @property {{peakMin:number, peakMax:number, lowMin:number, lowMax:number, coolestHour:number, hottestHour:number}} climate
 */

/**
 * @typedef {Object} Clock
 * @property {number} minutes          game minutes since 00:00 on the start date
 * @property {number} speedIndex       index into TimeData.speeds (0 = paused)
 * @property {number} resumeSpeedIndex speed to return to when unpausing
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * New clock at the configured start time, running at 1x.
 * @param {TimeData} t
 * @returns {Clock}
 */
export function createClock(t) {
  return { minutes: t.start.hour * 60 + t.start.minute, speedIndex: 1, resumeSpeedIndex: 1 };
}

/**
 * Advance by a slice of simulated real time.
 * @param {Clock} clock
 * @param {number} dtSeconds
 * @param {TimeData} t
 * @returns {void}
 */
export function advanceClock(clock, dtSeconds, t) {
  clock.minutes += dtSeconds * t.gameMinutesPerRealSecond;
}

/**
 * Current speed multiplier (0 when paused).
 * @param {Clock} clock
 * @param {TimeData} t
 * @returns {number}
 */
export function speedMultiplier(clock, t) {
  return t.speeds[clock.speedIndex] ?? 1;
}

/**
 * Set speed by index (0 pauses). Out-of-range indexes are clamped.
 * @param {Clock} clock
 * @param {number} index
 * @param {TimeData} t
 * @returns {void}
 */
export function setSpeed(clock, index, t) {
  const i = Math.max(0, Math.min(t.speeds.length - 1, index | 0));
  clock.speedIndex = i;
  if (i > 0) clock.resumeSpeedIndex = i;
}

/**
 * Toggle pause, remembering the previous speed.
 * @param {Clock} clock
 * @returns {boolean} true if now paused
 */
export function togglePause(clock) {
  if (clock.speedIndex === 0) {
    clock.speedIndex = clock.resumeSpeedIndex || 1;
    return false;
  }
  clock.resumeSpeedIndex = clock.speedIndex;
  clock.speedIndex = 0;
  return true;
}

/**
 * Drop fast-forward back to 1x (zombie seen, hurt, need critical). No effect when paused or at 1x.
 * @param {Clock} clock
 * @returns {boolean} true if the speed changed
 */
export function dropToNormalSpeed(clock) {
  if (clock.speedIndex > 1) {
    clock.speedIndex = 1;
    clock.resumeSpeedIndex = 1;
    return true;
  }
  return false;
}

/**
 * Day number, starting at 1.
 * @param {Clock} clock
 * @returns {number}
 */
export function dayNumber(clock) {
  return Math.floor(clock.minutes / 1440) + 1;
}

/**
 * Hour of day as a fraction, 0 to 24.
 * @param {Clock} clock
 * @returns {number}
 */
export function hourOfDay(clock) {
  return (((clock.minutes % 1440) + 1440) % 1440) / 60;
}

/**
 * Clock text such as "07:05".
 * @param {Clock} clock
 * @returns {string}
 */
export function formatClock(clock) {
  const m = Math.floor(((clock.minutes % 1440) + 1440) % 1440);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

/**
 * Calendar date text such as "14 Jan".
 * @param {Clock} clock
 * @param {TimeData} t
 * @returns {string}
 */
export function formatDate(clock, t) {
  let month = t.start.month - 1;
  let day = t.start.day + dayNumber(clock) - 1;
  while (day > MONTH_DAYS[month]) {
    day -= MONTH_DAYS[month];
    month = (month + 1) % 12;
  }
  return day + ' ' + MONTHS[month];
}

function smoothstep(e0, e1, x) {
  const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return k * k * (3 - 2 * k);
}

/**
 * Daylight from 0 (full night) to 1 (full day), smooth through dawn and dusk.
 * @param {number} hour 0..24
 * @param {TimeData} t
 * @returns {number}
 */
export function daylight(hour, t) {
  const half = t.twilightHours / 2;
  const rise = smoothstep(t.sunriseHour - half, t.sunriseHour + half, hour);
  const set = 1 - smoothstep(t.sunsetHour - half, t.sunsetHour + half, hour);
  return Math.min(rise, set);
}

/**
 * How golden the light is (0..1): peaks at sunrise and sunset.
 * @param {number} hour
 * @param {TimeData} t
 * @returns {number}
 */
export function goldenHour(hour, t) {
  const w = t.twilightHours * 1.4;
  const near = Math.min(Math.abs(hour - t.sunriseHour), Math.abs(hour - t.sunsetHour));
  return Math.max(0, 1 - near / w);
}

function dayLow(day, t, seed) {
  const c = t.climate;
  return c.lowMin + (c.lowMax - c.lowMin) * hashFloat(day, 17, seed);
}

function dayPeak(day, t, seed) {
  const c = t.climate;
  return c.peakMin + (c.peakMax - c.peakMin) * hashFloat(day, 29, seed);
}

/**
 * Air temperature in degrees C: coolest just before dawn, hottest mid-afternoon,
 * with each day's peak and low varying with the world seed. Weather arrives in Milestone 7.
 * @param {Clock} clock
 * @param {TimeData} t
 * @param {number} seed
 * @returns {number}
 */
export function airTemperature(clock, t, seed) {
  const c = t.climate;
  const hours = clock.minutes / 60;
  const d = Math.floor(hours / 24);
  const h = hours - d * 24;
  let fromH, toH, fromT, toT;
  if (h < c.coolestHour) {
    fromH = (d - 1) * 24 + c.hottestHour; fromT = dayPeak(d - 1, t, seed);
    toH = d * 24 + c.coolestHour; toT = dayLow(d, t, seed);
  } else if (h < c.hottestHour) {
    fromH = d * 24 + c.coolestHour; fromT = dayLow(d, t, seed);
    toH = d * 24 + c.hottestHour; toT = dayPeak(d, t, seed);
  } else {
    fromH = d * 24 + c.hottestHour; fromT = dayPeak(d, t, seed);
    toH = (d + 1) * 24 + c.coolestHour; toT = dayLow(d + 1, t, seed);
  }
  const k = (hours - fromH) / (toH - fromH);
  return fromT + (toT - fromT) * (1 - Math.cos(Math.PI * k)) / 2;
}
