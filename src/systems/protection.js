/**
 * Clothing as protection (MILESTONE4.md). Each garment covers some areas of the body and blocks a
 * share of the hits that land there: a block means no wound at all. Bites get through more easily
 * (half the chance), and every block costs the garment 10 condition. A garment worn to nothing
 * blocks no more. Work shorts cover only the upper legs, where about half of leg hits land.
 */
import { itemDef } from '../entities/items.js';
import { chance } from '../core/random.js';

/**
 * The worn garment over a body part, or null.
 * @param {any} sim
 * @param {any} part a part from data/body.json
 * @param {boolean} [upper] for a leg, whether the hit is above the knee
 * @returns {any|null} the item instance
 */
export function garmentOver(sim, part, upper = false) {
  for (const it of sim.player.inv) {
    if (!it.slot) continue;
    const d = itemDef(sim.data, it.id);
    if (d.category !== 'clothing' || !d.covers) continue;
    if (d.covers.includes(part.area) || (upper && part.area === 'legs' && d.covers.includes('upperLegs'))) return it;
  }
  return null;
}

/**
 * The chance a garment blocks a wound of this type (0 if it is worn through).
 * @param {any} sim
 * @param {any} it
 * @param {string} type scratch | laceration | bite
 * @returns {number}
 */
export function blockChance(sim, it, type) {
  if (!it || it.cond <= 0) return 0;
  const B = sim.data.files.body, d = itemDef(sim.data, it.id);
  return (d.block || 0) * (type === 'bite' ? B.biteBlockFactor : 1);
}

/**
 * Does the clothing over this part stop the hit? If it does, it wears; the garment is returned.
 * @param {any} sim
 * @param {any} part
 * @param {string} type
 * @param {boolean} upper
 * @returns {any|null} the garment that blocked, or null
 */
export function rollBlock(sim, part, type, upper) {
  const it = garmentOver(sim, part, upper);
  const c = blockChance(sim, it, type);
  if (c <= 0 || !chance(sim.rng, c)) return null;
  const d = itemDef(sim.data, it.id);
  it.cond = Math.max(0, it.cond - sim.data.files.body.clothingWear);
  sim.bus.emit('clothingBlocked', { uid: it.uid, id: it.id, name: d.name, part: part.id, type, cond: it.cond });
  if (it.cond <= 0) sim.bus.emit('clothingWornThrough', { uid: it.uid, id: it.id, name: d.name });
  return it;
}
