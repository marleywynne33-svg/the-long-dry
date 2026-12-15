/**
 * Placing a structure (Milestone 6, reference 27): pick it in the Build tab and a ghost follows the mouse, green where it can go and red,
 * with the reason beside the mouse, where it cannot. R turns it, a click walks you there and starts the work, Esc stops placing.
 * The rules are the simulation's (systems/building.js); this only turns mouse positions into spots and shows the answer.
 */
import { screenToGround } from '../render/camera.js';
import { canPlace, structureDef } from '../systems/building.js';
import { orientSize } from '../world/orient.js';
import { el } from './dom.js';

const FACES = ['S', 'E', 'N', 'W'];

export class Placing {
  /**
   * @param {() => any} getGame
   * @param {HTMLElement} root
   * @param {any} files
   */
  constructor(getGame, root, files) {
    this.getGame = getGame; this.files = files;
    this.id = null; this.rot = 0; this.key = ''; this.result = null; this.spot = null;
    this.tip = el('div', { class: 'ghost-tip', hidden: true });
    root.appendChild(this.tip);
  }

  /** @returns {boolean} */
  get active() { return !!this.id; }

  /**
   * Begin placing a structure.
   * @param {string} id buildable id
   * @returns {void}
   */
  start(id) { this.id = id; this.rot = 0; this.key = ''; this.result = null; }

  /** Stop placing. @returns {void} */
  cancel() {
    this.id = null; this.tip.hidden = true;
    const g = this.getGame(); if (g) g.renderer.ghost = null;
  }

  /** Turn it a quarter (a wall or fence swaps between running along x and along y). @returns {void} */
  rotate() { this.rot = (this.rot + 1) & 3; this.key = ''; }

  /** The spot under the mouse for this structure. */
  spotFor(def, gx, gy) {
    if (def.kind === 'edge' || def.kind === 'door') {
      return this.rot & 1 ? { side: 'W', x: Math.round(gx), y: Math.floor(gy) } : { side: 'N', x: Math.floor(gx), y: Math.round(gy) };
    }
    const face = FACES[this.rot & 3], [w, d] = orientSize(def.size[0], def.size[1], face);
    return { x: Math.round(gx - w / 2), y: Math.round(gy - d / 2), face };
  }

  /**
   * Every frame: follow the mouse, ask the simulation, show the ghost and the reason.
   * @returns {void}
   */
  update() {
    const game = this.getGame();
    if (!this.id || !game) return;
    const m = game.input.mouse;
    if (!m) { game.renderer.ghost = null; this.tip.hidden = true; return; }
    const sim = game.sim, def = structureDef(sim, this.id), g = screenToGround(game.renderer.camera, m.x, m.y);
    const spot = this.spotFor(def, g.x, g.y);
    const key = JSON.stringify(spot) + ':' + Math.round(sim.player.x * 2) + ',' + Math.round(sim.player.y * 2) + ':' + sim.zombies.length;
    if (key !== this.key) { this.key = key; this.result = canPlace(sim, this.id, spot); }
    this.spot = spot;
    game.renderer.ghost = { id: this.id, kind: def.kind, spot, size: def.size || [1, 1], ok: this.result.ok };
    const why = this.files.text.inventory.why;
    this.tip.hidden = false;
    this.tip.textContent = this.result.ok ? def.name + (def.item ? ': click to set it down, R turns it, Esc stops' : ': click to build, R turns it, Esc stops') : (why[this.result.why] || '');
    this.tip.className = 'ghost-tip' + (this.result.ok ? '' : ' bad');
    this.tip.style.left = (m.x + 18) + 'px'; this.tip.style.top = (m.y + 18) + 'px';
  }

  /**
   * The click: start the work if it can go there (you walk over first when you are not near), else say why not.
   * @returns {void}
   */
  confirm() {
    const game = this.getGame();
    if (!game || !this.id || !this.spot) return;
    if (!this.result || !this.result.ok) { if (this.result) game.ui.hud.log(this.files.text.inventory.why[this.result.why] || '', 'warn'); return; }
    game.command({ do: 'build', sid: this.id, ...this.spot });
  }
}
