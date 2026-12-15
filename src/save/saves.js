/**
 * Slots, saving, loading, backups, export and import (Milestone 5). Everything that could lose or
 * damage a game is handled here, in this order of care:
 *  - a new save is written whole in one step, and the one it replaces becomes the backup;
 *  - a save that fails its checksum, will not parse or does not fit the map is never used: the
 *    backup is tried and the player is told; if both fail nothing is touched and the player is told;
 *  - an import is checked completely before anything in the slot changes;
 *  - a dead player is never saved (a permadeath save must stay deleted, and "load last save" must stay a live one).
 * It knows nothing of screens: it throws SaveError(kind, message) and the interface speaks.
 */
import { createSim } from '../systems/sim.js';
import { snapshotSim, restoreSim } from './snapshot.js';
import { FORMAT, GAME_ID, SaveError, packRecord, openRecord, validatePayload } from './format.js';
import { checksum } from './encode.js';
import { conditionWord } from '../systems/condition.js';
import { summaryPlace } from '../systems/places.js';
import { dayNumber, formatClock } from '../core/time.js';

export const SLOTS = 3;

/**
 * A fingerprint of the town's fixed layout (every door and window, every building), kept in a save's header.
 * A save is only put back onto a town with the same fingerprint.
 * @param {any} w world
 * @returns {string}
 */
export function worldSignature(w) {
  return checksum(JSON.stringify([w.doors.map((d) => [d.x, d.y, d.side, d.name, d.kind]), w.windows.map((x) => [x.x, x.y, x.side]), w.buildings.map((b) => [b.id, b.x, b.y, b.w, b.h])]));
}
const key = (slot) => 'slot' + slot;
const backupKey = (slot) => 'slot' + slot + '.backup';

export class SaveManager {
  /**
   * @param {{store:any, data:any, now?:() => string}} o
   */
  constructor(o) {
    this.store = o.store;
    this.data = o.data;
    this.now = o.now || (() => new Date().toISOString());
    /** A save in flight: saves wait their turn so two never race. */
    this.chain = Promise.resolve();
  }

  /** @returns {boolean} can saves be kept at all? */
  get available() { return this.store.available(); }

  /**
   * What the interface shows for each slot.
   * @returns {Promise<{slot:number, status:'empty'|'ok'|'backup'|'damaged', meta?:any, savedAt?:string}[]>}
   */
  async slots() {
    const out = [];
    for (let slot = 1; slot <= SLOTS; slot++) {
      const [cur, back] = await Promise.all([this.store.get(key(slot)), this.store.get(backupKey(slot))]);
      const tryOpen = (rec) => { try { const p = openRecord(rec); validatePayload(p, this.data); return p; } catch { return null; } };
      const a = cur && tryOpen(cur), b = back && tryOpen(back);
      if (a) out.push({ slot, status: 'ok', meta: a.meta, savedAt: cur.savedAt });
      else if (b) out.push({ slot, status: 'backup', meta: b.meta, savedAt: back.savedAt });
      else out.push({ slot, status: cur || back ? 'damaged' : 'empty' });
    }
    return out;
  }

  /**
   * The slot to Continue from: the most recently saved one that can be loaded.
   * @returns {Promise<number|null>}
   */
  async newestSlot() {
    let best = null;
    for (const s of await this.slots()) if (s.status !== 'empty' && s.status !== 'damaged' && (!best || s.savedAt > best.savedAt)) best = s;
    return best ? best.slot : null;
  }

  /**
   * What a slot's header says about a game in progress.
   * @param {any} sim
   * @param {{permadeath:boolean, id?:string}} game
   * @returns {any}
   */
  metaFor(sim, game) {
    const c = sim.clock;
    return {
      world: worldSignature(sim.world),
      gameId: game.id || 'game-' + sim.seedText, seed: sim.seedText, mapId: sim.world.mapId, permadeath: !!game.permadeath, gameVersion: this.data.files.version.version,
      opts: { loot: sim.opts.loot || null, infection: sim.opts.infection || null },
      summary: { day: dayNumber(c), clock: formatClock(c), place: summaryPlace(sim), condition: conditionWord(sim).word, kills: sim.stats.kills },
    };
  }

  /**
   * Save the game into a slot. Never saves a dead player. Saves queue, so two never race.
   * @param {number} slot 1 to 3
   * @param {any} sim
   * @param {{permadeath:boolean, id?:string}} game
   * @returns {Promise<{bytes:number, savedAt:string}>}
   */
  save(slot, sim, game) {
    const run = async () => {
      if (!this.store.available()) throw new SaveError('unavailable', 'unavailable');
      if (sim.player.dead) throw new SaveError('write', 'dead');
      if (!Number.isInteger(slot) || slot < 1 || slot > SLOTS) throw new SaveError('write', 'No such slot.');
      // The snapshot is taken now, in one go, so it is one moment of the game even if the write takes a while.
      const payload = { format: FORMAT, meta: this.metaFor(sim, game), state: snapshotSim(sim) };
      const cur = await this.store.get(key(slot));
      const same = !cur || (cur.meta && cur.meta.gameId === payload.meta.gameId);
      const curOk = !!cur && (() => { try { openRecord(cur); return true; } catch { return false; } })();
      // Another tab has saved this game since this one loaded or saved it: saving here would wipe that progress.
      if (cur && same && curOk && game.saveSeq !== undefined && (cur.meta.seq || 0) !== game.saveSeq) throw new SaveError('conflict', 'conflict');
      payload.meta.seq = Math.max((cur && cur.meta && cur.meta.seq) || 0, game.saveSeq || 0) + 1;
      const rec = packRecord(payload, this.now());
      // The save it replaces becomes the backup only if it is the same game (a different game taking the slot
      // must not leave its predecessor behind as a backup that could be loaded by mistake) and only if it is
      // whole (a damaged one must not push the good backup out).
      await this.store.commit(key(slot), backupKey(slot), rec, !cur ? true : !same ? false : curOk ? true : 'keep');
      game.saveSeq = payload.meta.seq;
      return { bytes: rec.bytes, savedAt: rec.savedAt };
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => {});
    return p;
  }

  /** Open one stored record into a ready simulation, or throw. */
  build(rec) {
    const payload = openRecord(rec);
    validatePayload(payload, this.data);
    const m = payload.meta;
    let sim;
    try {
      sim = createSim(this.data, { seed: m.seed, mapId: m.mapId, zombies: 0, loot: m.opts ? m.opts.loot : null, infection: m.opts ? m.opts.infection : null });
      // A game saved against a different town (a later version moved a door) is not loaded onto this one: that
      // would put locks and damage on the wrong doors. It is left in the slot, and can still be exported.
      if (m.world && m.world !== worldSignature(sim.world)) throw new SaveError('version', 'version');
      restoreSim(sim, payload.state);
    } catch (e) {
      if (e instanceof SaveError && e.kind === 'version') throw e;
      throw new SaveError('damaged', 'damaged: ' + (e && e.message));
    }
    return { sim, meta: m };
  }

  /**
   * Debug only: damage the newest save in a slot (the undamaged one becomes the backup) so the fall-back can be tried.
   * @param {number} slot
   * @returns {Promise<void>}
   */
  async damage(slot) {
    const rec = await this.store.get(key(slot));
    if (!rec) throw new SaveError('empty', 'nothing in that slot');
    rec.text = rec.text.slice(0, Math.floor(rec.text.length / 2)) + '#damaged#' + rec.text.slice(Math.floor(rec.text.length / 2) + 9);
    await this.store.commit(key(slot), backupKey(slot), rec, true);
  }

  /**
   * Load a slot. If the newest save is damaged the backup is used (and `usedBackup` says so).
   * @param {number} slot
   * @returns {Promise<{sim:any, meta:any, usedBackup:boolean}>}
   */
  async load(slot) {
    await this.chain;
    const [cur, back] = await Promise.all([this.store.get(key(slot)), this.store.get(backupKey(slot))]);
    if (!cur && !back) throw new SaveError('empty', 'empty');
    let first = null;
    if (cur) {
      try { return { ...this.build(cur), usedBackup: false }; } catch (e) { first = e; }
    }
    if (back) {
      try { return { ...this.build(back), usedBackup: true }; } catch (e) { first = first || e; }
    }
    throw first instanceof SaveError && (first.kind === 'map' || first.kind === 'version') ? first : new SaveError('damaged', 'damaged');
  }

  /**
   * Delete a slot and its backup (death with permadeath on; the Delete button). Waits for any save
   * already on its way, so a save can never land after the delete.
   * @param {number} slot
   * @returns {Promise<void>}
   */
  async remove(slot) {
    const run = () => this.store.remove([key(slot), backupKey(slot)]);
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => {});
    await p;
  }

  /**
   * Does this slot hold a save of this game (so a death with permadeath on may delete it)?
   * @param {number} slot
   * @param {string} gameId
   * @returns {Promise<boolean>}
   */
  async holds(slot, gameId) {
    const cur = await this.store.get(key(slot));
    return !!(cur && cur.meta && cur.meta.gameId === gameId);
  }

  /**
   * The text of a file that holds a slot's newest loadable save.
   * @param {number} slot
   * @returns {Promise<{filename:string, text:string, usedBackup:boolean}>}
   */
  async exportSlot(slot) {
    const [cur, back] = await Promise.all([this.store.get(key(slot)), this.store.get(backupKey(slot))]);
    let rec = null, usedBackup = false;
    for (const [r, isBack] of [[cur, false], [back, true]]) {
      if (!r) continue;
      try { validatePayload(openRecord(r), this.data); rec = r; usedBackup = isBack; break; } catch { /* try the next */ }
    }
    if (!rec) throw new SaveError(cur || back ? 'damaged' : 'empty', 'nothing to export');
    const m = rec.meta.summary || {};
    const stamp = 'day' + (m.day ?? 0) + '-' + String(m.clock || '').replace(':', '');
    return { filename: 'long-dry-slot' + slot + '-' + stamp + '.json', text: JSON.stringify({ game: GAME_ID, format: rec.format, savedAt: rec.savedAt, checksum: rec.checksum, bytes: rec.bytes, meta: rec.meta, text: rec.text }), usedBackup };
  }

  /**
   * Read a save file into a slot. Everything is checked first (it must be this game's file, whole, not
   * from a newer game, and fit a map this game has); a bad file changes nothing.
   * @param {string} fileText
   * @param {number} slot
   * @returns {Promise<any>} the imported save's meta
   */
  async importText(fileText, slot) {
    let rec;
    try { rec = JSON.parse(fileText); } catch { throw new SaveError('badFile', 'badFile'); }
    const payload = openRecord(rec);
    validatePayload(payload, this.data);
    // A last dry run: build the whole game from it. If that throws, the slot is left alone.
    this.build(rec);
    if (!payload.meta.gameId) payload.meta.gameId = 'import-' + rec.checksum;
    const clean = packRecord(payload, rec.savedAt || this.now());
    const cur = await this.store.get(key(slot));
    await this.store.commit(key(slot), backupKey(slot), clean, !cur || (cur.meta && cur.meta.gameId === payload.meta.gameId));
    return payload.meta;
  }
}
