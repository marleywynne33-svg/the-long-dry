/**
 * Crafting (Milestone 6, data/crafting.json). Every recipe lists what it uses, the tool it needs, the Carpentry level and the time. The
 * materials are counted from your pack and from what lies or sits within 2 m (systems/materials.js). Nothing is used until the bar is
 * full, so cancelling loses nothing; then the inputs go, the thing is made, and Carpentry earns 10 for each kind of material used.
 */
import { makeItem } from '../entities/items.js';
import { countMaterial, takeMaterial, hasTool } from './materials.js';
import { skillLevel, skillBonus, addXp } from './skills.js';
import { carryRoomFor } from './inventory.js';
import { addToList } from '../entities/items.js';
import { putOnFloor } from './containers.js';
import { emitNoise } from './noise.js';

/**
 * A recipe by id, or null.
 * @param {any} sim
 * @param {string} id
 * @returns {any|null}
 */
export function recipeById(sim, id) {
  return sim.data.files.crafting.recipes.find((r) => r.id === id) || null;
}

/**
 * Everything a recipe needs, line by line, with what you have: the inputs, the tool and the skill.
 * @param {any} sim
 * @param {any} r recipe
 * @returns {{inputs: {item:string, need:number, have:number}[], tool: {ok:boolean, name:string}, skill:{need:number, have:number, ok:boolean}}}
 */
export function recipeStatus(sim, r) {
  const inputs = r.inputs.map((i) => ({ item: i.item, need: i.qty, have: countMaterial(sim, i.item) }));
  const toolOk = !r.tools.length || r.tools.some((t) => hasTool(sim, t));
  const have = skillLevel(sim, 'carpentry');
  return { inputs, tool: { ok: toolOk, name: r.toolName }, skill: { need: r.carpentry, have, ok: have >= r.carpentry } };
}

/**
 * Why this cannot be made now (a key into text.inventory.why), or null.
 * @param {any} sim
 * @param {string} id
 * @returns {string|null}
 */
export function craftBlocked(sim, id) {
  const r = recipeById(sim, id);
  if (!r) return 'gone';
  if (sim.player.sleep) return 'readAsleep';
  const st = recipeStatus(sim, r);
  if (!st.skill.ok) return 'craftSkill';
  if (!st.tool.ok) return 'craftTool';
  if (st.inputs.some((i) => i.have < i.need)) return 'craftMaterials';
  return null;
}

/**
 * Seconds a recipe takes, with Carpentry.
 * @param {any} sim
 * @param {any} r
 * @returns {number}
 */
export function craftSeconds(sim, r) {
  return r.seconds * Math.max(0.2, 1 - skillBonus(sim, 'carpentry', 'speed'));
}

/**
 * The bar has filled: check again, use the inputs, make the thing (into your pack if it fits, else on the floor at your feet).
 * @param {any} sim
 * @param {string} id
 * @returns {{ok:boolean, why?:string}}
 */
export function craft(sim, id) {
  const why = craftBlocked(sim, id);
  if (why) return { ok: false, why };
  const r = recipeById(sim, id), p = sim.player;
  for (const i of r.inputs) takeMaterial(sim, i.item, i.qty);
  const made = makeItem(sim, r.makes.item, { qty: r.makes.qty });
  if (carryRoomFor(sim, made) >= made.qty) addToList(sim.data, p.inv, made); else putOnFloor(sim, made, p.x, p.y);
  addXp(sim, 'carpentry', sim.data.files.skills.xp.material * r.inputs.length);
  sim.bus.emit('crafted', { id, item: r.makes.item });
  return { ok: true };
}

/**
 * Noise at the start of the work.
 * @param {any} sim
 * @param {string} id
 * @returns {void}
 */
export function craftNoise(sim, id) {
  const r = recipeById(sim, id), p = sim.player;
  if (r && r.noise > 0) emitNoise(sim, p.x, p.y, r.noise, 'craft');
}
