/**
 * What the Make and build window shows (B, reference 27), worked out from the simulation with no DOM: for each tab a list of entries,
 * each with its state word, its materials (what you have of what it needs), its tool, the skill and time, and what the button does.
 */
import { itemDef } from '../entities/items.js';
import { countMaterial, hasTool } from './materials.js';
import { recipeStatus, craftBlocked, craftSeconds } from './crafting.js';
import { barricadeBlocked, barricadeSeconds, barricadeNoise, isDoor, faceOf, reachable } from './barricade.js';
import { skillLevel } from './skills.js';

const nameOf = (sim, id) => itemDef(sim.data, id).name;

/** Where a tool is: in the pack (or not at all). */
function toolRow(sim, ids, label) {
  const have = ids.find((id) => hasTool(sim, id));
  const T = sim.data.files.text.make;
  return { name: have ? nameOf(sim, have) : label || nameOf(sim, ids[0]), ok: !ids.length || !!have, where: have ? T.pack : T.missing };
}

/**
 * The crafting recipes as window entries.
 * @param {any} sim
 * @returns {any[]}
 */
export function craftEntries(sim) {
  return sim.data.files.crafting.recipes.map((r) => {
    const st = recipeStatus(sim, r), why = craftBlocked(sim, r.id);
    const short = st.inputs.find((i) => i.have < i.need);
    const T = sim.data.files.text.make, fill = (tpl, o) => tpl.replace(/\{(\w+)\}/g, (m, k) => String(o[k]));
    const state = !why ? T.ready : !st.skill.ok ? fill(T.needsCarpentry, { n: st.skill.need }) : !st.tool.ok ? fill(T.needsAThing, { what: r.toolName || T.aTool }) : short ? fill(T.needsN, { n: short.need - short.have, what: nameOf(sim, short.item).toLowerCase() }) : T.notNow;
    return {
      id: r.id, name: r.name, state, ok: !why, about: r.about,
      materials: st.inputs.map((i) => ({ name: nameOf(sim, i.item), have: i.have, need: i.need })),
      tools: r.tools.length ? [toolRow(sim, r.tools, r.toolName)] : [],
      skill: { name: T.carpentry, need: r.carpentry, have: st.skill.have },
      seconds: craftSeconds(sim, r), noise: r.noise,
      button: { label: T.makeIt, ok: !why, why, cmd: { do: 'craft', id: r.id } },
    };
  });
}

/** The window or door nearest the player, within reach, or null. */
export function nearestBarrier(sim) {
  const p = sim.player, w = sim.world;
  let best = null, bd = Infinity;
  const test = (b, t, i) => {
    if (b.broken || !reachable(sim, b)) return;
    const c = b.side === 'N' ? [b.x + 0.5, b.y] : [b.x, b.y + 0.5], d = Math.hypot(c[0] - p.x, c[1] - p.y);
    if (d < bd) { bd = d; best = { b, t, i }; }
  };
  w.windows.forEach((b, i) => { if (Math.abs(b.x - p.x) < 4 && Math.abs(b.y - p.y) < 4) test(b, 'window', i); });
  w.doors.forEach((b, i) => { if (b.kind === 'door' && Math.abs(b.x - p.x) < 4 && Math.abs(b.y - p.y) < 4) test(b, 'door', i); });
  return best;
}

/**
 * The barricade pieces as window entries; the button works on the nearest window or door.
 * @param {any} sim
 * @returns {any[]}
 */
export function barricadeEntries(sim) {
  const C = sim.data.files.barricades, near = nearestBarrier(sim), T = sim.data.files.text.make;
  const mk = (what, id, name, about, mats, toolIds) => {
    const why = near ? barricadeBlocked(sim, what, near.b) : 'barNothingNear';
    const short = mats.find((m) => countMaterial(sim, m.item) < m.need);
    return {
      id, name, state: why === null ? 'ready' : short ? 'needs ' + (short.need - countMaterial(sim, short.item)) + ' ' + nameOf(sim, short.item).toLowerCase() : toolIds.length && !toolIds.some((t) => hasTool(sim, t)) ? T.needsHammer : near ? T.notHere : T.noneNear, ok: why === null, about,
      materials: mats.map((m) => ({ name: nameOf(sim, m.item), have: countMaterial(sim, m.item), need: m.need })),
      tools: toolIds.length ? [toolRow(sim, toolIds)] : [], skill: what === 'remove' ? null : { name: 'Carpentry', need: 0, have: skillLevel(sim, 'carpentry') },
      seconds: barricadeSeconds(sim, what), noise: barricadeNoise(sim, what),
      button: { label: near ? T.doIt.replace('{what}', near.t === 'door' ? T.door : T.window) : T.standBy, ok: why === null, why, cmd: near ? { do: what === 'remove' ? 'unbar' : 'barricade', what, bt: near.t, i: near.i } : null },
    };
  };
  return [
    mk('plank', 'plank', T.plankName, T.plankAbout, [{ item: 'plank', need: 1 }, { item: 'nails', need: C.plank.nails }], ['hammer']),
    mk('metal', 'metal', T.metalName, T.metalAbout, [{ item: 'sheet_metal', need: 1 }, { item: 'nails', need: C.metal.nails }], ['hammer']),
    mk('tarp', 'tarp', T.tarpName, T.tarpAbout, [{ item: 'tarp', need: 1 }, { item: 'duct_tape', need: C.tarp.tape }], []),
  ];
}
