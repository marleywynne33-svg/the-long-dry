/**
 * Debug panel (?debug=1, then the ` key): frame rate and counts, player position, set time, speed,
 * scenarios, teleport or spawn a zombie where you click, open or close every door, kill all
 * zombies, god mode, show hidden zombies, overlay switches (including sight cones, detection
 * meters, noise circles, routes and state names), and item tools (debug/itemtools.js). Tools for
 * later milestones are listed but disabled.
 */
import { el } from '../ui/dom.js';
import { makeOverlay } from './overlay.js';
import { teleportPlayer, setAllDoors, applyScenario } from '../systems/sim.js';
import { setSpeed } from '../core/time.js';
import { addZombie } from '../systems/spawn.js';
import { killZombie } from '../systems/combat.js';
import { findFreeSpot } from '../world/collision.js';
import { screenToGround } from '../render/camera.js';
import { itemTools } from './itemtools.js';
import { bodyTools } from './bodytools.js';
import { worldTools } from './worldtools.js';
import { m6Tools, spawnGroup } from './m6tools.js';

export class DebugPanel {
  /**
   * @param {HTMLElement} root
   * @param {() => any} getGame current Game or null
   * @param {any} files data files (the body tools list needs, parts and wounds)
   */
  constructor(root, getGame, files) {
    this.getGame = getGame;
    this.flags = { grid: false, chunks: false, rooms: false, collision: false, boxes: false, order: false, doors: true, sight: true, detection: true, states: true, paths: false, noise: true };
    this.overlay = makeOverlay(this.flags);
    this.clickTeleport = false;
    this.clickGroup = false;
    this.m6hooks = { groupSize: () => 6, setGroupMode: (on) => { this.clickGroup = on; if (on) { tp.checked = false; sp.checked = false; this.clickTeleport = false; this.clickSpawn = false; } } };
    /** The SaveManager, set by main.js (for the damaged-save tool). */
    this.saves = null;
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
    const sp = el('input', { type: 'checkbox' });
    tp.addEventListener('change', () => { this.clickTeleport = tp.checked; if (tp.checked) { sp.checked = false; this.clickSpawn = false; this.clickGroup = false; } });
    sp.addEventListener('change', () => { this.clickSpawn = sp.checked; if (sp.checked) { tp.checked = false; this.clickTeleport = false; this.clickGroup = false; } });
    const god = el('input', { type: 'checkbox' });
    god.addEventListener('change', () => { const game = g(); if (game) game.sim.god = god.checked; });
    this.godBox = god;
    const reveal = el('input', { type: 'checkbox' });
    reveal.addEventListener('change', () => { const game = g(); if (game) game.renderer.revealAll = reveal.checked; });
    this.revealBox = reveal;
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
      el('label', { class: 'dbg-check' }, sp, ' Click the ground to spawn a zombie'),
      el('label', { class: 'dbg-check' }, god, ' God mode (nothing hurts you)'),
      el('label', { class: 'dbg-check' }, reveal, ' Show hidden zombies'),
      el('div', { class: 'dbg-row' }, el('button', { class: 'btn btn-small', onclick: () => {
        const game = g(); if (!game) return;
        for (const z of game.sim.zombies) if (z.state !== 'dead') killZombie(game.sim, z, true);
      } }, 'Kill all zombies')),
      el('div', { class: 'dbg-row' },
        el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) setAllDoors(game.sim, true); } }, 'Open all doors'),
        el('button', { class: 'btn btn-small', onclick: () => { const game = g(); if (game) setAllDoors(game.sim, false); } }, 'Close all doors')),
      el('div', { class: 'dbg-sub' }, 'Overlay'),
      check('collision', 'Collision shapes'), check('boxes', 'Sort boxes'), check('order', 'Draw order'),
      check('grid', 'Tile grid'), check('chunks', 'Chunk borders'), check('rooms', 'Rooms'), check('doors', 'Door states and health'),
      check('sight', 'Sight cones'), check('detection', 'Detection meters'), check('states', 'Zombie states'), check('paths', 'Zombie routes'), check('noise', 'Noise circles'),
      itemTools(g, this.flags, (title, text) => this.showText(title, text)),
      bodyTools(g, files),
      worldTools(g, () => this.saves, (title, text) => this.showText(title, text)),
      m6Tools(g, files, this.m6hooks),
      el('div', { class: 'dbg-sub' }, 'Later milestones'),
      el('div', { class: 'dbg-row' }, el('button', { class: 'btn btn-small', disabled: true }, 'Weather')));
    root.appendChild(this.root);
    this.last = 0;
  }

  /**
   * A small window with a text report (the loot report).
   * @param {string} title
   * @param {string} text
   * @returns {void}
   */
  showText(title, text) {
    if (this.report) this.report.remove();
    this.report = el('div', { class: 'dbg-report panel' }, el('div', { class: 'dbg-title' }, title),
      el('button', { class: 'btn btn-small', onclick: () => { this.report.remove(); this.report = null; } }, 'Close'),
      el('pre', {}, text));
    this.root.parentElement.appendChild(this.report);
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
    if (this.godBox) this.godBox.checked = !!game.sim.god;
    if (this.revealBox) game.renderer.revealAll = this.revealBox.checked;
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
    if (!this.visible || !this.clickMode() || !game) return false;
    const p = screenToGround(game.renderer.camera, click.x, click.y);
    if (this.clickTeleport) { teleportPlayer(game.sim, p.x, p.y); return true; }
    if (this.clickGroup) { spawnGroup(game.sim, p.x, p.y, this.m6hooks.groupSize()); return true; }
    const spot = findFreeSpot(game.sim.world, p.x, p.y, game.data.files.zombies.radius + 0.02, 0, 3);
    if (spot) addZombie(game.sim, spot.x, spot.y);
    return true;
  }

  /**
   * Is a click mode on (clicks are for the panel, not attacks)?
   * @returns {boolean}
   */
  clickMode() {
    return !!(this.clickTeleport || this.clickSpawn || this.clickGroup);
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
      'Zombies ' + game.sim.zombies.length + ' (' + game.sim.zombies.filter((z) => z.state === 'dead').length + ' dead, ' + game.sim.zombies.filter((z) => z.seenByPlayer).length + ' in view)   kills ' + game.sim.stats.kills,
      'Health ' + Math.round(p.health) + '  stamina ' + Math.round(p.stamina) + (p.down ? '  DOWN' : '') + (game.sim.god ? '  god' : ''),
      'Player ' + p.x.toFixed(2) + ', ' + p.y.toFixed(2) + '  tile ' + tx + ',' + ty,
      'Room ' + (room >= 0 ? w.rooms[room].name : 'outside') + '   mode ' + p.mode,
      'Zoom ' + r.camera.zoom.toFixed(2) + '   seed ' + game.sim.seedText,
    ].join('\n');
  }
}
