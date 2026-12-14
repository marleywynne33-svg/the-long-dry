/**
 * Item lists for the inventory windows (reference 09): icon, name and count, kg, state. Sorting by
 * name, weight or type; filtering by type; worn and held things first in your own list; tooltips
 * with weight, condition, uses and what the item does. Pure DOM building from simulation state.
 */
import { el, clear } from './dom.js';
import { itemDef, stackWeight, stateWord, unitWeight } from '../entities/items.js';
import { iconVariant } from '../render/icons.js';

export const SORTS = ['category', 'name', 'weight'];

/**
 * Sort and filter a list of stacks (a copy; the original is untouched).
 * @param {any} data
 * @param {any[]} items
 * @param {string} sort
 * @param {string} filter 'all' or a category id
 * @param {boolean} pinWorn worn and held first
 * @returns {any[]}
 */
export function arrange(data, items, sort, filter, pinWorn) {
  const cats = data.files.items.categories.map((c) => c.id);
  const d = (it) => itemDef(data, it.id);
  const list = items.filter((it) => filter === 'all' || d(it).category === filter);
  const byName = (a, b) => d(a).name.localeCompare(d(b).name) || a.uid - b.uid;
  const cmp = sort === 'name' ? byName
    : sort === 'weight' ? (a, b) => stackWeight(data, b) - stackWeight(data, a) || byName(a, b)
      : (a, b) => cats.indexOf(d(a).category) - cats.indexOf(d(b).category) || byName(a, b);
  return list.sort((a, b) => (pinWorn ? (b.slot ? 1 : 0) - (a.slot ? 1 : 0) : 0) || cmp(a, b));
}

/**
 * Build the rows of a list into a body element.
 * @param {HTMLElement} body
 * @param {any} game
 * @param {any[]} items arranged
 * @param {string} where 'inv' or a container id (each row remembers it)
 * @param {Set<number>} busy uids with a move queued (shown dimmed)
 * @param {string} emptyText
 * @returns {void}
 */
export function fillRows(body, game, items, where, busy, emptyText) {
  clear(body);
  const sim = game.sim, T = sim.data.files.text.inventory;
  if (!items.length) { body.appendChild(el('div', { class: 'inv-empty' }, emptyText)); return; }
  for (const it of items) {
    const d = itemDef(sim.data, it.id);
    const img = el('img', { class: 'inv-icon', alt: '', draggable: 'false', src: game.icons.url(it.id, iconVariant(d, it)) });
    const row = el('div', { class: 'inv-row' + (it.slot ? ' worn' : '') + (busy.has(it.uid) ? ' busy' : ''), 'data-uid': String(it.uid), 'data-where': where, role: 'listitem' },
      img,
      el('span', { class: 'inv-name' }, d.name + (it.qty > 1 ? '  ×' + it.qty : '')),
      el('span', { class: 'inv-kg' + (free(sim, it) ? ' free' : ''), title: free(sim, it) ? T.wornFree : null }, stackWeight(sim.data, it).toFixed(2)),
      el('span', { class: 'inv-state' }, stateWord(sim.data, it, T.state)));
    body.appendChild(row);
  }
}

/** Worn clothing does not count toward the load. */
function free(sim, it) {
  return !!it.slot && sim.data.files.player.carry.clothingSlots.includes(it.slot);
}

/**
 * Tooltip content for a stack.
 * @param {any} sim
 * @param {any} it
 * @returns {HTMLElement}
 */
export function tooltipFor(sim, it) {
  const T = sim.data.files.text.inventory, d = itemDef(sim.data, it.id);
  const cat = sim.data.files.items.categories.find((c) => c.id === d.category);
  const lines = [el('div', { class: 'tip-title' }, d.name), el('div', { class: 'tip-sub' }, (cat ? cat.name : '') + ' · ' + T.tipEach.replace('{kg}', fmtKg(unitWeight(d, it))))];
  const facts = [];
  if (d.weapon || d.tags.includes('tool') || d.category === 'clothing') facts.push(T.tip.condition.replace('{n}', String(Math.round(it.cond))));
  if (d.charge) facts.push(T.tip.battery.replace('{n}', String(Math.round((100 * (it.charge || 0)) / d.charge))));
  else if (d.uses > 1) facts.push(T.tip.uses.replace('{n}', String(it.uses)).replace('{of}', String(d.uses)));
  if (d.bag) facts.push(T.tip.bag.replace('{kg}', String(d.bag)));
  if (d.weapon) {
    const a = sim.data.files.combat.attacks[sim.data.files.combat.weapons[d.weapon].attack];
    facts.push(T.tip.weapon.replace('{lo}', a.damage[0]).replace('{hi}', a.damage[1]).replace('{reach}', a.reach));
  }
  if (facts.length) lines.push(el('div', { class: 'tip-facts' }, facts.join(' · ')));
  lines.push(el('div', { class: 'tip-about' }, d.about));
  if (d.category === 'food' || d.category === 'drink') {
    const fx = [];
    if (d.hunger) fx.push(T.tip.hunger.replace('{n}', fmtSigned(d.hunger)));
    if (d.thirst) fx.push(T.tip.thirst.replace('{n}', fmtSigned(d.thirst)));
    if (d.stress) fx.push(T.tip.stress.replace('{n}', fmtSigned(d.stress)));
    if (fx.length) lines.push(el('div', { class: 'tip-facts' }, (d.uses > 1 ? T.tip.eachServe : T.tip.each) + ' ' + fx.join(', ')));
    if (d.spoil) lines.push(el('div', { class: 'tip-later' }, T.tip.keeps.replace('{n}', String(Math.round(d.spoil / 24)))));
  }
  lines.push(el('div', { class: 'tip-hint' }, T.tipHint));
  return el('div', {}, ...lines);
}

/** A signed number for the tooltip: -30, +8. */
function fmtSigned(n) { return (n > 0 ? '+' : '\u2212') + Math.abs(n); }

/**
 * Weight for display: 0.05, 1.2, 10.
 * @param {number} kg
 * @returns {string}
 */
export function fmtKg(kg) {
  return kg >= 10 ? kg.toFixed(0) : kg >= 1 ? kg.toFixed(1) : kg.toFixed(2);
}

/**
 * A cheap fingerprint of a list, so the rows are only rebuilt when something changed.
 * @param {any[]} items
 * @returns {string}
 */
export function listKey(items) {
  let s = '';
  for (const i of items) s += i.uid + ':' + i.qty + ':' + i.uses + ':' + Math.round(i.cond) + ':' + (i.slot || '') + ':' + (i.open ? 1 : 0) + ':' + Math.round((i.charge || 0) / 3.6) + (i.lit ? 'L' : '') + ',';
  return s;
}
