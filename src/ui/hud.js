/**
 * Heads-up display (reference 05): time and temperature top centre (with game speed), the weapon
 * in hand with its condition, the movement mode and key hints bottom left, health and stamina
 * bottom centre (bars plus a word, never colour alone), a short message log bottom right, and an
 * "E Open" or "E Pick up" hint over what the player is facing. Text is only rewritten when it changes.
 */
import { el } from './dom.js';
import { weaponCondition } from '../systems/items.js';
import { itemDef } from '../entities/items.js';
import { fKind } from '../systems/combat.js';
import { dayNumber, formatClock, airTemperature } from '../core/time.js';
import { worldToScreen } from '../render/camera.js';
import { doorCentre } from '../world/doorgeom.js';
import { loadInfo } from '../systems/inventory.js';
import { NeedCards } from './needsui.js';
import { SleepPanel } from './sleepui.js';
import { conditionWord } from '../systems/condition.js';
import { currentAction } from '../systems/actions.js';
import { lureItem } from '../systems/throw.js';
import { readyTorch } from '../systems/torch.js';
import { nearestPoint } from '../systems/containers.js';
import { drinkHint } from '../systems/utilchoices.js';
import { raining } from '../systems/weather.js';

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
    const H = files.text.hud;
    this.handsName = el('div', { class: 'hands-name' });
    this.condFill = el('div', { class: 'bar-fill cond' });
    this.cond = el('div', { class: 'bar-row' }, el('span', { class: 'bar-label' }, H.condition), el('div', { class: 'bar' }, this.condFill));
    this.handsMode = el('div', { class: 'hands-mode' });
    this.handsKeys = el('div', { class: 'hands-keys' });
    this.carry = el('div', { class: 'hands-carry' });
    this.hands = el('div', { class: 'panel hud-hands' }, this.handsName, this.cond, this.carry, this.handsMode, this.handsKeys);
    this.healthFill = el('div', { class: 'bar-fill health' });
    this.healthWord = el('span', { class: 'bar-word cond-word' });
    this.staminaFill = el('div', { class: 'bar-fill stamina' });
    this.staminaWord = el('span', { class: 'bar-word' });
    this.vitals = el('div', { class: 'panel hud-vitals' },
      // Condition in words only (MILESTONE4.md: condition and blood are hidden numbers).
      el('div', { class: 'bar-row' }, el('span', { class: 'bar-label' }, H.condition), this.healthWord),
      el('div', { class: 'bar-row' }, el('span', { class: 'bar-label' }, H.stamina), el('div', { class: 'bar' }, this.staminaFill), this.staminaWord));
    this.downNote = el('div', { class: 'hud-down', hidden: true }, H.down);
    this.logBox = el('div', { class: 'panel hud-log', 'aria-live': 'polite' });
    this.hint = el('div', { class: 'hud-hint', hidden: true }, el('span', { class: 'key' }, 'E'), el('span', { class: 'hint-text' }));
    this.fps = el('div', { class: 'hud-fps', hidden: true });
    this.saved = el('div', { class: 'hud-saved', hidden: true, 'aria-live': 'polite' });
    this.savedUntil = 0;
    this.busyLabel = el('div', { class: 'busy-label' });
    this.busyFill = el('div', { class: 'busy-fill' });
    this.busy = el('div', { class: 'panel hud-busy', hidden: true }, this.busyLabel, el('div', { class: 'busy-bar' }, this.busyFill));
    this.root = el('div', { class: 'hud' }, this.clock, this.pauseNote, this.downNote, this.hands, this.vitals, this.logBox, this.hint, this.fps, this.saved);
    root.appendChild(this.root);
    this.needs = new NeedCards(this.root, files);
    /** Set by main.js: what Wake up does. */
    this.onWake = () => {};
    this.sleep = new SleepPanel(this.root, files, () => this.onWake());
    // The action bar sits above the inventory windows, so it shows while you move things.
    this.busyLayer = el('div', { class: 'hud-top' }, this.busy);
    root.appendChild(this.busyLayer);
    this.lines = [];
    this.flashUntil = 0;
    this.autoPaused = false;
    this.showFps = false;
    // The log's position depends on the window and interface size: check again when either changes.
    window.addEventListener('resize', this.onResize = () => this.fitLog());
    this.fitTimer = setInterval(() => this.fitLog(), 600);
  }

  /** Remove from the page. */
  destroy() { this.root.remove(); this.busyLayer.remove(); window.removeEventListener('resize', this.onResize); clearInterval(this.fitTimer); }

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
    this.fitLog();
  }

  /**
   * A small note that fades by itself ("Saved"), apart from the message log.
   * @param {string} text
   * @param {number} seconds
   * @returns {void}
   */
  note(text, seconds) {
    setText(this.saved, text);
    this.saved.hidden = false;
    this.savedUntil = performance.now() + seconds * 1000;
  }

  /**
   * Keep the message log clear of the Condition and Stamina panel: if the two would share any of the same screen columns
   * (a narrow window, or a large interface size), the log sits just above the panel instead of beside it.
   * @returns {void}
   */
  fitLog() {
    const box = this.logBox, vit = this.vitals;
    if (!this.lines.length) { box.style.bottom = ''; return; }
    box.style.bottom = '';
    const a = box.getBoundingClientRect(), v = vit.getBoundingClientRect();
    if (a.left < v.right + 6 && a.right > v.left - 6) box.style.bottom = (15 + Math.ceil(v.height) + 8) + 'px';
  }

  /** Empty the message log (a new game or Try again). */
  clearLog() {
    for (const l of this.lines) l.node.remove();
    this.lines = [];
    this.fitLog();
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
    setText(this.clockSub, Math.round(airTemperature(c, t, sim.seed)) + ' °C  ·  ' + (raining(sim) ? this.files.text.weatherStorm : this.text.weather));
    const si = c.speedIndex;
    setText(this.speed, SPEED_ICON[si] + '  ' + SPEED_TEXT[si]);
    this.speed.classList.toggle('flash', performance.now() < this.flashUntil);
    this.speed.classList.toggle('paused', si === 0);
    const paused = si === 0;
    this.pauseNote.hidden = !paused;
    if (paused) setText(this.pauseNote, this.autoPaused ? this.text.messages.autoPaused + ' Press Space to carry on.' : 'Paused. Press Space to carry on.');
    else this.autoPaused = false;
    this.updateBody(sim);
    this.sleep.update(sim);
    if (!this.saved.hidden && performance.now() > this.savedUntil) this.saved.hidden = true;
    const now = performance.now();
    for (const l of this.lines) l.node.classList.toggle('old', now - l.t > 15000);
    // Door hint: placed above the door on screen.
    const f = sim.focus;
    if (f && f.door && !paused && !f.door.broken) {
      const d = f.door, cpos = doorCentre(d);
      const s = worldToScreen(game.renderer.camera, cpos.x, cpos.y, d.kind === 'gate' ? 1.3 : 2.3);
      const verb = d.open ? this.text.hints.close : this.text.hints.open;
      this.placeHint(s, verb + ' ' + d.name.toLowerCase());
    } else if (f && f.item && !paused) {
      const s = worldToScreen(game.renderer.camera, f.item.x, f.item.y, 0.5);
      this.placeHint(s, this.files.text.hud.pickUp + ' ' + itemDef(sim.data, f.item.id).name.toLowerCase());
    } else if (f && f.kind === 'water' && f.src && !paused) {
      const n = nearestPoint(f.src, sim.player.x, sim.player.y);
      this.placeHint(worldToScreen(game.renderer.camera, n.x, n.y, f.src.kind === 'tank' ? 1.6 : 0.9), drinkHint(sim, f.src));
    } else if (f && f.c && !paused) {
      const I = this.text.inventory, s = worldToScreen(game.renderer.camera, f.c.x, f.c.y, f.kind === 'body' ? 0.6 : 1.3);
      const what = (f.kind === 'body' ? I.body : f.c.name).toLowerCase();
      this.placeHint(s, (f.c.searched ? I.verbs.open : I.verbs.search) + ' ' + what);
    } else {
      this.hint.hidden = true;
    }
    this.updateBusy(game);
    this.fps.hidden = !this.showFps;
    if (this.showFps) setText(this.fps, Math.round(game.fps) + ' fps');
  }

  /**
   * The bar over the player's head while a timed action runs (reference 10), with how many more wait.
   * @param {any} game
   * @returns {void}
   */
  updateBusy(game) {
    const sim = game.sim, a = currentAction(sim);
    this.busyLayer.hidden = this.root.hidden;
    if (!a || sim.player.dead) { this.busy.hidden = true; return; }
    const p = sim.player, I = this.text.inventory;
    setText(this.busyLabel, (I.doing[a.doing || a.kind] || '') + '\u2026' + (a.left ? '  +' + a.left : ''));
    this.busyFill.style.width = Math.round(a.progress * 100) + '%';
    const s = worldToScreen(game.renderer.camera, p.x, p.y, 2.4);
    this.busy.style.transform = 'translate(' + Math.round(s.sx) + 'px,' + Math.round(s.sy) + 'px) translate(-50%, -100%)';
    this.busy.hidden = false;
  }

  /**
   * Put the key hint over a spot on screen.
   * @param {{sx:number, sy:number}} s
   * @param {string} text
   * @returns {void}
   */
  placeHint(s, text) {
    setText(this.hint.lastChild, text);
    this.hint.style.transform = 'translate(' + Math.round(s.sx) + 'px,' + Math.round(s.sy) + 'px) translate(-50%, -100%)';
    this.hint.hidden = false;
  }

  /**
   * Weapon and condition, mode and key hints, health and stamina.
   * @param {any} sim
   * @returns {void}
   */
  updateBody(sim) {
    const p = sim.player, H = this.files.text.hud, c = this.files.combat;
    const w = p.weapon ? c.weapons[p.weapon.type] : null;
    setText(this.handsName, w ? w.name : this.text.hands);
    this.cond.hidden = !w;
    if (w) this.condFill.style.width = Math.round(weaponCondition(sim) * 100) + '%';
    setText(this.handsMode, p.down ? '' : this.text.modes[p.mode] || '');
    const L = loadInfo(sim);
    setText(this.carry, H.carried.replace('{kg}', L.kg.toFixed(1)).replace('{limit}', String(L.limit)) + '  \u00b7  ' + L.word);
    this.carry.className = 'hands-carry stage-' + L.index;
    const f = p.dead ? '' : fKind(sim);
    const keys = [f === 'stomp' ? H.hints.stomp : f === 'shoveOff' ? H.hints.shoveOff : H.hints.shove];
    if (sim.focus && sim.focus.item) keys.push(H.hints.pickUp);
    if (!p.dead && lureItem(sim)) keys.push(H.hints.throw);
    const torch = p.dead ? null : readyTorch(sim);
    if (torch) keys.push(torch.lit ? H.hints.torchOff : H.hints.torchOn);
    setText(this.handsKeys, p.dead ? '' : keys.join('  ·  '));
    const hp = p.health / p.maxHealth, st = p.stamina / p.maxStamina;
    this.healthFill.style.width = Math.round(hp * 100) + '%';
    this.staminaFill.style.width = Math.round(st * 100) + '%';
    const hw = H.healthWords, sw = H.staminaWords;
    const cw = conditionWord(sim);
    setText(this.healthWord, cw.word);
    this.healthWord.className = 'bar-word cond-word cond-' + cw.index;
    void hw;
    this.needs.update(sim);
    setText(this.staminaWord, p.winded ? sw[0] : st < c.stamina.weakBelow / 100 ? sw[1] : st < 0.7 ? sw[2] : sw[3]);
    this.vitals.classList.toggle('low', hp < c.health.lowAt / 100);
    this.vitals.classList.toggle('winded', !!p.winded);
    this.downNote.hidden = !(p.down && !p.dead && p.standT <= 0);
  }
}
