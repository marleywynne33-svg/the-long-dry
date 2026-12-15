/**
 * Building materials (Milestone 6). Everything that is made or put up counts what you have from three places: your hands
 * and bags, anything lying on the floor within 2 m, and searched containers within 2 m. Taking the materials removes them
 * from those places, carried things first. Counts are in whole items, except tape, which counts its uses.
 */
import { itemDef } from '../entities/items.js';
import { syncHands } from './inventory.js';
import { segmentBlocked } from '../world/lineofsight.js';

const NEAR = 2;

/** Every stack of an item the player could use, with the list it is in: carried, then floor, then containers. */
function stacks(sim, id) {
  const p = sim.player, out = [];
  for (const it of p.inv) if (it.id === id) out.push({ list: p.inv, it });
  for (const c of sim.floor.values()) {
    if (!c.items.length || Math.abs(c.x - p.x) > NEAR + 1 || Math.abs(c.y - p.y) > NEAR + 1) continue;
    for (const it of c.items) {
      if (it.id !== id || Math.hypot((it.x ?? c.x) - p.x, (it.y ?? c.y) - p.y) > NEAR) continue;
      // Not through a wall: planks lying inside a house are not yours from the yard.
      if (!segmentBlocked(sim.world, p.x, p.y, it.x ?? c.x, it.y ?? c.y, 'sound', p.z)) out.push({ list: c.items, it });
    }
  }
  for (const c of sim.containers.values()) {
    if (c.kind === 'body' || !c.searched || !c.items.length) continue;
    if (Math.hypot(c.x - p.x, c.y - p.y) > NEAR || segmentBlocked(sim.world, p.x, p.y, c.x, c.y, 'sound', p.z)) continue;
    for (const it of c.items) if (it.id === id) out.push({ list: c.items, it });
  }
  return out;
}

/**
 * How many you have to use: items, or for tape and the like the uses left.
 * @param {any} sim
 * @param {string} id
 * @returns {number}
 */
export function countMaterial(sim, id) {
  const perUse = itemDef(sim.data, id).uses > 1;
  let n = 0;
  for (const { it } of stacks(sim, id)) n += perUse ? Math.max(0, it.uses) * it.qty : it.qty;
  return n;
}

/**
 * Use up some: whole items off the stacks (carried first), or uses off a tool-like stack. Returns false (and takes nothing) if there is not enough.
 * @param {any} sim
 * @param {string} id
 * @param {number} n
 * @returns {boolean}
 */
export function takeMaterial(sim, id, n) {
  if (countMaterial(sim, id) < n) return false;
  const perUse = itemDef(sim.data, id).uses > 1;
  let left = n;
  for (const { list, it } of stacks(sim, id)) {
    if (left <= 0) break;
    if (perUse) {
      const take = Math.min(left, it.uses);
      it.uses -= take; left -= take;
      if (it.uses <= 0) { const i = list.indexOf(it); if (i >= 0) list.splice(i, 1); }
    } else {
      const take = Math.min(left, it.qty);
      it.qty -= take; left -= take;
      if (it.qty <= 0) { const i = list.indexOf(it); if (i >= 0) list.splice(i, 1); }
    }
  }
  syncHands(sim);
  return true;
}

/**
 * Does the player carry one of these (a tool: anywhere in the pack)?
 * @param {any} sim
 * @param {string} id
 * @returns {boolean}
 */
export function hasTool(sim, id) {
  return sim.player.inv.some((i) => i.id === id);
}
