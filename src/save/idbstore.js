/**
 * The real store: IndexedDB (database "the-long-dry", object store "saves"). commit() does the whole
 * swap (current to backup, new to current) in one read-write transaction, which IndexedDB applies
 * all or nothing: a crash, a full disk or a closed tab mid-write leaves the old saves as they were.
 * commit(key, backupKey, record, rotate): with rotate false (a different game takes the slot) the old
 * backup is dropped instead of being replaced by the old current save.
 */
import { SaveError } from './format.js';

const DB = 'the-long-dry', STORE = 'saves';

/** Turn an IndexedDB error into a SaveError the interface understands. */
function explain(err) {
  const name = err && err.name;
  if (name === 'QuotaExceededError') return new SaveError('full', 'full');
  if (name === 'SecurityError' || name === 'InvalidStateError' || name === 'NotAllowedError') return new SaveError('denied', name);
  return new SaveError('write', (err && err.message) || String(err));
}

/**
 * Open the store. Resolves with a store object even if IndexedDB is missing (then available() is false).
 * @returns {Promise<any>}
 */
export async function openIdbStore() {
  if (typeof indexedDB === 'undefined' || !indexedDB) return { available: () => false, get: async () => { throw new SaveError('unavailable', 'unavailable'); }, commit: async () => { throw new SaveError('unavailable', 'unavailable'); }, remove: async () => { throw new SaveError('unavailable', 'unavailable'); } };
  const db = await new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.open(DB, 1); } catch (e) { reject(explain(e)); return; }
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'key' }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(explain(req.error));
    req.onblocked = () => reject(new SaveError('denied', 'blocked'));
  }).catch((e) => e);
  if (db instanceof Error) {
    const err = db;
    const fail = async () => { throw err instanceof SaveError ? err : explain(err); };
    return { available: () => false, error: err, get: fail, commit: fail, remove: fail };
  }
  /** Run work inside one transaction; resolves when it commits, rejects (and rolls back) on any error. */
  const run = (mode, work) => new Promise((resolve, reject) => {
    let tx;
    try { tx = db.transaction(STORE, mode); } catch (e) { reject(explain(e)); return; }
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(explain(tx.error));
    tx.onabort = () => reject(explain(tx.error));
    try { work(tx.objectStore(STORE), (v) => { result = v; }); } catch (e) { try { tx.abort(); } catch { /* already finished */ } reject(explain(e)); }
  });
  return {
    available: () => true,
    async get(key) {
      return run('readonly', (os, out) => { const r = os.get(key); r.onsuccess = () => { if (!r.result) { out(null); return; } const rec = { ...r.result }; delete rec.key; out(rec); }; });
    },
    async commit(key, backupKey, record, rotate = true) {
      return run('readwrite', (os) => {
        const cur = os.get(key);
        cur.onsuccess = () => {
          if (rotate === 'keep') { /* the current record is damaged: leave the backup alone */ } else if (rotate) { if (cur.result) os.put({ ...cur.result, key: backupKey }); } else os.delete(backupKey);
          os.put({ ...record, key });
        };
      });
    },
    async remove(keys) {
      return run('readwrite', (os) => { for (const k of keys) os.delete(k); });
    },
  };
}
