/**
 * Debug tools for the town (Milestone 5): reveal the whole map, count zombies by district (and how many
 * are dormant), and write a damaged copy of the current slot so the backup path can be tried by hand.
 */
import { el } from '../ui/dom.js';
import { revealAll } from '../systems/explore.js';

/**
 * A text report of where the zombies are.
 * @param {any} sim
 * @returns {string}
 */
export function zombieReport(sim) {
  const rows = new Map();
  for (const z of sim.zombies) {
    const r = rows.get(z.district || 'elsewhere') || { n: 0, dead: 0, dormant: 0 };
    r.n++; if (z.state === 'dead') r.dead++; else if (z.dormant) r.dormant++;
    rows.set(z.district || 'elsewhere', r);
  }
  const lines = ['district        total  dead  dormant'];
  for (const [id, r] of rows) lines.push(id.padEnd(15) + String(r.n).padStart(5) + String(r.dead).padStart(6) + String(r.dormant).padStart(9));
  const live = sim.zombies.filter((z) => z.state !== 'dead');
  lines.push('', 'alive ' + live.length + ', simulated in full ' + live.filter((z) => !z.dormant).length + ', dormant ' + live.filter((z) => z.dormant).length);
  return lines.join('\n');
}

/**
 * The panel section.
 * @param {() => any} getGame
 * @param {() => any} getSaves the SaveManager
 * @param {(title:string, text:string) => void} showText
 * @returns {HTMLElement}
 */
export function worldTools(getGame, getSaves, showText) {
  const g = getGame;
  return el('div', {},
    el('div', { class: 'dbg-sub' }, 'The town'),
    el('div', { class: 'dbg-row' },
      el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) revealAll(game.sim); } }, 'Reveal map'),
      el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) showText('Zombies by district', zombieReport(game.sim)); } }, 'Zombies by district')),
    el('div', { class: 'dbg-row' },
      el('button', { class: 'btn btn-small', title: 'Damages the newest save in this game\'s slot, so loading it falls back to the backup', onclick: async () => {
        const game = g(), saves = getSaves();
        if (!game || !saves || game.slot == null) { showText('Damage save', 'This game is not kept in a slot.'); return; }
        try { await saves.damage(game.slot); showText('Damage save', 'The newest save in slot ' + game.slot + ' is now damaged. Load it to see the backup used.'); } catch (e) { showText('Damage save', String(e && e.message)); }
      } }, 'Force a damaged save')));
}
