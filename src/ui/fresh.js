/**
 * Keeping the game up to date in the browser. GitHub Pages lets browsers keep files for ten
 * minutes, so straight after an update Chrome can run the old code with the new version file.
 * The code carries its own build stamp (src/core/build.js); if it does not match
 * data/version.json (always fetched fresh), every file of the game is fetched again past the
 * cache and the page reloads, once.
 */

/**
 * Make sure the code is the same build as the version file. Resolves to true when it is, or
 * false if a refresh was already tried this session and the files still do not match (the game
 * then carries on). When a refresh starts, the page reloads and this never resolves.
 * @param {{updated?:string, files?:string[]}} version data/version.json
 * @param {string} build the BUILD stamp from src/core/build.js
 * @param {Storage|null} store sessionStorage (remembers that a refresh was tried)
 * @param {() => void} [reload] reloads the page (replaceable for tests)
 * @param {(url: string, init: any) => Promise<any>} [fetcher] fetch (replaceable for tests)
 * @returns {Promise<boolean>}
 */
export async function ensureFresh(version, build, store, reload = () => location.reload(), fetcher = (u, i) => fetch(u, i)) {
  if (!version || !version.updated || version.updated === build) return true;
  const key = 'thelongdry.refreshedFor';
  try {
    if (!store || store.getItem(key) === version.updated) return false;
    store.setItem(key, version.updated);
  } catch {
    return false;
  }
  await Promise.all((version.files || []).map((f) => fetcher(f, { cache: 'reload' }).catch(() => null)));
  reload();
  return new Promise(() => {});
}
