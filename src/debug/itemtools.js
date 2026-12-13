/**
 * Debug tools for items (Milestone 3): spawn any item at your feet, show what every nearby container
 * holds (without searching it), refill every container (forget what was searched), and a report of
 * loot totals across 1000 seeds at any scarcity.
 */
import { el } from '../ui/dom.js';
import { makeItem } from '../entities/items.js';
import { putOnFloor } from '../systems/containers.js';
import { rollLoot } from '../systems/loot.js';
import { lootTotals, lootReportText } from './lootreport.js';

const HW = 32, HH = 16, ZP = 32;

/**
 * The item tools section of the debug panel.
 * @param {() => any} getGame
 * @param {any} flags overlay toggles (adds flags.loot)
 * @param {(title: string, text: string) => void} showText opens a window with a report
 * @returns {HTMLElement}
 */
export function itemTools(getGame, flags, showText) {
  const pick = el('select', { 'aria-label': 'Item to spawn' });
  const qty = el('input', { type: 'number', min: '1', max: '100', value: '1', 'aria-label': 'How many', style: { width: '56px' } });
  const level = el('select', { 'aria-label': 'Scarcity for the report' }, ...['normal', 'plentiful', 'scarce'].map((l) => el('option', { value: l }, l)));
  const loot = el('input', { type: 'checkbox' });
  loot.addEventListener('change', () => { flags.loot = loot.checked; });
  let filled = false;
  const fill = (game) => {
    if (filled || !game) return;
    filled = true;
    for (const c of game.data.files.items.categories) {
      const grp = el('optgroup', { label: c.name });
      for (const it of game.data.files.items.items) if (it.category === c.id) grp.appendChild(el('option', { value: it.id }, it.name));
      pick.appendChild(grp);
    }
  };
  pick.addEventListener('focus', () => fill(getGame()));
  return el('div', {},
    el('div', { class: 'dbg-sub' }, 'Items'),
    el('div', { class: 'dbg-row' }, pick, qty, el('button', { class: 'btn btn-small', onclick: () => {
      const game = getGame(); fill(game);
      if (!game || !pick.value) return;
      const sim = game.sim, p = sim.player;
      let n = Math.max(1, Math.min(100, Number(qty.value) || 1));
      while (n > 0) {
        const it = makeItem(sim, pick.value, { qty: n });
        n -= it.qty;
        putOnFloor(sim, it, p.x + Math.cos(p.facing) * 0.45, p.y + Math.sin(p.facing) * 0.45);
      }
    } }, 'Spawn')),
    el('label', { class: 'dbg-check' }, loot, ' Show what containers hold'),
    el('div', { class: 'dbg-row' },
      el('button', { class: 'btn btn-small', onclick: () => {
        const game = getGame(); if (!game) return;
        for (const c of game.sim.containers.values()) { if (c.kind === 'body') continue; c.items = []; c.rolled = false; c.searched = false; }
        game.sim.bus.emit('message', { text: 'Debug: every container is full again and unsearched.', tone: 'info' });
      } }, 'Refill containers'),
      level,
      el('button', { class: 'btn btn-small', onclick: () => {
        const game = getGame(); if (!game) return;
        const t0 = performance.now();
        const r = lootTotals(game.sim, 1000, level.value);
        showText('Loot report', lootReportText(r) + '\n\n(' + Math.round(performance.now() - t0) + ' ms)');
      } }, 'Loot report (1000 seeds)')));
}

const previews = new Map();

/**
 * Overlay: what each container within 12 m holds (searched ones as they are now; the others as they
 * would be on first search).
 * @param {CanvasRenderingContext2D} ctx world px
 * @param {any} sim
 * @param {number} px
 * @param {number} py
 * @param {number} zoom
 * @returns {void}
 */
export function drawLootLabels(ctx, sim, px, py, zoom) {
  ctx.save();
  ctx.font = Math.round(11 / Math.max(0.6, zoom)) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const c of sim.containers.values()) {
    if (Math.abs(c.x - px) > 12 || Math.abs(c.y - py) > 12) continue;
    let items = c.items;
    if (!c.rolled) {
      const key = sim.seedText + ':' + (sim.opts.loot || '') + ':' + c.id;
      if (!previews.has(key)) { const keep = sim.nextUid; previews.set(key, rollLoot(sim, c)); sim.nextUid = keep; }
      items = previews.get(key);
    }
    const text = (c.searched ? '✓ ' : '') + (items.length ? items.map((i) => i.id.replace(/_/g, ' ') + (i.qty > 1 ? ' ×' + i.qty : '')).join(', ') : 'empty');
    const u = (c.x - c.y) * HW, v = (c.x + c.y) * HH - 1.6 * ZP;
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = 'rgba(20, 18, 14, 0.8)';
    ctx.fillRect(u - w / 2, v - 11 / Math.max(0.6, zoom), w, 15 / Math.max(0.6, zoom));
    ctx.fillStyle = c.searched ? '#b9e08a' : '#f0e2b8';
    ctx.fillText(text, u, v);
  }
  ctx.restore();
}
