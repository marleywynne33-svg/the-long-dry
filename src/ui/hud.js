/**
 * Heads-up display: time and temperature top centre (with game speed), what is in hand and the
 * movement mode bottom left, a short message log bottom right, and an "E Open" hint over the
 * door the player is facing. Text is only rewritten when it changes.
 */
import { el } from './dom.js';
import { dayNumber, formatClock, airTemperature } from '../core/time.js';
import { worldToScreen } from '../render/camera.js';
import { doorCentre } from '../world/doorgeom.js';

const SPEED_TEXT = ['Paused', '1×', '5×', '20×'];
const SPEED_ICON = ['❚❚', '▶', '▶▶', '▶▶▶'];

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export class Hud {
  /**
   * @param {HTMLElement} root
   * @param {any} files data files (text, time)
   */
  constructor(root, files) {
    this.files = files;
    this.text = files.text;
    this.clockMain = el('div', { class: 'clock-main' });
    this.clockSub = el('div', { class: 'clock-sub' });
    this.speed = el('div', { class: 'clock-speed' });
    this.clock = el('div', { class: 'panel hud-clock' }, this.clockMain, this.clockSub, this.speed);
    this.pauseNote = el('div', { class: 'hud-pause', hidden: true });
    this.handsName = el('div', { class: 'hands-name' });
    this.handsMode = el('div', { class: 'hands-mode' });
    this.hands = el('div', { class: 'panel hud-hands' }, this.handsName, this.handsMode);
    this.logBox = el('div', { class: 'panel hud-log', 'aria-live': 'polite' });
    this.hint = el('div', { class: 'hud-hint', hidden: true }, el('span', { class: 'key' }, 'E'), el('span', { class: 'hint-text' }));
    this.fps = el('div', { class: 'hud-fps', hidden: true });
    this.root = el('div', { class: 'hud' }, this.clock, this.pauseNote, this.hands, this.logBox, this.hint, this.fps);
    root.appendChild(this.root);
    this.lines = [];
    this.flashUntil = 0;
    this.autoPaused = false;
    this.showFps = false;
  }

  /** Remove from the page. */
  destroy() { this.root.remove(); }

  /**
   * Add a line to the message log (newest at the bottom, last four kept).
   * @param {string} text
   * @param {string} [tone] info | warn | danger
   * @returns {void}
   */
  log(text, tone = 'info') {
    const last = this.lines[this.lines.length - 1];
    if (last && last.text === text && performance.now() - last.t < 1500) { last.t = performance.now(); last.node.classList.remove('old'); return; }
    const node = el('div', { class: 'log-line tone-' + tone }, text);
    this.logBox.appendChild(node);
    this.lines.push({ text, node, t: performance.now() });
    while (this.lines.length > 4) this.lines.shift().node.remove();
  }

  /** Briefly highlight the speed indicator (after Space or 1/2/3). */
  flashSpeed() { this.flashUntil = performance.now() + 900; }

  /**
   * Refresh from the game state. Called every frame.
   * @param {any} game
   * @returns {void}
   */
  update(game) {
    const sim = game.sim, c = sim.clock, t = this.files.time;
    setText(this.clockMain, 'Day ' + dayNumber(c) + '  ·  ' + formatClock(c));
    setText(this.clockSub, Math.round(airTemperature(c, t, sim.seed)) + ' °C  ·  ' + this.text.weather);
    const si = c.speedIndex;
    setText(this.speed, SPEED_ICON[si] + '  ' + SPEED_TEXT[si]);
    this.speed.classList.toggle('flash', performance.now() < this.flashUntil);
    this.speed.classList.toggle('paused', si === 0);
    const paused = si === 0;
    this.pauseNote.hidden = !paused;
    if (paused) setText(this.pauseNote, this.autoPaused ? this.text.messages.autoPaused + ' Press Space to carry on.' : 'Paused. Press Space to carry on.');
    else this.autoPaused = false;
    setText(this.handsName, this.text.hands);
    setText(this.handsMode, this.text.modes[sim.player.mode] || '');
    const now = performance.now();
    for (const l of this.lines) l.node.classList.toggle('old', now - l.t > 15000);
    // Door hint: placed above the door on screen.
    const f = sim.focus;
    if (f && f.door && !paused) {
      const d = f.door, cpos = doorCentre(d);
      const s = worldToScreen(game.renderer.camera, cpos.x, cpos.y, d.kind === 'gate' ? 1.3 : 2.3);
      const verb = d.open ? this.text.hints.close : this.text.hints.open;
      setText(this.hint.lastChild, verb + ' ' + d.name.toLowerCase());
      this.hint.style.transform = 'translate(' + Math.round(s.sx) + 'px,' + Math.round(s.sy) + 'px) translate(-50%, -100%)';
      this.hint.hidden = false;
    } else {
      this.hint.hidden = true;
    }
    this.fps.hidden = !this.showFps;
    if (this.showFps) setText(this.fps, Math.round(game.fps) + ' fps');
  }
}
