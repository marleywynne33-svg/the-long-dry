/**
 * Spoilage (MILESTONE4.md). Food and some drinks keep an age in game hours. Fresh until its time,
 * stale after it (half the hunger value), rotten after twice its time (a 60% chance of food
 * sickness). A fridge with the power on makes it last five times longer. Long-life milk keeps 30
 * days sealed and 2 once opened. Ages are moved on once a game minute for everything in the world.
 */
import { itemDef } from '../entities/items.js';

/**
 * How fresh a thing is: 'fresh', 'stale' or 'rotten', or null if it keeps.
 * @param {any} sim
 * @param {any} it instance
 * @returns {'fresh'|'stale'|'rotten'|null}
 */
export function freshness(sim, it) {
  const d = itemDef(sim.data, it.id);
  if (!d.spoil) return null;
  let f = (it.age || 0) / d.spoil;
  if (it.openAge !== undefined && d.spoilOpened) f = Math.max(f, it.openAge / d.spoilOpened);
  return f >= 2 ? 'rotten' : f >= 1 ? 'stale' : 'fresh';
}

/**
 * Make a thing older by some hours (and its opened clock, if open). For the debug panel too.
 * @param {any} it
 * @param {number} hours
 * @returns {void}
 */
export function ageItem(it, hours) {
  it.age = (it.age || 0) + hours;
  if (it.openAge !== undefined) it.openAge += hours;
}

/** Every list of things in the world, with how fast time passes for it (a powered fridge: 1/5). */
function* lists(sim) {
  const slow = 1 / sim.data.files.illness.fridgeSlow;
  yield [sim.player.inv, 1];
  for (const c of sim.containers.values()) if (c.rolled) yield [c.items, c.cold ? slow : 1];
  for (const c of sim.floor.values()) yield [c.items, 1];
}

/**
 * Move every perishable thing on by the time that has passed (call often; works in game minutes).
 * @param {any} sim
 * @param {number} dt simulation seconds
 * @returns {void}
 */
export function stepSpoil(sim, dt) {
  sim.spoilT = (sim.spoilT || 0) + dt;
  if (sim.spoilT < 1) return;
  const hours = sim.spoilT / 60;
  sim.spoilT = 0;
  for (const [list, rate] of lists(sim)) {
    for (const it of list) if (itemDef(sim.data, it.id).spoil) ageItem(it, hours * rate);
  }
}
