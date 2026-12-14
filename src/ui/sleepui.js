/**
 * The sleeping screen (reference 16): while you sleep the world is darkened and the HUD stands back;
 * a small panel shows the day and time, the speed, how rested you are getting, and Wake up (Esc).
 * The log stays, so you can see what you fell asleep to and why you woke.
 */
import { el } from './dom.js';
import { dayNumber, formatClock } from '../core/time.js';
import { sleepProgress } from '../systems/sleep.js';

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export class SleepPanel {
  /**
   * @param {HTMLElement} hudRoot the HUD's root (gets the class "asleep" while you sleep)
   * @param {any} files data files
   * @param {() => void} onWake
   */
  constructor(hudRoot, files, onWake) {
    const S = files.text.sleep;
    this.files = files;
    this.hudRoot = hudRoot;
    this.time = el('div', { class: 'sleep-time' });
    this.sub = el('div', { class: 'sleep-sub' });
    this.fill = el('div', { class: 'sleep-fill' });
    const wakeBtn = el('button', { class: 'btn treat sleep-wake', onclick: (e) => { e.currentTarget.blur(); onWake(); } }, S.wakeUp);
    const close = el('button', { class: 'win-close', 'aria-label': S.wakeUp, title: S.wakeUp, onclick: (e) => { e.currentTarget.blur(); onWake(); } }, '×');
    this.root = el('div', { class: 'sleep-panel', role: 'dialog', 'aria-label': S.title, hidden: true },
      el('div', { class: 'win-bar' }, el('span', { class: 'win-title' }, S.title), close),
      el('div', { class: 'sleep-body' }, this.time, this.sub, el('div', { class: 'sleep-bar' }, this.fill), wakeBtn));
    hudRoot.appendChild(this.root);
  }

  /**
   * Show or hide, and refresh while asleep.
   * @param {any} sim
   * @returns {void}
   */
  update(sim) {
    const asleep = !!sim.player.sleep && !sim.player.dead;
    if (this.root.hidden === asleep) this.root.hidden = !asleep;
    this.hudRoot.classList.toggle('asleep', asleep);
    if (!asleep) return;
    const T = this.files.time, S = this.files.text.sleep, c = sim.clock;
    setText(this.time, 'Day ' + dayNumber(c) + '  ·  ' + formatClock(c));
    const x = c.speedIndex === 0 ? T.speedLabels[0] : T.speeds[c.speedIndex] + 'x';
    setText(this.sub, x + '  ·  ' + S.falling);
    this.fill.style.width = Math.round(sleepProgress(sim) * 100) + '%';
  }
}
