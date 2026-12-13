// Shared test helpers: load game data from disk the same way the browser does.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadGameData } from '../src/core/data.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let cached = null;

/** @returns {Promise<import('../src/core/data.js').GameData>} fresh copy of all game data */
export async function loadData() {
  if (!cached) cached = await loadGameData(async (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8')));
  return structuredClone(cached);
}
