/**
 * Where saves are kept. A store is a small async interface with two implementations: this file's
 * in-memory one (tests, and a browser that has no IndexedDB) and idbstore.js (the real one).
 *   available()                      true if saves can be kept at all
 *   get(key)                         a record, or null
 *   commit(key, backupKey, record, rotate)  in ONE step: if rotate is true (the default), copy what is at key to backupKey;
 *                                    if 'keep' (what is at key is damaged) leave the backup alone;
 *                                    if false (a different game takes the slot) drop the old backup instead;
 *                                    then put record at key. If anything fails nothing changes
 *   remove(keys)                     delete records
 * Failures are SaveError('full' | 'denied' | 'write' | 'unavailable').
 */
import { SaveError } from './format.js';

/**
 * A store that lives in memory. Options let a test make it misbehave.
 * @param {{quotaBytes?:number, failWrites?:string|null, unavailable?:boolean}} [opts]
 * @returns {any}
 */
export function createMemoryStore(opts = {}) {
  /** @type {Map<string, any>} */
  const rows = new Map();
  const store = {
    opts,
    rows,
    available: () => !store.opts.unavailable,
    async get(key) {
      if (store.opts.unavailable) throw new SaveError('unavailable', 'unavailable');
      const r = rows.get(key);
      return r ? structuredClone(r) : null;
    },
    async commit(key, backupKey, record, rotate = true) {
      if (store.opts.unavailable) throw new SaveError('unavailable', 'unavailable');
      if (store.opts.failWrites) throw new SaveError(store.opts.failWrites === 'full' ? 'full' : 'write', store.opts.failWrites);
      const next = new Map(rows);
      if (rotate === 'keep') { /* the damaged current record is replaced; the backup stays as it is */ } else if (rotate) { if (next.has(key)) next.set(backupKey, next.get(key)); } else next.delete(backupKey);
      next.set(key, structuredClone(record));
      let bytes = 0;
      for (const r of next.values()) bytes += r.text ? r.text.length : 0;
      if (store.opts.quotaBytes !== undefined && bytes > store.opts.quotaBytes) throw new SaveError('full', 'full');
      // Everything worked: now (and only now) the change is made.
      rows.clear();
      for (const [k, v] of next) rows.set(k, v);
    },
    async remove(keys) {
      if (store.opts.unavailable) throw new SaveError('unavailable', 'unavailable');
      for (const k of keys) rows.delete(k);
    },
    /** Test helper: damage a stored record's text without changing its checksum. */
    damage(key) {
      const r = rows.get(key);
      if (r) r.text = r.text.slice(0, r.text.length - 40) + ' '.repeat(40);
    },
  };
  return store;
}
