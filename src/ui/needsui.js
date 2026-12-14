/**
 * The need cards top right (references 13 and 15): one card for each need at stage 1 or worse,
 * worst first, each with its icon (shape, colour and dots), its name and its stage in words.
 * Hovering a card says what causes it and what cures it. Rebuilt only when a stage changes.
 */
import { el, clear } from './dom.js';
import { needIconURL, STAGE_COLOURS } from '../render/needicons.js';

export class NeedCards {
  /**
   * @param {HTMLElement} parent the HUD
   * @param {any} files data files
   */
  constructor(parent, files) {
    this.files = files;
    this.root = el('div', { class: 'hud-needs', 'aria-live': 'polite' });
    this.tip = el('div', { class: 'need-tip panel', hidden: true });
    parent.appendChild(this.root);
    parent.appendChild(this.tip);
    this.key = '';
  }

  /**
   * Show the needs that matter now.
   * @param {any} sim
   * @returns {void}
   */
  update(sim) {
    const p = sim.player, N = this.files.needs;
    if (!p.needStage) return;
    const list = N.order.filter((id) => p.needStage[id] > 0).sort((a, b) => p.needStage[b] - p.needStage[a] || N.order.indexOf(a) - N.order.indexOf(b));
    const key = p.dead ? '' : list.map((id) => id + p.needStage[id]).join(',');
    if (key === this.key) return;
    this.key = key;
    clear(this.root);
    // A removed card never gets its mouseleave: hide the tooltip with it.
    this.tip.hidden = true;
    if (p.dead) return;
    for (const id of list) {
      const n = N.needs[id], s = p.needStage[id];
      const card = el('div', { class: 'need-card panel stage-' + s, 'data-need': id },
        el('img', { class: 'need-icon', alt: '', src: needIconURL(n.icon, s) }),
        el('div', { class: 'need-text' }, el('div', { class: 'need-name' }, n.name), el('div', { class: 'need-stage', style: { color: STAGE_COLOURS[s - 1] } }, n.names[s - 1])));
      card.addEventListener('mouseenter', () => this.showTip(card, n));
      card.addEventListener('mouseleave', () => { this.tip.hidden = true; });
      this.root.appendChild(card);
    }
  }

  /** The cause-and-cure tooltip beside a card. */
  showTip(card, n) {
    clear(this.tip);
    this.tip.appendChild(el('div', { class: 'tip-title' }, n.name));
    this.tip.appendChild(el('div', { class: 'tip-about' }, n.cause));
    this.tip.appendChild(el('div', { class: 'tip-hint' }, n.cure));
    this.tip.hidden = false;
    const r = card.getBoundingClientRect();
    this.tip.style.top = Math.round(r.top) + 'px';
    this.tip.style.right = Math.round(window.innerWidth - r.left + 8) + 'px';
  }
}
