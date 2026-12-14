/**
 * Lints a map while it is being authored: builds it and prints every problem validateWorld and
 * validateTown find (overlaps, furniture through walls, unreachable doors, rooms and containers).
 * Usage: node tools/checktown.mjs [mapId=carrow] [seed=lint]
 */
import { loadData } from '../tests/helpers.js';
import { buildWorld } from '../src/world/mapbuild.js';
import { createRng, seedToU32 } from '../src/core/random.js';
import { validateWorld, validateTown } from '../src/world/validate.js';

const [mapId = 'carrow', seed = 'lint'] = process.argv.slice(2);
const data = await loadData();
const t0 = performance.now();
const w = buildWorld(data, mapId, seedToU32(seed), createRng(seed));
const built = performance.now() - t0;
const problems = [...validateWorld(w, 0.25), ...validateTown(w, 0.25, data.files.loot.reach)];
console.log(mapId, 'seed', seed, ':', w.buildings.length, 'buildings,', w.rooms.length, 'rooms,', w.doors.length, 'doors,', w.furniture.length, 'furniture,', w.props.length, 'props; built in', built.toFixed(0), 'ms');
for (const p of problems.slice(0, 80)) console.log('  -', p);
console.log(problems.length ? problems.length + ' problems' + (problems.length > 80 ? ' (first 80 shown)' : '') : 'no problems');
process.exit(problems.length ? 1 : 0);
