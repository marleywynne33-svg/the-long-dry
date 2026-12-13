/**
 * Loads every JSON file listed in data/manifest.json through an injected reader,
 * so the same code works in the browser (fetch) and under Node (fs).
 */

/**
 * @typedef {Object} GameData
 * @property {Object<string, any>} files      keyed as in manifest.files (engine, time, player, ...)
 * @property {Object<string, any>} buildings  building templates keyed by id
 * @property {Object<string, any>} maps       maps keyed by id
 */

/**
 * Load all game data.
 * @param {(path: string) => Promise<any>} readJson  resolves a repo-relative path to parsed JSON
 * @returns {Promise<GameData>}
 */
export async function loadGameData(readJson) {
  const manifest = await readJson('data/manifest.json');
  const keys = Object.keys(manifest.files);
  const values = await Promise.all(keys.map((k) => readJson(manifest.files[k])));
  /** @type {Object<string, any>} */
  const files = {};
  keys.forEach((k, i) => { files[k] = values[i]; });
  const buildingList = await Promise.all(manifest.buildings.map(readJson));
  const mapList = await Promise.all(manifest.maps.map(readJson));
  /** @type {Object<string, any>} */
  const buildings = {};
  for (const b of buildingList) buildings[b.id] = b;
  /** @type {Object<string, any>} */
  const maps = {};
  for (const m of mapList) maps[m.id] = m;
  return { files, buildings, maps };
}

/**
 * Browser reader: fetch relative to the page, with a plain-language error.
 * @param {string} path
 * @returns {Promise<any>}
 */
export async function fetchJson(path) {
  let res;
  try {
    res = await fetch(path, { cache: 'no-cache' });
  } catch (err) {
    throw new Error('Could not load ' + path + '. If you opened index.html straight from your computer, use the web link instead. (' + (err && err.message) + ')');
  }
  if (!res.ok) throw new Error('Could not load ' + path + ' (server said ' + res.status + ').');
  try {
    return await res.json();
  } catch (err) {
    throw new Error('The file ' + path + ' is not valid JSON: ' + (err && err.message));
  }
}
