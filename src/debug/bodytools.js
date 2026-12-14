/**
 * Debug tools for the body (Milestone 4): set any need (and condition or blood), add any wound to
 * any part, force either infection or food sickness, skip hours, and age the food you carry.
 */
import { el } from '../ui/dom.js';
import { updateStages } from '../systems/needs.js';
import { setCondition } from '../systems/condition.js';
import { addWound } from '../systems/wounds.js';
import { startInfection, catchStomachBug } from '../systems/illness.js';
import { ageItem } from '../systems/spoil.js';
import { stepSim, emptyInput } from '../systems/sim.js';
import { itemDef } from '../entities/items.js';

const num = (value, label, w = 56) => el('input', { type: 'number', value: String(value), 'aria-label': label, style: { width: w + 'px' } });
const say = (sim, text) => sim.bus.emit('message', { text: 'Debug: ' + text, tone: 'info' });

/**
 * Advance the simulation by whole game hours at once (zombies keep acting; capped at 48).
 * @param {any} game
 * @param {number} hours
 * @returns {void}
 */
export function skipHours(game, hours) {
  const n = Math.round(Math.max(0, Math.min(48, hours)) * 60 * 30);
  for (let i = 0; i < n && !game.sim.player.dead; i++) stepSim(game.sim, emptyInput(), 1 / 30);
}

/**
 * The body section of the debug panel.
 * @param {() => any} getGame
 * @param {any} files data files
 * @returns {HTMLElement}
 */
export function bodyTools(getGame, files) {
  const N = files.needs, B = files.body;
  const need = el('select', { 'aria-label': 'Need' },
    ...N.order.filter((id) => id !== 'pain' && id !== 'sickness').map((id) => el('option', { value: id }, N.needs[id].name)),
    el('option', { value: 'condition' }, 'Condition'), el('option', { value: 'blood' }, 'Blood'));
  const val = num(75, 'Value');
  const part = el('select', { 'aria-label': 'Body part' }, ...B.parts.map((p) => el('option', { value: p.id }, p.name)));
  const type = el('select', { 'aria-label': 'Wound' }, ...Object.keys(B.wounds).map((t) => el('option', { value: t }, B.wounds[t].name)));
  const hours = num(8, 'Hours');
  const age = num(48, 'Hours to age food');
  const run = (fn) => () => { const game = getGame(); if (game && !game.sim.player.dead) fn(game.sim, game); };
  return el('div', {},
    el('div', { class: 'dbg-sub' }, 'Body'),
    el('div', { class: 'dbg-row' }, need, val, el('button', { class: 'btn btn-small', onclick: run((sim) => {
      const v = Math.max(0, Math.min(100, Number(val.value) || 0));
      if (need.value === 'condition') setCondition(sim, v);
      else if (need.value === 'blood') setCondition(sim, sim.player.condition, v);
      else { sim.player.needs[need.value] = v; updateStages(sim); }
    }) }, 'Set')),
    el('div', { class: 'dbg-row' }, part, type, el('button', { class: 'btn btn-small', onclick: run((sim) => addWound(sim, part.value, type.value, { cause: 'zombies' })) }, 'Add wound')),
    el('div', { class: 'dbg-row' },
      el('button', { class: 'btn btn-small', onclick: run((sim) => { startInfection(sim, 'zombie'); say(sim, 'zombie infection started.'); }) }, 'Zombie infection'),
      el('button', { class: 'btn btn-small', onclick: run((sim) => { startInfection(sim, 'bacterial'); say(sim, 'bacterial infection started.'); }) }, 'Bacterial'),
      el('button', { class: 'btn btn-small', onclick: run((sim) => catchStomachBug(sim, 'food')) }, 'Food sickness')),
    el('div', { class: 'dbg-row' }, hours, el('button', { class: 'btn btn-small', onclick: run((sim, game) => { skipHours(game, Number(hours.value) || 0); say(sim, 'skipped ' + hours.value + ' hours.'); }) }, 'Skip hours'),
      age, el('button', { class: 'btn btn-small', onclick: run((sim) => {
        let n = 0;
        for (const it of sim.player.inv) if (itemDef(sim.data, it.id).spoil) { ageItem(it, Number(age.value) || 0); n++; }
        say(sim, 'aged ' + n + ' carried food by ' + age.value + ' hours.');
      }) }, 'Age food')));
}
