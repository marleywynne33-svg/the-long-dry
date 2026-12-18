/**
 * Taking furniture out of the world (Milestone 6): it stops colliding and stops being drawn, and zombies' paths see the freed
 * tiles. The furniture record stays in w.furniture (ids are indexes), marked removed. The save keeps the list of removed ids.
 */
import { rebuildColliders } from './colliders.js';
import { refreshNav } from '../ai/path.js';

/**
 * Remove a piece of furniture from the world.
 * @param {any} w world
 * @param {any} f furniture record
 * @returns {boolean} false if it was already gone
 */
export function removeFurniture(w, f) {
  if (f.removed) return false;
  f.removed = true;
  f.solid = false;
  rebuildColliders(w);
  refreshNav(w, f.collide, f.z || 0);
  return true;
}
