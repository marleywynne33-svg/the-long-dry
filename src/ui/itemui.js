/**
 * Items in the interface: the inventory windows, the health window, right-click menus on anything in
 * the world or in a list, and what the mouse points at for E. Opens a container's panel when its search finishes.
 * Everything it does to the game goes through game.command().
 */
import { ContextMenu } from './contextmenu.js';
import { InventoryWindows } from './invwindow.js';
import { HealthWindow } from './healthwin.js';
import { SkillsWindow, BookWindow } from './skillswin.js';
import { MakeWindow } from './makewin.js';
import { Placing } from './placing.js';
import { pickAt } from './picker.js';
import { itemChoices, containerChoices, doorChoices, windowChoices, waterChoices, bedChoices, furnitureChoices, trapChoices, structChoices } from '../systems/choices.js';
import { getContainer, inReach, floorId } from '../systems/containers.js';
import { doorInReach } from '../systems/interact.js';

export class ItemUI {
  /**
   * @param {HTMLElement} root
   * @param {import('./windows.js').WindowManager} windows
   * @param {any} files
   * @param {() => any} getGame
   * @param {any} hud
   */
  constructor(root, windows, files, getGame, hud) {
    this.files = files;
    this.getGame = getGame;
    this.hud = hud;
    this.menu = new ContextMenu(root, (o) => this.pick(o), files.text.inventory.verbs.cancel);
    this.inv = new InventoryWindows(windows, root, files, getGame, this.menu);
    this.inv.wire(this.inv.youBody);
    this.inv.wire(this.inv.boxBody);
    this.health = new HealthWindow(windows, files, getGame);
    this.skills = new SkillsWindow(windows, files, getGame);
    this.book = new BookWindow(windows, files, getGame);
    this.placing = new Placing(getGame, root, files);
    this.make = new MakeWindow(windows, files, getGame, (e) => { this.make.close(); this.placing.start(e.id); });
    this.unsubs = [];
    this.hoverFrame = 0;
  }

  /**
   * Hook a new game's events (the old game's are dropped).
   * @param {any} game
   * @returns {void}
   */
  attach(game) {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.menu.close();
    const bus = game.sim.bus;
    this.unsubs.push(bus.on('openContainer', (e) => this.inv.open(e.id)));
    this.unsubs.push(bus.on('openHealth', () => this.health.open()));
    this.unsubs.push(bus.on('openBook', (e) => this.book.open(e.uid)));
    this.unsubs.push(bus.on('startPlacing', (e) => { this.menu.close(); this.inv.close(); this.placing.start(e.sid); }));
    this.unsubs.push(bus.on('containerSearched', (e) => {
      const c = getContainer(game.sim, e.id);
      if (e.first && c && inReach(game.sim, c)) this.inv.open(e.id);
    }));
  }

  /**
   * Do a picked menu choice.
   * @param {any} o
   * @returns {void}
   */
  pick(o) {
    const game = this.getGame();
    if (!game) return;
    if (o.say && this.hud) this.hud.log(o.say);
    for (const c of o.cmds || []) {
      if (c.do === 'open' && String(c.id).startsWith('floor:')) { this.inv.open(null); continue; }
      // The book panel is only a window: it opens even while the game is paused.
      if (c.do === 'openBook') { this.book.open(c.uid); continue; }
      game.command(c);
    }
  }

  /**
   * Right-click on the game at CSS px: a menu for whatever is there.
   * @param {number} mx
   * @param {number} my
   * @returns {void}
   */
  rightClick(mx, my) {
    const game = this.getGame();
    if (!game || game.sim.player.dead) return;
    const sim = game.sim, t = pickAt(game, mx, my);
    if (!t) return;
    let ch = null;
    if (t.kind === 'container' || t.kind === 'body') ch = containerChoices(sim, t.id);
    else if (t.kind === 'item') {
      const it = sim.items.find((i) => i.uid === t.uid);
      if (it) ch = itemChoices(sim, floorId(Math.floor(it.x), Math.floor(it.y), it.z || 0), it);
    } else if (t.kind === 'door') { const d = sim.world.doors[t.index]; ch = doorChoices(sim, d, doorInReach(sim, d)); }
    else if (t.kind === 'window') ch = windowChoices(sim, sim.world.windows[t.index]);
    else if (t.kind === 'furniture') ch = furnitureChoices(sim, t.id);
    else if (t.kind === 'trap') ch = trapChoices(sim, t.id);
    else if (t.kind === 'struct') ch = structChoices(sim, t.index);
    else if (t.kind === 'water') ch = waterChoices(sim, t.id);
    else if (t.kind === 'bed') ch = bedChoices(sim, t.id);
    else if (t.kind === 'floor') {
      const c = getContainer(sim, t.id);
      ch = c && c.items.length ? containerChoices(sim, t.id) : { title: this.files.text.inventory.floor, options: [{ label: this.files.text.inventory.verbs.inspect, ok: true, say: this.files.text.inventory.emptyFloor }] };
    }
    if (ch && ch.options.length) this.menu.open(mx, my, ch.title, ch.options, t);
  }

  /**
   * Esc, first steps: cancel the action under way, then close the menu. True if Esc was used.
   * @returns {boolean}
   */
  escape() {
    const game = this.getGame();
    if (this.placing.active) { this.placing.cancel(); return true; }
    // While paused nothing can be stopped (nothing is happening): Esc goes on to windows and the menu.
    if (game && !game.paused && game.sim.player.queue && game.sim.player.queue.length) { game.command({ do: 'cancel' }); return true; }
    return this.menu.close();
  }

  /**
   * True (once) if the last mousedown on the game only closed the menu.
   * @returns {boolean}
   */
  takeSwallow() { const s = this.menu.swallowNext; this.menu.swallowNext = false; return s; }

  /**
   * Every frame: refresh the windows and work out what the mouse points at (for E).
   * @param {{x:number, y:number}|null} mouse CSS px over the game, or null
   * @returns {void}
   */
  update(mouse) {
    const game = this.getGame();
    if (!game) return;
    this.inv.update();
    this.health.update();
    this.skills.update();
    this.book.update();
    this.make.update();
    this.placing.update();
    if (++this.hoverFrame % 4 !== 0) return;
    if (!mouse) { game.useTarget = null; return; }
    const t = pickAt(game, mouse.x, mouse.y);
    game.useTarget = t && t.kind !== 'floor' && t.kind !== 'window' && t.kind !== 'bed' && t.kind !== 'furniture' && t.kind !== 'trap' && t.kind !== 'struct' ? t : null;
  }

  /** Close everything (menus, death screen, new game). */
  closeAll() { this.menu.close(); this.inv.close(); this.health.close(); this.skills.close(); this.book.close(); this.make.close(); this.placing.cancel(); }
}
