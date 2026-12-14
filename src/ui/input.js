/**
 * Keyboard and mouse. Keys are read by physical position (event.code), so WASD works on any layout.
 * Chrome traps handled here: Ctrl/Meta/Alt combinations (including Ctrl+wheel) and F5 are never
 * captured; Space and arrows do not scroll; Tab moves focus only while a menu or window is open;
 * the context menu is suppressed over the game; Space never clicks a focused button; checkboxes and
 * sliders hand the keyboard back to the game; Esc always reaches the game.
 */

/**
 * @typedef {Object} InputState
 * @property {number} moveX  -1..1 screen right
 * @property {number} moveY  -1..1 screen down
 * @property {boolean} run
 * @property {{x:number, y:number}|null} mouse  CSS px over the canvas, or null if outside
 */

/**
 * Is this element a place to type text (where game keys must not fire)?
 * @param {Element|null} el
 * @returns {boolean}
 */
function isTextField(el) {
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return el instanceof HTMLInputElement && TEXT_TYPES.has(el.type);
}

/**
 * Is this element a checkbox, slider, list or similar control?
 * @param {Element|null} el
 * @returns {boolean}
 */
function isControl(el) {
  return el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && !TEXT_TYPES.has(el.type));
}

const TEXT_TYPES = new Set(['text', 'search', 'email', 'number', 'password', 'url', 'tel']);
const SWALLOW = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backquote', 'F6', 'F9']);

export class Input {
  /**
   * @param {HTMLElement} target the game canvas
   * @param {Object<string, string[]>} bindings action -> event.code list (data/controls.json)
   */
  constructor(target, bindings) {
    this.target = target;
    this.bindings = bindings;
    /** @type {Map<string, string>} code -> action */
    this.codeToAction = new Map();
    for (const [action, codes] of Object.entries(bindings)) for (const c of codes) this.codeToAction.set(c, action);
    this.held = new Set();
    /** @type {string[]} actions pressed since the last poll */
    this.pressed = [];
    this.mouse = null;
    this.wheel = 0;
    this.clicks = [];
    this.enabled = true;
    /** @type {(action: string) => boolean} return true if the UI used the key (e.g. closing a window) */
    this.onAction = () => false;
    /** @type {() => boolean} true while a menu or window is open, so Tab and Enter work its buttons */
    this.focusNav = () => false;
    /** @type {(x: number, y: number) => void} right-click on the game (CSS px) */
    this.onContext = () => {};
    this._listen();
  }

  _listen() {
    const t = this.target;
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'F5' || e.code === 'F11' || e.code === 'F12') return;
      const active = document.activeElement;
      if (isTextField(active)) {
        if (e.code !== 'Escape') return;
        /** @type {HTMLElement} */ (active).blur();
      } else if (isControl(active)) {
        // A ticked box, slider or list must not keep the keyboard: give it back to the game.
        if (e.code !== 'Tab' && e.code !== 'Enter') /** @type {HTMLElement} */ (active).blur();
      }
      // Tab and Enter move through and press buttons while a menu or window is open.
      if ((e.code === 'Tab' || e.code === 'Enter' || e.code === 'NumpadEnter') && this.focusNav()) return;
      const action = this.codeToAction.get(e.code);
      if (SWALLOW.has(e.code) || action) e.preventDefault();
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      if (!action) return;
      if (!e.repeat) {
        if (this.onAction(action)) return;
        if (this.enabled) this.pressed.push(action);
      }
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      if (SWALLOW.has(e.code)) e.preventDefault();
    });
    t.addEventListener('contextmenu', (e) => e.preventDefault());
    t.addEventListener('mousemove', (e) => { this.mouse = { x: e.offsetX, y: e.offsetY }; });
    t.addEventListener('mouseleave', () => { this.mouse = null; });
    t.addEventListener('mousedown', (e) => {
      t.focus({ preventScroll: true });
      if (e.button === 0 || e.button === 2) this.clicks.push({ x: e.offsetX, y: e.offsetY, button: e.button });
      this.mouse = { x: e.offsetX, y: e.offsetY };
      // Left click attacks toward the mouse (the UI can claim the click first, e.g. debug teleport).
      if (e.button === 0 && this.enabled && !this.onAction('attack')) this.pressed.push('attack');
      if (e.button === 2 && this.enabled) this.onContext(e.offsetX, e.offsetY);
    });
    t.addEventListener('wheel', (e) => {
      if (e.ctrlKey) return; // Ctrl+wheel and trackpad pinch stay with Chrome's page zoom.
      e.preventDefault();
      // Add up the real distance, so a trackpad glides instead of jumping a full step per event.
      const unit = e.deltaMode === 1 ? 1 / 3 : e.deltaMode === 2 ? 1 : 1 / 100;
      this.wheel += Math.max(-3, Math.min(3, e.deltaY * unit));
    }, { passive: false });
    document.addEventListener('click', (e) => {
      if (e.target instanceof HTMLButtonElement && e.detail > 0) e.target.blur();
    }, true);
    document.addEventListener('change', (e) => {
      if (isControl(/** @type {Element} */ (e.target))) /** @type {HTMLElement} */ (e.target).blur();
    }, true);
  }

  /** Forget every held key (focus lost, tab hidden, menu opened). */
  clear() {
    this.held.clear();
    this.pressed.length = 0;
    this.clicks.length = 0;
    this.wheel = 0;
  }

  /**
   * Is any key for an action held?
   * @param {string} action
   * @returns {boolean}
   */
  isHeld(action) {
    const codes = this.bindings[action];
    if (!codes) return false;
    for (const c of codes) if (this.held.has(c)) return true;
    return false;
  }

  /**
   * Movement axes in screen terms: x right, y down.
   * @returns {{x:number, y:number}}
   */
  moveAxes() {
    if (!this.enabled) return { x: 0, y: 0 };
    const x = (this.isHeld('moveRight') ? 1 : 0) - (this.isHeld('moveLeft') ? 1 : 0);
    const y = (this.isHeld('moveDown') ? 1 : 0) - (this.isHeld('moveUp') ? 1 : 0);
    return { x, y };
  }

  /**
   * Take the actions pressed since the last call.
   * @returns {string[]}
   */
  takePressed() {
    if (!this.pressed.length) return this.pressed;
    const out = this.pressed.slice();
    this.pressed.length = 0;
    return out;
  }

  /**
   * Take accumulated wheel notches (positive = zoom out).
   * @returns {number}
   */
  takeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }
}
