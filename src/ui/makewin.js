/**
 * The Make and build window (B, reference 27): tabs for Craft, Build and Barricade. Left, a list with what is ready and what is
 * short; right, the one picked: what it is, the materials with what you have, the tool, the skill, the time and the noise, and a
 * button. Everything shown is worked out in systems/makeview.js; the buttons send commands like any other menu.
 */
import { el, clear } from './dom.js';
import { craftEntries, barricadeEntries } from '../systems/makeview.js';
import { buildEntries } from '../systems/buildview.js';

const TABS = [['craft', 'Craft'], ['build', 'Build'], ['barricade', 'Barricade']];
const LISTS = { craft: 'RECIPES', build: 'STRUCTURES', barricade: 'PIECES' };

export class MakeWindow {
  /**
   * @param {import('./windows.js').WindowManager} windows
   * @param {any} files
   * @param {() => any} getGame
   * @param {(entry: any) => void} onBuild called when a structure's Place it button is pressed
   */
  constructor(windows, files, getGame, onBuild) {
    this.windows = windows; this.files = files; this.getGame = getGame; this.onBuild = onBuild;
    /** @type {HTMLElement|null} */
    this.body = null;
    this.tab = 'craft';
    this.sel = { craft: null, build: null, barricade: null };
    this.key = '';
    this.frame = 0;
  }

  /** @returns {boolean} */
  get isOpen() { return !!this.body; }

  /** Open or close it (B). @returns {void} */
  toggle() { if (this.body) this.windows.close('make'); else this.open(); }

  /**
   * Open it (on a tab, if asked), or bring it to the front.
   * @param {string} [tab]
   * @returns {void}
   */
  open(tab) {
    if (tab) this.tab = tab;
    if (this.body) { this.windows.show('make', '', this.body); this.key = ''; this.render(); return; }
    this.body = el('div', { class: 'make' });
    this.key = '';
    this.render();
    this.windows.show('make', 'Make and build (B)', this.body, { width: Math.min(1140, window.innerWidth - 40), at: { x: Math.max(10, (window.innerWidth - Math.min(1140, window.innerWidth - 40)) / 2), y: Math.max(10, Math.min(60, window.innerHeight - 660)) }, gameKeys: true, onClose: () => { this.body = null; } });
  }

  /** Close it. @returns {void} */
  close() { this.windows.close('make'); }

  /** Every frame: refresh a few times a second. @returns {void} */
  update() { if (this.body && ++this.frame % 8 === 0) this.render(); }

  /** The entries for the tab being shown. */
  entries() {
    const sim = this.getGame().sim;
    return this.tab === 'craft' ? craftEntries(sim) : this.tab === 'build' ? buildEntries(sim) : barricadeEntries(sim);
  }

  /** Build the window. */
  render() {
    const game = this.getGame();
    if (!game || !this.body) return;
    const list = this.entries();
    let sel = list.find((e) => e.id === this.sel[this.tab]) || list[0] || null;
    const key = JSON.stringify([this.tab, sel && sel.id, list.map((e) => [e.id, e.state]), sel && [sel.materials, sel.tools, sel.skill, sel.seconds, sel.button && sel.button.ok]]);
    if (key === this.key) return;
    this.key = key;
    clear(this.body);
    const M = this.files.text.make;
    const tabs = el('div', { class: 'make-tabs', role: 'tablist' }, ...TABS.map(([id, label]) => el('button', { class: 'make-tab' + (id === this.tab ? ' on' : ''), role: 'tab', onclick: () => { this.tab = id; this.key = ''; this.render(); } }, label)));
    const left = el('div', { class: 'make-list' }, el('div', { class: 'make-head' }, LISTS[this.tab]),
      ...list.map((e) => el('button', { class: 'make-row' + (sel && e.id === sel.id ? ' on' : ''), onclick: () => { this.sel[this.tab] = e.id; this.key = ''; this.render(); } }, el('span', {}, e.name), el('span', { class: 'make-state' + (e.ok ? ' ok' : '') }, e.state))));
    if (!list.length) left.appendChild(el('div', { class: 'make-empty' }, this.files.text.make.nothingHere));
    const right = el('div', { class: 'make-detail' });
    if (sel) {
      right.append(el('h3', { class: 'make-title' }, sel.name), el('p', { class: 'make-about' }, sel.about));
      const rows = (head, items) => { if (items.length) right.append(el('div', { class: 'make-head' }, head), ...items); };
      rows(M.headMaterials, sel.materials.map((m) => el('div', { class: 'make-line' }, el('span', {}, m.name), el('span', { class: m.have >= m.need ? 'ok' : 'short' }, m.have + ' of ' + m.need))));
      rows(M.headTools, sel.tools.map((t) => el('div', { class: 'make-line' }, el('span', {}, t.name), el('span', { class: t.ok ? 'ok' : 'short' }, t.where))));
      const sk = [];
      if (sel.skill) sk.push(el('div', { class: 'make-line' }, el('span', {}, sel.skill.name + (sel.skill.need ? ' ' + sel.skill.need : '')), el('span', { class: sel.skill.have >= sel.skill.need ? 'ok' : 'short' }, M.youHave.replace('{n}', String(sel.skill.have)))));
      sk.push(el('div', { class: 'make-line' }, el('span', {}, M.time), el('span', {}, M.gameMinutes.replace('{n}', String(Math.round(sel.seconds * 10) / 10)))));
      sk.push(el('div', { class: 'make-line' }, el('span', {}, M.noiseWorking), el('span', { class: sel.noise > 0 ? 'loud' : 'ok' }, sel.noise > 0 ? M.metres.replace('{n}', String(sel.noise)) : M.none)));
      rows(M.headSkill, sk);
      const b = sel.button;
      const go = el('button', { class: 'btn make-go', onclick: () => { if (this.tab === 'build') this.onBuild(sel); else if (b.cmd) game.command(b.cmd); } }, b.label);
      if (!b.ok) go.disabled = true;
      right.append(el('div', { class: 'make-actions' }, go, el('span', { class: 'make-hint' }, b.ok ? (this.tab === 'build' ? M.hintBuild : '') : this.files.text.inventory.why[b.why] || '')));
    }
    this.body.append(tabs, el('div', { class: 'make-body' }, left, right));
  }
}
