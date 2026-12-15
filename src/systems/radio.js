/**
 * The radio (Milestone 6): carry one and switch it on, and at a few hours of the day it says something. On the day before the
 * water or the power fails it says so, vaguely, and on a storm day it says that too. It has no cells to run down.
 */
import { dayNumber } from '../core/time.js';
import { hashFloat } from '../core/random.js';
import { stormOnDay } from './schedule.js';

/**
 * The radio the player has switched on, or null.
 * @param {any} sim
 * @returns {any|null}
 */
export function radioOn(sim) {
  return sim.player.inv.find((i) => i.id === 'radio' && i.on) || null;
}

/**
 * Switch a carried radio on or off.
 * @param {any} sim
 * @param {number} uid
 * @returns {{ok:boolean, why?:string}}
 */
export function toggleRadio(sim, uid) {
  const it = sim.player.inv.find((i) => i.uid === uid && i.id === 'radio');
  if (!it) return { ok: false, why: 'gone' };
  const T = sim.data.files.text.utilities;
  it.on = !it.on;
  if (!it.on) delete it.on;
  sim.bus.emit('message', { text: it.on ? T.radioOn : T.radioOff, tone: 'info' });
  sim.bus.emit('radioChanged', { on: !!it.on });
  return { ok: true };
}

/**
 * At each broadcast hour, say something if a radio is on.
 * @param {any} sim
 * @param {number} hour clock hour as a fraction
 * @returns {void}
 */
export function tickRadio(sim, hour) {
  const U = sim.data.files.utilities, R = U.radio;
  const slot = R.hours.indexOf(Math.floor(hour));
  const day = dayNumber(sim.clock), key = day * 24 + Math.floor(hour);
  if (slot < 0 || sim.util.radioKey === key) return;
  // The broadcast happens whether or not anyone is listening: a radio switched on later in the hour hears nothing until the next one.
  sim.util.radioKey = key;
  if (!radioOn(sim)) return;
  const u = sim.util, T = sim.data.files.text.utilities;
  const lines = [];
  if (u.waterDay - day === R.warnDaysBefore && !u.waterOut) lines.push(T.radioWater[slot % T.radioWater.length]);
  if (u.powerDay - day === R.warnDaysBefore && !u.powerOut) lines.push(T.radioPower[slot % T.radioPower.length]);
  const storm = stormOnDay(sim.seed, U.storm, u.stormFirst, day + U.storm.warnDaysBefore);
  if (storm && storm.start > sim.clock.minutes) lines.push(T.radioStorm[slot % T.radioStorm.length]);
  if (!lines.length) lines.push(T.radioNothing[Math.floor(hashFloat(day, slot + 900, sim.seed) * T.radioNothing.length)]);
  sim.bus.emit('message', { text: T.radioPrefix + lines.join(' '), tone: 'info' });
}
