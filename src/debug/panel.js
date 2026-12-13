/**
 * Debug panel (?debug=1, or the ` key): frame rate and counts, player position, set time, speed,
 * teleport, open or close every door, and overlay switches. Tools that need later milestones
 * (spawning, god mode, weather, sight cones, noise) are listed but disabled.
 */
import { el } from '../ui/dom.js';
import { makeOverlay } from './overlay.js';
import { teleportPlayer, setAllDoors, applyScenario } from '../systems/sim.js';
import { setSpeed } from '../core/time.js';
import { screenToGround } from '../render/camera.js';

export class DebugPanel {
  /**
   * @param {HTMLElement} root
   * @param {() => any} getGame current Game or null
   */
  constructor(root, getGame) {
    this.getGame = getGame;
    this.flags = { grid: false, chunks: false, rooms: false, collision: true, boxes: false, order: false, doors: true };
    this.overlay = makeOverlay(this.flags);
    this.clickTeleport = false;
    this.stats = el('pre', { class: 'dbg-stats' });
    const check = (key, label) => {
      const i = el('input', { type: 'checkbox', checked: this.flags[key] });
      i.addEventListener('change', () => { this.flags[key] = i.checked; });
      return el('label', { class: 'dbg-check' }, i, ' ', label);
    };
    const time = el('input', { type: 'time', value: '12:00', 'aria-label': 'Set time' });
    const scen = el('select', { 'aria-label': 'Teleport to scenario' });
    this.scenSelect = scen;
    const g = () => this.getGame();
    const tp = el('input', { type: 'checkbox' });
    tp.addEventListener('change', () => { this.clickTeleport = tp.checked; });
    this.root = el('div', { class: 'debug-panel', hidden: true },
      el('div', { class: 'dbg-title' }, 'Debug  (` to hide)'),
      this.stats,
      el('div', { class: 'dbg-row' }, time, el('button', { class: 'btn btn-small', onclick: () => {
        const game = g(); if (!game || !time.value) return;
        const [h, m] = time.value.split(':').map(Number);
        const c = game.sim.clock;
        c.minutes = Math.floor(c.minutes / 1440) * 1440 + h * 60 + m;
      } }, 'Set time')),
      el('div', { class: 'dbg-row' }, ...[0, 1, 2, 3].map((i) => el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) setSpeed(game.sim.clock, i, game.data.files.time); } }, ['Pause', '1×', '5×', '20×'][i]))),
      el('div', { class: 'dbg-row' }, scen, el('button', { class: 'btn btn-small', onclick: () => {
        const game = g(); if (!game || !scen.value) return;
        applyScenario(game.sim, scen.value);
        game.renderer.snapToPlayer();
      } }, 'Go')),
      el('label', { class: 'dbg-check' }, tp, ' Click the ground to teleport'),
      el('div', { class: 'dbg-row' },
        el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) setAllDoors(game.sim, true); } }, 'Open all doors'),
        el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) setAllDoors(game.sim, false); } }, 'Close all doors')),
      el('div', { class: 'dbg-sub' }, 'Overlay'),
      check('collision', 'Collision shapes'), check('boxes', 'Sort boxes'), check('order', 'Draw order'),
      check('grid', 'Tile grid'), check('chunks', 'Chunk borders'), check('rooms', 'Rooms'), check('doors', 'Door states'),
      el('div', { class: 'dbg-sub' }, 'Later milestones'),
      el('div', { class: 'dbg-row' }, ...['Spawn zombie', 'Spawn item', 'God mode', 'Weather', 'Reveal map', 'Sight cones', 'Noise'].map((t) => el('button', { class: 'btn btn-small', disabled: true }, t))));
    root.appendChild(this.root);
    this.last = 0;
  }

  /** Show or hide; returns the new visibility. */
  toggle(show = this.root.hidden) {
    this.root.hidden = !show;
    const game = this.getGame();
    if (game) game.renderer.overlay = show ? this.overlay : null;
    return show;
  }

  /** Is the panel showing? */
  get visible() { return !this.root.hidden; }

  /** Attach to a new game (fills the scenario list, sets the overlay). */
  attach(game) {
    if (!this.scenSelect.options.length) {
      for (const [id, s] of Object.entries(game.data.files.scenarios)) {
        if (!id.startsWith('_')) this.scenSelect.appendChild(el('option', { value: id }, s.name || id));
      }
    }
    game.renderer.overlay = this.visible ? this.overlay : null;
  }

  /**
   * Teleport on click when that switch is on. Returns true if the click was used.
   * @param {{x:number, y:number}} click CSS px
   * @returns {boolean}
   */
  handleClick(click) {
    const game = this.getGame();
    if (!this.visible || !this.clickTeleport || !game) return false;
    const p = screenToGround(game.renderer.camera, click.x, click.y);
    teleportPlayer(game.sim, p.x, p.y);
    return true;
  }

  /**
   * Is a click mode on (clicks are for the panel, not attacks)?
   * @returns {boolean}
   */
  clickMode() {
    return !!this.clickTeleport;
  }

  /** Refresh the numbers (a few times a second). */
  update() {
    const game = this.getGame();
    if (!game || this.root.hidden) return;
    const now = performance.now();
    if (now - this.last < 250) return;
    this.last = now;
    const r = game.renderer, s = r.stats, p = game.sim.player, w = game.sim.world;
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    const room = tx >= 0 && ty >= 0 && tx < w.width && ty < w.height ? w.levels[0].room[ty * w.width + tx] : -1;
    const sb = r.sprites.stats();
    this.stats.textContent = [
      'FPS ' + Math.round(game.fps) + '   frame ' + s.ms.toFixed(1) + ' ms',
      'Drawables ' + s.drawables + '  drawn ' + s.sorted + '  pairs ' + s.pairs,
      'Floor chunks ' + s.chunks + ' on screen, ' + r.floor.totalBakes + ' painted, ' + r.floor.stats().megapixels.toFixed(1) + ' MP kept',
      'Sprites ' + sb.ids + ' ids, ' + sb.bakes + ' bakes, ' + sb.megapixels + ' Mpx',
      'Entities: player 1, zombies 0 (Milestone 2)',
      'Player ' + p.x.toFixed(2) + ', ' + p.y.toFixed(2) + '  tile ' + tx + ',' + ty,
      'Room ' + (room >= 0 ? w.rooms[room].name : 'outside') + '   mode ' + p.mode,
      'Zoom ' + r.camera.zoom.toFixed(2) + '   seed ' + game.sim.seedText,
    ].join('\n');
  }
}
