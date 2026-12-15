/**
 * The Build tab's entries (data/buildables.json), worked out for the Make and build window.
 */
import { itemDef } from '../entities/items.js';
import { countMaterial, hasTool } from './materials.js';
import { skillLevel } from './skills.js';
import { buildSeconds } from './building.js';

const nameOf = (sim, id) => itemDef(sim.data, id).name;

/**
 * The structures you can build, as window entries.
 * @param {any} sim
 * @returns {any[]}
 */
export function buildEntries(sim) {
  const have = skillLevel(sim, 'carpentry');
  return sim.data.files.buildables.structures.filter((def) => !def.hidden).map((def) => {
    const materials = def.inputs.map((i) => ({ name: nameOf(sim, i.item), have: countMaterial(sim, i.item), need: i.qty }));
    const tools = [];
    if (def.tools.length) { const t = def.tools.find((id) => hasTool(sim, id)); tools.push({ name: t ? nameOf(sim, t) : def.toolName, ok: !!t, where: t ? 'in your pack' : 'missing' }); }
    if (def.light) { const l = def.light.find((id) => countMaterial(sim, id) > 0); tools.push({ name: 'Lighter or matches', ok: !!l, where: l ? 'in your pack' : 'missing' }); }
    const short = materials.find((m) => m.have < m.need);
    const state = have < def.carpentry ? 'needs Carpentry ' + def.carpentry : def.tools.length && !tools[0].ok ? 'needs ' + def.toolName : short ? 'needs ' + (short.need - short.have) + ' ' + short.name.toLowerCase() + (short.need - short.have > 1 && short.name !== 'Nails' ? 's' : '') : def.light && !tools[tools.length - 1].ok ? 'needs a lighter or matches' : 'ready';
    const ok = state === 'ready';
    return {
      id: def.id, name: def.name, state, ok, about: def.about, materials, tools, skill: { name: 'Carpentry', need: def.carpentry, have },
      seconds: buildSeconds(sim, def), noise: def.noise,
      button: { label: 'Place it', ok, why: ok ? null : state.startsWith('needs Carp') ? 'craftSkill' : state.includes('lighter') ? 'buildLight' : state.includes('hammer') ? 'needHammer' : 'craftMaterials', cmd: null },
    };
  });
}
