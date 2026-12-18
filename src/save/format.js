/**
 * The save file format (Milestone 5). A save record holds some header facts (for the slot list) and
 * the full game state as one JSON text with a checksum, so damage is told from a whole save. The
 * format is numbered; reading an older one runs its migrations in order, so a later update never
 * wipes a game. A save from a newer game than this one is refused, not guessed at.
 */
import { checksum } from './encode.js';
import { migrateTo3 } from './migrate3.js';

/** The format this game writes. 1: the first (Milestone 5). 2: the map screen's explored ground, known buildings and markers. 3: Milestone 6 (skills, books, barricades, structures, utilities, fuel and fires). */
export const FORMAT = 3;

/** The marker every save file carries. */
export const GAME_ID = 'the-long-dry';

/**
 * Migrations from one format to the next: MIGRATIONS[n] turns a format n payload into format n + 1.
 * Each changes the payload in place.
 * @type {Object<number, (payload: any) => void>}
 */
export const MIGRATIONS = {
  // 1 -> 2: the map screen. An older game has explored nothing, known no names and made no markers.
  1: (payload) => { Object.assign(payload.state, { explored: null, known: [], markers: [], nextMarker: 1 }); },
  // 2 -> 3: Milestone 6. Skills at 0, the generic skill book becomes one of eight (src/save/migrate3.js).
  2: migrateTo3,
};

/** Something wrong with a save, with a kind for the interface to act on. */
export class SaveError extends Error {
  /**
   * @param {'unavailable'|'denied'|'full'|'write'|'damaged'|'badFile'|'newer'|'map'|'empty'|'conflict'|'version'} kind
   * @param {string} message plain words for the player
   */
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

/**
 * Bring a payload up to the current format, running each migration in turn.
 * @param {any} payload {format, meta, state}
 * @param {Object<number, (p: any) => void>} [migrations]
 * @param {number} [target]
 * @returns {any} the same payload, migrated
 */
export function migrate(payload, migrations = MIGRATIONS, target = FORMAT) {
  let f = payload.format;
  if (!Number.isInteger(f) || f < 1) throw new SaveError('badFile', 'badFile');
  if (f > target) throw new SaveError('newer', String(f));
  while (f < target) {
    const m = migrations[f];
    if (!m) throw new SaveError('damaged', 'There is no way to bring a format ' + f + ' save up to date.');
    m(payload);
    f++;
    payload.format = f;
  }
  return payload;
}

/**
 * Make a record from a payload.
 * @param {any} payload {format, meta, state}
 * @param {string} savedAt ISO time text
 * @returns {{game:string, format:number, savedAt:string, checksum:string, bytes:number, meta:any, text:string}}
 */
export function packRecord(payload, savedAt) {
  const text = JSON.stringify(payload);
  return { game: GAME_ID, format: payload.format, savedAt, checksum: checksum(text), bytes: text.length, meta: payload.meta, text };
}

/**
 * Check a record is whole and read its payload (migrated to the current format).
 * @param {any} rec
 * @returns {any} payload {format, meta, state}
 */
export function openRecord(rec) {
  if (!rec || typeof rec !== 'object' || rec.game !== GAME_ID || typeof rec.text !== 'string' || typeof rec.checksum !== 'string') throw new SaveError('badFile', 'badFile');
  if (checksum(rec.text) !== rec.checksum) throw new SaveError('damaged', 'damaged');
  let payload;
  try { payload = JSON.parse(rec.text); } catch { throw new SaveError('damaged', 'damaged'); }
  if (!payload || typeof payload !== 'object' || !payload.meta || !payload.state) throw new SaveError('damaged', 'damaged');
  return migrate(payload);
}

/**
 * Check a payload has what the game needs, so a hand-edited or mismatched file fails cleanly here
 * and not halfway through a load.
 * @param {any} payload
 * @param {any} data game data (the maps)
 * @returns {void}
 */
export function validatePayload(payload, data) {
  const m = payload.meta, s = payload.state;
  const bad = (why) => { throw new SaveError('damaged', 'damaged: ' + why); };
  if (typeof m.seed !== 'string' || typeof m.mapId !== 'string') bad('no seed or map');
  if (!data.maps[m.mapId]) throw new SaveError('map', m.mapId);
  if (typeof m.permadeath !== 'boolean') bad('no permadeath setting');
  const sm = m.summary;
  if (!sm || typeof sm.day !== 'number' || typeof sm.clock !== 'string' || typeof sm.place !== 'string' || typeof sm.kills !== 'number') bad('no summary');
  if (!Array.isArray(s.rng) || s.rng.length !== 4) bad('no random state');
  for (const k of ['clock', 'player', 'zombies', 'containers', 'floor', 'doors', 'windows', 'stats', 'log']) if (s[k] === undefined || s[k] === null) bad('no ' + k);
  if (!Array.isArray(s.zombies) || !Array.isArray(s.doors) || !Array.isArray(s.windows)) bad('wrong shape');
  if (typeof s.time !== 'number' || typeof s.tick !== 'number') bad('no time');
}
