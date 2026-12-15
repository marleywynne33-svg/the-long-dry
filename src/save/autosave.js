/**
 * Saving a game in play (Milestone 5): every 3 game hours, on going to sleep and on waking, when the
 * tab is hidden or closed, and on F6. Works for one game at a time (attach); does nothing for a game
 * with no slot (a test situation), never saves a dead player, and with permadeath on deletes the
 * slot at the moment of death (but only if this game has written to it: a new game that has not
 * saved yet must not delete somebody else's save).
 */
import { SaveError } from './format.js';

export class Autosaver {
  /**
   * @param {import('./saves.js').SaveManager} manager
   * @param {any} saveData data/saves.json
   * @param {(e: {kind:'saved'|'failed', quiet?:boolean, error?:SaveError, reason:string}) => void} notify
   */
  constructor(manager, saveData, notify) {
    this.mgr = manager;
    this.cfg = saveData;
    this.notify = notify;
    /** @type {any} */
    this.game = null;
    this.lastMinutes = 0;
    this.unsubs = [];
    this.loading = false;
  }

  /**
   * Watch a game (and stop watching any earlier one).
   * @param {any} game a Game with .sim, .slot, .permadeath, .id
   * @returns {void}
   */
  attach(game) {
    this.detach();
    this.game = game;
    this.lastMinutes = game.sim.clock.minutes;
    const bus = game.sim.bus;
    this.unsubs.push(bus.on('fellAsleep', () => this.save('sleep')));
    this.unsubs.push(bus.on('woke', () => this.save('woke')));
    this.unsubs.push(bus.on('playerDied', () => this.died()));
  }

  /** Stop watching. */
  detach() {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.game = null;
  }

  /**
   * Called every frame: saves when 3 game hours have passed since the last save.
   * @returns {void}
   */
  frame() {
    const g = this.game;
    if (!g || g.slot == null || g.sim.player.dead || this.loading) return;
    if (g.sim.clock.minutes - this.lastMinutes >= this.cfg.autosaveEveryGameMinutes) this.save('timer');
  }

  /**
   * The tab was hidden or is closing: save, quietly.
   * @returns {void}
   */
  hidden() { this.save('hidden', true); }

  /**
   * Save now (F6, a timer, sleeping, waking, hiding the tab). Failures are reported, never thrown.
   * @param {string} reason
   * @param {boolean} [quiet] no note on success
   * @returns {Promise<boolean>}
   */
  async save(reason, quiet = false) {
    const g = this.game;
    if (!g || g.slot == null || g.sim.player.dead || this.loading) return false;
    // Counted from now, so a slow write cannot make the timer save again at once.
    this.lastMinutes = g.sim.clock.minutes;
    try {
      await this.mgr.save(g.slot, g.sim, g);
      g.owns = true;
      this.notify({ kind: 'saved', quiet, reason });
      return true;
    } catch (e) {
      // Dying between the call and the snapshot is not a failure worth a message.
      if (e instanceof SaveError && e.message === 'dead') return false;
      this.notify({ kind: 'failed', error: e instanceof SaveError ? e : new SaveError('write', String(e && e.message)), reason });
      return false;
    }
  }

  /** The player died: with permadeath on, the slot and its backup go now. */
  async died() {
    const g = this.game;
    if (!g || g.slot == null || !g.permadeath) return;
    try {
      if (g.owns || await this.mgr.holds(g.slot, g.id)) await this.mgr.remove(g.slot);
    } catch (e) {
      this.notify({ kind: 'failed', error: e instanceof SaveError ? e : new SaveError('write', String(e && e.message)), reason: 'death' });
    }
  }
}
