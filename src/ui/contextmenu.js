/**
 * The right-click menu (reference 10): a title and a list of actions. Actions that cannot be done
 * now are greyed with the reason underneath. Clicking elsewhere, Esc or picking an action closes it.
 * It never takes the keyboard from the game (WASD still walks).
 */
import { el } from './dom.js';

export class ContextMenu {
  /**
   * @param {HTMLElement} root
   * @param {(choice: any) => void} onPick
   * @param {string} cancelLabel
   */
  constructor(root, onPick, cancelLabel) {
    this.root = root;
    this.onPick = onPick;
    this.cancelLabel = cancelLabel;
    /** @type {HTMLElement|null} */
    this.node = null;
    this.target = null;
    /** Set when a mousedown on the game only closed the menu (so it must not also attack). */
    this.swallowNext = false;
    this._away = (e) => {
      if (!this.node || this.node.contains(/** @type {Node} */ (e.target))) return;
      if (e.target instanceof HTMLCanvasElement && e.button === 0) this.swallowNext = true;
      this.close();
    };
    window.addEventListener('mousedown', this._away, true);
  }

  /** Is the menu showing? */
  get isOpen() { return !!this.node; }

  /**
   * Show the menu at a screen point.
   * @param {number} x CSS px
   * @param {number} y CSS px
   * @param {string} title
   * @param {any[]} options from systems/choices.js
   * @param {any} [target] what it was opened on (kept so the caller can check reach)
   * @returns {void}
   */
  open(x, y, title, options, target) {
    this.close();
    this.target = target || null;
    const list = el('div', { class: 'ctx-list', role: 'menu' });
    for (const o of options) {
      const b = el('button', { class: 'ctx-item' + (o.ok ? '' : ' off'), role: 'menuitem', 'aria-disabled': o.ok ? null : 'true', title: o.ok ? null : o.why },
        el('span', { class: 'ctx-label' }, o.label), o.ok ? null : el('span', { class: 'ctx-why' }, o.why || ''));
      b.addEventListener('mousedown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.preventDefault(); if (!o.ok) return; this.close(); this.onPick(o); });
      list.appendChild(b);
    }
    const cancel = el('button', { class: 'ctx-item ctx-cancel', role: 'menuitem' }, el('span', { class: 'ctx-label' }, this.cancelLabel));
    cancel.addEventListener('click', () => this.close());
    list.appendChild(cancel);
    this.node = el('div', { class: 'ctx-menu panel' }, el('div', { class: 'ctx-title' }, title), list);
    this.node.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.appendChild(this.node);
    const r = this.node.getBoundingClientRect();
    const left = Math.max(4, Math.min(window.innerWidth - r.width - 4, x + 6));
    const top = Math.max(4, Math.min(window.innerHeight - r.height - 4, y - 8));
    this.node.style.left = Math.round(left) + 'px';
    this.node.style.top = Math.round(top) + 'px';
  }

  /** Close the menu if it is open. Returns true if it was. */
  close() {
    if (!this.node) return false;
    this.node.remove();
    this.node = null;
    this.target = null;
    return true;
  }
}
