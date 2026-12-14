/**
 * The health window (H, or First aid on a medical item; reference 14). Left: you from the front,
 * eleven parts coloured by their worst wound (click one to see only its wounds). Right: a card per
 * wound with its state and treatment buttons (greyed ones say why when pointed at), the needs that
 * matter, medicine, and how you feel. The game does not pause and WASD still moves you.
 * Everything comes from systems/healthview.js; buttons send commands like any other menu.
 */
import { el, clear } from './dom.js';
import { healthReport } from '../systems/healthview.js';
import { needIconURL, STAGE_COLOURS } from '../render/needicons.js';

const NS = 'http://www.w3.org/2000/svg';
const TONES = { null: '#7b8c5a', hurt: '#d8b93a', broken: '#e0892e', bleeding: '#d1432f' };

/** The figure from the front: your left is on the right. [shape, attributes, mark centre before any rotation]. */
const FIGURE = {
  head: ['circle', { cx: 120, cy: 64, r: 34 }, [120, 64]],
  neck: ['rect', { x: 106, y: 94, width: 28, height: 40, rx: 6 }, [120, 114]],
  rightLeg: ['rect', { x: 84, y: 312, width: 34, height: 206, rx: 17 }, [101, 410]],
  leftLeg: ['rect', { x: 123, y: 312, width: 34, height: 206, rx: 17 }, [140, 410]],
  torso: ['rect', { x: 77, y: 126, width: 86, height: 200, rx: 40 }, [120, 220]],
  rightArm: ['rect', { x: 57, y: 138, width: 26, height: 150, rx: 13, transform: 'rotate(12 70 138)' }, [70, 213]],
  leftArm: ['rect', { x: 157, y: 138, width: 26, height: 150, rx: 13, transform: 'rotate(-12 170 138)' }, [170, 213]],
  rightHand: ['circle', { cx: 33, cy: 303, r: 17 }, [33, 303]],
  leftHand: ['circle', { cx: 207, cy: 303, r: 17 }, [207, 303]],
  rightFoot: ['ellipse', { cx: 96, cy: 541, rx: 23, ry: 13 }, [96, 541]],
  leftFoot: ['ellipse', { cx: 146, cy: 541, rx: 23, ry: 13 }, [146, 541]],
};

function svg(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

export class HealthWindow {
  /**
   * @param {import('./windows.js').WindowManager} windows
   * @param {any} files data files
   * @param {() => any} getGame
   */
  constructor(windows, files, getGame) {
    this.windows = windows;
    this.files = files;
    this.getGame = getGame;
    /** @type {HTMLElement|null} */
    this.body = null;
    this.key = '';
    /** The part picked on the figure, or null for every wound. */
    this.sel = null;
    this.frame = 0;
  }

  /** @returns {boolean} */
  get isOpen() { return !!this.body; }

  /**
   * Open or close it.
   * @returns {void}
   */
  toggle() { if (this.body) this.windows.close('health'); else this.open(); }

  /**
   * Open it (or bring it to the front).
   * @returns {void}
   */
  open() {
    if (this.body) { this.windows.show('health', '', this.body); return; }
    const H = this.files.text.health;
    this.body = el('div', { class: 'health' });
    this.key = '';
    this.render();
    this.windows.show('health', H.title, this.body, {
      width: Math.min(1200, window.innerWidth - 40), gameKeys: true,
      onClose: () => { this.body = null; this.sel = null; },
    });
  }

  /**
   * Close it.
   * @returns {void}
   */
  close() { this.windows.close('health'); }

  /**
   * Every frame: refresh a few times a second, rebuilding only if something shown has changed.
   * @returns {void}
   */
  update() {
    if (!this.body || ++this.frame % 6) return;
    this.render();
  }

  /** Build the window from the report. */
  render() {
    const game = this.getGame();
    if (!game || !this.body) return;
    const r = healthReport(game.sim);
    const key = JSON.stringify(r) + '|' + this.sel;
    if (key === this.key) return;
    this.key = key;
    const H = this.files.text.health;
    clear(this.body);
    const left = el('div', { class: 'health-left' }, this.figure(r),
      el('div', { class: 'small health-front' }, H.front),
      el('div', { class: 'health-overall cond-' + r.overall.index }, H.overall.replace('{word}', r.overall.word)));
    const right = el('div', { class: 'health-right' });
    const list = this.sel ? r.wounds.filter((w) => w.part === this.sel) : r.wounds;
    const cards = el('div', { class: 'wound-list' });
    if (!list.length) cards.appendChild(el('div', { class: 'wound-card none' }, this.sel ? r.parts[this.sel].name + ': ' + H.noWounds.toLowerCase() : H.noWounds));
    const hint = el('div', { class: 'small health-hint' }, H.hint);
    for (const w of list) cards.appendChild(this.woundCard(w, hint));
    right.appendChild(cards);
    if (r.wounds.some((w) => w.buttons.some((b) => !b.ok)) || r.medicine.some((b) => !b.ok)) right.appendChild(hint);
    if (r.needs.length) {
      const row = el('div', { class: 'health-needs' });
      for (const n of r.needs) {
        row.appendChild(el('div', { class: 'need-card mini stage-' + n.stage },
          el('img', { class: 'need-icon', alt: '', src: needIconURL(n.icon, n.stage) }),
          el('div', { class: 'need-text' }, el('div', { class: 'need-name' }, n.name), el('div', { class: 'need-stage', style: { color: STAGE_COLOURS[n.stage - 1] } }, n.stageName))));
      }
      right.appendChild(row);
    }
    const med = el('div', { class: 'health-medicine' }, el('span', { class: 'small' }, H.medicine));
    for (const b of r.medicine) med.appendChild(this.button(b, null, hint));
    right.appendChild(med);
    right.appendChild(el('div', { class: 'health-feel' }, el('div', { class: 'feel-title' }, H.feel), ...r.feel.map((s) => el('p', {}, s))));
    this.body.appendChild(left);
    this.body.appendChild(right);
  }

  /** You from the front, each part clickable and coloured by its worst wound. */
  figure(r) {
    const s = svg('svg', { viewBox: '0 0 240 570', class: 'health-figure', role: 'img', 'aria-label': this.files.text.health.front });
    for (const [id, [shape, attrs, mark]] of Object.entries(FIGURE)) {
      const part = r.parts[id];
      const g = svg('g', { class: 'body-part' + (this.sel === id ? ' sel' : ''), 'data-part': id, tabindex: 0 });
      const t = svg('title', {});
      t.textContent = part.name + (part.count ? ' (' + part.count + ')' : '');
      g.appendChild(t);
      g.appendChild(svg(shape, { ...attrs, fill: TONES[part.tone] }));
      if (part.tone === 'bleeding' || part.tone === 'broken') {
        const [x, y] = mark;
        g.appendChild(svg('path', { d: `M${x - 3} ${y - 14} l8 22 M${x + 5} ${y - 18} l8 22`, stroke: '#6e1d14', 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none', transform: attrs.transform || '' }));
      }
      g.addEventListener('click', () => { this.sel = this.sel === id ? null : id; this.key = ''; this.render(); });
      s.appendChild(g);
    }
    return s;
  }

  /** One wound's card: where and what, its state, its buttons. */
  woundCard(w, hint) {
    const card = el('div', { class: 'wound-card tone-' + w.tone, 'data-wound': w.id },
      el('div', { class: 'wound-title' }, w.partName, el('span', { class: 'wound-dot' }, ' · '), w.typeName),
      el('div', { class: 'wound-states' }, w.states.join('  ·  ')));
    const row = el('div', { class: 'wound-buttons' });
    for (const b of w.buttons) row.appendChild(this.button(b, w.id, hint));
    card.appendChild(row);
    return card;
  }

  /** A treatment button: sends the command, or (greyed) says why when pointed at. */
  button(b, wound, hint) {
    const H = this.files.text.health;
    const btn = el('button', { class: 'btn treat' + (b.ok ? '' : ' greyed'), 'aria-disabled': b.ok ? null : 'true', title: b.ok ? null : b.why, 'data-how': b.how }, b.label);
    btn.addEventListener('click', () => {
      btn.blur();
      const game = this.getGame();
      if (!b.ok || !game) return;
      game.command(wound ? { do: 'treat', how: b.how, wound } : { do: 'treat', how: b.how });
    });
    if (!b.ok) {
      btn.addEventListener('mouseenter', () => { hint.textContent = b.why; hint.classList.add('why'); });
      btn.addEventListener('mouseleave', () => { hint.textContent = H.hint; hint.classList.remove('why'); });
    }
    return btn;
  }
}
