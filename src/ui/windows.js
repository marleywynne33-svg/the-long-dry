/**
 * Draggable windows. Each window has an ID; its position is remembered in settings so it opens
 * where the player left it. Esc closes the top window. Windows stay inside the screen.
 */
import { el } from './dom.js';

export class WindowManager {
  /**
   * @param {HTMLElement} root
   * @param {any} settings live settings object (windows positions are stored in settings.windows)
   * @param {() => void} save persist settings
   */
  constructor(root, settings, save) {
    this.root = root;
    this.settings = settings;
    this.save = save;
    /** @type {Map<string, HTMLElement>} */
    this.open = new Map();
    this.z = 10;
    window.addEventListener('resize', () => { for (const w of this.open.values()) this.keepInside(w); });
  }

  /**
   * Open (or bring to front) a window.
   * @param {string} id
   * @param {string} title
   * @param {HTMLElement} body
   * @param {{width?: number, onClose?: () => void, at?: {x:number, y:number}, gameKeys?: boolean}} [opts]
   *   at: where it first opens (until the player moves it); gameKeys: the game keeps Tab and Enter
   * @returns {HTMLElement}
   */
  show(id, title, body, opts = {}) {
    let w = this.open.get(id);
    if (w) { this.front(w); return w; }
    const close = el('button', { class: 'win-close', 'aria-label': 'Close ' + title, title: 'Close (Esc)', onclick: () => this.close(id) }, '×');
    const bar = el('div', { class: 'win-bar' }, el('span', { class: 'win-title' }, title), close);
    w = el('div', { class: 'window', role: 'dialog', 'aria-label': title, 'data-id': id }, bar, el('div', { class: 'win-body' }, body));
    if (opts.width) w.style.width = opts.width + 'px';
    w._onClose = opts.onClose;
    w._gameKeys = !!opts.gameKeys;
    this.root.appendChild(w);
    const saved = this.settings.windows[id];
    const r = w.getBoundingClientRect();
    const x = saved ? saved.x : opts.at ? opts.at.x : (window.innerWidth - r.width) / 2;
    const y = saved ? saved.y : opts.at ? opts.at.y : Math.max(20, (window.innerHeight - r.height) / 2 - 40);
    this.place(w, x, y);
    this.front(w);
    this.drag(w, bar, id);
    w.addEventListener('mousedown', () => this.front(w));
    this.open.set(id, w);
    return w;
  }

  /**
   * Bring a window to the front.
   * @param {HTMLElement} w
   * @returns {void}
   */
  front(w) { w.style.zIndex = String(++this.z); }

  /**
   * Move a window to a CSS px position, kept on screen.
   * @param {any} w window element
   * @param {number} x
   * @param {number} y
   * @returns {void}
   */
  place(w, x, y) {
    w._x = x; w._y = y;
    this.keepInside(w);
  }

  /**
   * Pull a window back inside the browser window (after a resize or a drag off the edge).
   * Its title bar always stays reachable.
   * @param {any} w window element
   * @returns {void}
   */
  keepInside(w) {
    const r = w.getBoundingClientRect();
    const scale = r.width / (w.offsetWidth || r.width || 1);
    const W = r.width || w.offsetWidth * scale, H = r.height || w.offsetHeight * scale;
    w._x = Math.max(0, Math.min(window.innerWidth - Math.min(W, window.innerWidth), w._x));
    w._y = Math.max(0, Math.min(window.innerHeight - Math.min(H, 60), w._y));
    w.style.left = Math.round(w._x) + 'px';
    w.style.top = Math.round(w._y) + 'px';
  }

  /**
   * Let a window be dragged by its title bar; the position is saved under its id.
   * @param {any} w window element
   * @param {HTMLElement} bar title bar
   * @param {string} id
   * @returns {void}
   */
  drag(w, bar, id) {
    let sx = 0, sy = 0, ox = 0, oy = 0, active = false;
    bar.addEventListener('pointerdown', (e) => {
      if (e.target instanceof HTMLButtonElement) return;
      active = true; sx = e.clientX; sy = e.clientY; ox = w._x; oy = w._y;
      bar.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    bar.addEventListener('pointermove', (e) => {
      if (!active) return;
      this.place(w, ox + e.clientX - sx, oy + e.clientY - sy);
    });
    const end = () => {
      if (!active) return;
      active = false;
      this.settings.windows[id] = { x: Math.round(w._x), y: Math.round(w._y) };
      this.save();
    };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }

  /**
   * Close a window by ID.
   * @param {string} id
   * @returns {void}
   */
  close(id) {
    const w = this.open.get(id);
    if (!w) return;
    this.open.delete(id);
    w.remove();
    if (w._onClose) w._onClose();
  }

  /** Close the window on top. Returns true if one was closed. */
  closeTop() {
    let top = null, z = -1;
    for (const [id, w] of this.open) { const wz = Number(w.style.zIndex); if (wz > z) { z = wz; top = id; } }
    if (top === null) return false;
    this.close(top);
    return true;
  }

  /** Close everything. */
  closeAll() { for (const id of [...this.open.keys()]) this.close(id); }

  /**
   * Is any window open that wants Tab and Enter for its buttons? (The inventory leaves them to the game.)
   * @returns {boolean}
   */
  any() { for (const w of this.open.values()) if (!(/** @type {any} */ (w))._gameKeys) return true; return false; }
}
