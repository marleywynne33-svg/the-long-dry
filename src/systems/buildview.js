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
  const have = skillLevel(sim, 'carpentry'), T = sim.data.files.text.make;
  const fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (m, k) => String(o[k]));
  return sim.data.files.buildables.structures.filter((def) => !def.hidden).map((def) => {
    const materials = def.inputs.map((i) => ({ name: nameOf(sim, i.item), have: countMaterial(sim, i.item), need: i.qty }));
    const tools = [];
    if (def.tools.length) { const t = def.tools.find((id) => hasTool(sim, id)); tools.push({ name: t ? nameOf(sim, t) : def.toolName, ok: !!t, where: t ? T.pack : T.missing }); }
    if (def.light) { const l = def.light.find((id) => countMaterial(sim, id) > 0); tools.push({ name: T.lighterOrMatches, ok: !!l, where: l ? T.pack : T.missing }); }
    const short = materials.find((m) => m.have < m.need);
    // The reason first (a key into text.inventory.why), then the words for it.
    let why = null, state = T.ready;
    if (have < def.carpentry) { why = 'craftSkill'; state = fill(T.needsCarpentry, { n: def.carpentry }); }
    else if (def.tools.length && !tools[0].ok) { why = 'needHammer'; state = fill(T.needsAThing, { what: def.toolName }); }
    else if (short) { why = 'craftMaterials'; const n = short.need - short.have; state = fill(T.needsN, { n, what: short.name.toLowerCase() + (n > 1 && short.name !== 'Nails' ? 's' : '') }); }
    else if (def.light && !tools[tools.length - 1].ok) { why = 'buildLight'; state = T.needsLighter; }
    const ok = why === null;
    return {
      id: def.id, name: def.name, state, ok, about: def.about, materials, tools, skill: { name: T.carpentry, need: def.carpentry, have },
      seconds: buildSeconds(sim, def), noise: def.noise,
      button: { label: T.placeIt, ok, why, cmd: null },
    };
  });
}
