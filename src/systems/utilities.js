/**
 * Mains power, mains water and the weather that fills tanks (Milestone 6, section F, data/utilities.json). The failure days are
 * rolled from the world seed. Once a game minute this checks whether the water or the power has failed, whether a storm has
 * begun or ended, and moves everything that depends on them on by that minute: rain into collectors, campfires, generators and
 * what a radio says. A building's `power` is what its lights and fridges read; it is `wired` (has mains at all) and either
 * the mains are on or a running generator feeds it.
 */
import { dayNumber, hourOfDay } from '../core/time.js';
import { rollDay, minuteOnDay } from './schedule.js';
import { raining, stormToday } from './weather.js';
import { tickFires } from './fire.js';
import { tickGenerators, generatorFeeds } from './generator.js';
import { tickRadio } from './radio.js';

function say(sim, text, tone = 'info') { sim.bus.emit('message', { text, tone }); }

/**
 * Wire the utilities to the rest of the game (once, when the simulation is made): a generator changing, or being set down or taken up,
 * changes which buildings have power.
 * @param {any} sim
 * @returns {void}
 */
export function attachUtilities(sim) {
  for (const k of ['generatorChanged', 'built', 'builtGone']) sim.bus.on(k, () => { if (sim.util) refreshPower(sim); });
}

/**
 * Roll when the water and the power fail and when the first storm comes. `today` is the game's current day: a game that is
 * already under way (an old save) never gets a failure in its past. ?water=N and ?power=N (sim.opts) fix the day.
 * @param {any} sim
 * @param {number} [today]
 * @returns {void}
 */
export function initUtilities(sim, today = 1) {
  const U = sim.data.files.utilities, seed = sim.seed, o = sim.opts || {};
  const waterDay = Number.isInteger(o.water) ? o.water : rollDay(seed, 101, U.water.day, today);
  const powerDay = Number.isInteger(o.power) ? o.power : rollDay(seed, 102, U.power.day, today);
  sim.util = {
    waterDay, waterAt: minuteOnDay(seed, 103, waterDay, U.water.hour), waterOut: false,
    powerDay, powerAt: minuteOnDay(seed, 104, powerDay, U.power.hour), powerOut: false,
    stormFirst: rollDay(seed, 105, U.storm.firstDay, 0),
    t: 0, fumes: 0,
  };
  refreshPower(sim);
}

/**
 * Set each building's power and each fridge's cold from the mains and the generators.
 * @param {any} sim
 * @returns {void}
 */
export function refreshPower(sim) {
  const w = sim.world, u = sim.util, fed = generatorFeeds(sim);
  for (const b of w.buildings) b.power = !!b.wired && (!u.powerOut || fed.has(b.index));
  for (const c of sim.containers.values()) if (c.wired) c.cold = !!w.buildings[c.buildingIndex].power;
  sim.bus.emit('powerChanged', { out: u.powerOut });
}

/**
 * Is the mains water on?
 * @param {any} sim
 * @returns {boolean}
 */
export function waterOn(sim) {
  return !sim.util || !sim.util.waterOut;
}

/**
 * Move on a step: once a game minute everything that depends on the day is looked at.
 * @param {any} sim
 * @param {number} dt simulation seconds
 * @returns {void}
 */
export function stepUtilities(sim, dt) {
  const u = sim.util;
  if (!u) return;
  u.t += dt;
  if (u.t < 1) return;
  u.t -= 1;
  tickMinute(sim);
}

/** One game minute. */
function tickMinute(sim) {
  const u = sim.util, T = sim.data.files.text.utilities, m = sim.clock.minutes;
  if (!u.waterOut && m >= u.waterAt) { u.waterOut = true; say(sim, T.waterOff); sim.bus.emit('waterFailed', {}); }
  if (!u.powerOut && m >= u.powerAt) { u.powerOut = true; refreshPower(sim); say(sim, T.powerOff); sim.bus.emit('powerFailed', {}); }
  const rain = raining(sim);
  if (u.wasRaining === undefined) u.wasRaining = rain;
  if (rain && !u.wasRaining) { say(sim, T.rainStart); sim.bus.emit('stormStarted', {}); }
  if (!rain && u.wasRaining) { say(sim, T.rainEnd); sim.bus.emit('stormEnded', {}); }
  u.wasRaining = rain;
  if (rain) fillCollectors(sim, stormToday(sim).power / 60);
  tickFires(sim);
  tickGenerators(sim);
  tickRadio(sim, hourOfDay(sim.clock));
}

/** Rain into every rain collector, up to what it holds. */
function fillCollectors(sim, litres) {
  for (const s of sim.water.values()) if (s.kind === 'collector') s.litres = Math.min(s.capacity, s.litres + litres);
}

/**
 * What goes in a save: the failure times, whether each has happened, the tank levels, the servo's reserve and the fumes counter.
 * @param {any} sim
 * @returns {any}
 */
export function snapshotUtil(sim) {
  const u = sim.util, tanks = {};
  for (const s of sim.water.values()) if (s.kind === 'tank') tanks[s.id] = s.litres;
  return { ...u, tanks, fuel: u.fuel ? { ...u.fuel } : undefined };
}

/**
 * Put saved utilities back. A save from before them (0.5.0) rolls the days afresh from its seed, never in its past.
 * @param {any} sim
 * @param {any|undefined} st
 * @returns {void}
 */
export function restoreUtil(sim, st) {
  if (!st) { initUtilities(sim, dayNumber(sim.clock)); return; }
  const { tanks, ...rest } = st;
  sim.util = { ...rest };
  if (!sim.util.fuel) delete sim.util.fuel;
  for (const [id, litres] of Object.entries(tanks || {})) { const s = sim.water.get(id); if (s) s.litres = litres; }
  refreshPower(sim);
}

/**
 * The litres left at a water source, rounded for words; null when it is not counted (creek, trough).
 * @param {any} src
 * @returns {number|null}
 */
export function litresLeft(src) {
  return src && src.litres !== undefined ? Math.round(src.litres * 10) / 10 : null;
}
