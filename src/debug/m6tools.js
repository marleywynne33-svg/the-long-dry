/**
 * Debug tools for Milestone 6: hand yourself building materials, set a skill, start a storm, jump to a day (a real, fast
 * simulation: see skip.js) and spawn a group of zombies where you click.
 */
import { el } from '../ui/dom.js';
import { makeItem, itemDef } from '../entities/items.js';
import { addToList } from '../entities/items.js';
import { setSkillLevel } from '../systems/skills.js';
import { startStorm } from '../systems/weather.js';
import { addZombie } from '../systems/spawn.js';
import { findFreeSpot } from '../world/collision.js';
import { skipInSlices, minutesUntil, today } from './skip.js';

/** What the materials button gives (id, how many). */
export const MATERIALS = [['plank', 40], ['nails', 200], ['rag', 8], ['tarp', 2], ['sheet_metal', 4], ['duct_tape', 2], ['hammer', 1], ['saw', 1], ['lighter', 1], ['fuel_can', 2]];

/**
 * Put the materials in the player's pack (stacks as the game stacks them).
 * @param {any} sim
 * @returns {void}
 */
export function giveMaterials(sim) {
  for (const [id, n] of MATERIALS) {
    const d = itemDef(sim.data, id);
    for (let left = n; left > 0;) { const take = Math.min(left, d.stack); addToList(sim.data, sim.player.inv, makeItem(sim, id, { qty: take })); left -= take; }
  }
  sim.bus.emit('message', { text: 'Debug: materials in your pack.', tone: 'info' });
}

/**
 * Scatter a group of zombies round a point (each on free ground), awake and calm.
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @param {number} n
 * @returns {number} how many were placed
 */
export function spawnGroup(sim, x, y, n) {
  const zd = sim.data.files.zombies;
  let placed = 0;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = 0.9 * Math.sqrt(i + 1);
    const spot = findFreeSpot(sim.world, x + Math.cos(a) * r, y + Math.sin(a) * r, zd.radius + 0.02, 0, 3);
    if (spot) { addZombie(sim, spot.x, spot.y); placed++; }
  }
  return placed;
}

/**
 * The panel section.
 * @param {() => any} getGame
 * @param {any} files
 * @param {{groupSize: () => number, setGroupMode: (on: boolean) => void}} hooks
 * @returns {HTMLElement}
 */
export function m6Tools(getGame, files, hooks) {
  const skill = el('select', { 'aria-label': 'Skill' }, ...files.skills.list.filter((s) => s.inUse).map((s) => el('option', { value: s.id }, s.name)));
  const level = el('input', { type: 'number', min: '0', max: String(files.skills.maxLevel), value: '5', 'aria-label': 'Level', style: { width: '48px' } });
  const day = el('input', { type: 'number', min: '1', max: '60', value: '3', 'aria-label': 'Day', style: { width: '52px' } });
  const out = el('div', { class: 'dbg-note' });
  const group = el('input', { type: 'checkbox' });
  group.addEventListener('change', () => hooks.setGroupMode(group.checked));
  const size = el('input', { type: 'number', min: '2', max: '40', value: '6', 'aria-label': 'Group size', style: { width: '48px' } });
  hooks.groupSize = () => Math.max(1, Math.min(40, Number(size.value) || 6));
  const g = getGame;
  return el('div', {},
    el('div', { class: 'dbg-sub' }, 'Holding out'),
    el('div', { class: 'dbg-row' }, el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) giveMaterials(game.sim); } }, 'Give materials')),
    el('div', { class: 'dbg-row' }, skill, level, el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) setSkillLevel(game.sim, skill.value, Number(level.value) || 0); } }, 'Set skill')),
    el('div', { class: 'dbg-row' }, el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) startStorm(game.sim); } }, 'Start a storm')),
    el('div', { class: 'dbg-row' }, 'Day', day, el('button', { class: 'btn btn-small', title: 'Runs the real simulation fast to 08:00 of that day, then stops (earlier if something is after you)', onclick: () => {
      const game = g(); if (!game) return;
      const n = minutesUntil(game.sim, Number(day.value) || today(game.sim) + 1, 8);
      out.textContent = 'Skipping ' + Math.round(n / 60) + ' hours…';
      skipInSlices(game, n, (r) => { out.textContent = 'Skipped ' + Math.round(r.minutes / 60) + ' hours' + (r.stopped ? ' (stopped: ' + r.stopped + ')' : '') + '.'; });
    } }, 'Jump to day')),
    out,
    el('label', { class: 'dbg-check' }, group, ' Click the ground to spawn a group of ', size));
}
