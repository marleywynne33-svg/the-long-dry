/**
 * Format 2 to 3 (Milestone 6). A 0.5.0 save has no skills, no half-read books, nothing built and no barricades, and its
 * generic skill books are now eight real ones. What is added later in the milestone (structures, barricades, utilities,
 * fuel, fires) is filled with defaults by restoreSim when a save lacks it, so this one migration serves the whole milestone.
 */
import { hashFloat, seedToU32 } from '../core/random.js';

/** The eight handbooks (data/skills.json "books"; a test keeps the two lists the same). */
export const BOOK_IDS = ['book_carpentry_1', 'book_carpentry_2', 'book_blunt_1', 'book_blunt_2', 'book_firstaid_1', 'book_firstaid_2', 'book_electrical_1', 'book_electrical_2'];

/** The stacks in a save that can hold items: what you carry, every container and body, and the floor. */
function itemLists(state) {
  const lists = [];
  if (state.player && Array.isArray(state.player.inv)) lists.push(state.player.inv);
  for (const c of state.containers || []) if (Array.isArray(c.items)) lists.push(c.items);
  for (const c of state.floor || []) if (Array.isArray(c.items)) lists.push(c.items);
  return lists;
}

/**
 * Turn a format 2 payload into format 3, in place.
 * @param {any} payload {format, meta, state}
 * @returns {void}
 */
export function migrateTo3(payload) {
  const st = payload.state, seed = seedToU32(String((payload.meta && payload.meta.seed) || 'carrow-creek'));
  // Skills all start at 0.
  st.skills = { xp: {}, boost: {}, track: { sneak: {}, run: 0, heavy: 0, sneakSecs: 0 } };
  // The old generic skill book becomes one of the eight, chosen from the seed and the item's own number (so it is the
  // same one every time the save is opened).
  for (const list of itemLists(st)) {
    for (const it of list) {
      if (it && it.id === 'skill_book') it.id = BOOK_IDS[Math.floor(hashFloat(it.uid | 0, 6, seed) * BOOK_IDS.length)];
      // A fuel can used to hold 20 L; it now holds 5 (the most a can of the new size can have in it).
      if (it && it.id === 'fuel_can' && it.uses > 5) it.uses = 5;
    }
  }
}
