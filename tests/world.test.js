import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { buildWorld } from '../src/world/mapbuild.js';
import { createRng } from '../src/core/random.js';
import { validateWorld } from '../src/world/validate.js';
import { edgeType, edgeFeature } from '../src/world/fences.js';
import { FEATURE, roomAt } from '../src/world/world.js';

async function world(mutate) {
  const data = await loadData();
  if (mutate) mutate(data);
  return buildWorld(data, 'homestead', 7, createRng('w'));
}

test('the homestead builds: one house, a shed, 8 house doors + shed door + 4 gates', async () => {
  const w = await world();
  assert.equal(w.buildings.length, 2);
  assert.equal(w.doors.filter((d) => d.kind === 'door').length, 9);
  assert.equal(w.doors.filter((d) => d.kind === 'gate').length, 4);
  for (const d of w.doors) assert.equal(edgeFeature(w, d.side, d.x, d.y), d.kind === 'gate' ? FEATURE.gate : FEATURE.door);
});

test('walls are derived from rooms: exterior weatherboard outside, plaster inside, none on the verandah edge', async () => {
  const w = await world();
  const wb = w.wallIndex.get('weatherboard'), pl = w.wallIndex.get('plaster'), rail = w.wallIndex.get('rail_verandah');
  for (let x = 56; x < 70; x++) assert.equal(edgeType(w, 'N', x, 52), wb, 'north wall at x=' + x);
  for (let y = 52; y < 63; y++) assert.equal(edgeType(w, 'W', 56, y), wb, 'west wall at y=' + y);
  assert.equal(edgeType(w, 'W', 62, 60), pl, 'hall/lounge wall is interior');
  assert.equal(edgeType(w, 'N', 60, 64), 0, 'no wall across the middle of the verandah');
  assert.equal(edgeType(w, 'N', 60, 65), rail, 'verandah rail');
  assert.equal(edgeType(w, 'N', 63, 65), 0, 'gap in the rail for the steps');
  assert.equal(edgeFeature(w, 'N', 63, 63), FEATURE.door, 'front door');
  assert.equal(edgeFeature(w, 'W', 62, 54), FEATURE.opening, 'kitchen archway');
  assert.equal(w.rooms[roomAt(w, 63, 60)].type, 'hall');
  assert.equal(w.rooms[roomAt(w, 60, 64)].outdoor, true);
});

test('validation finds no problems: every door and room reachable, nothing overlaps or crosses a wall', async () => {
  const w = await world();
  assert.deepEqual(validateWorld(w, 0.25), []);
});

test('validation catches a fridge blocking the front door and furniture stacked on furniture', async () => {
  const w = await world((d) => {
    const t = d.buildings.farmhouse_weatherboard;
    t.furniture.push({ type: 'fridge', at: [7, 10], face: 'S' });
    t.furniture.push({ type: 'chair', at: [2, 3], face: 'S' });
  });
  const probs = validateWorld(w, 0.25);
  assert.ok(probs.some((p) => p.startsWith('Front door')), probs.join('\n'));
  assert.ok(probs.some((p) => p.startsWith('Furniture overlaps')), probs.join('\n'));
});

test('bad data fails loudly with a readable message', async () => {
  await assert.rejects(world((d) => { d.buildings.farmhouse_weatherboard.furniture.push({ type: 'spaceship', at: [1, 1] }); }), /Unknown furniture "spaceship"/);
  await assert.rejects(world((d) => { d.buildings.farmhouse_weatherboard.openings.push({ edge: 'N', at: [3, 4], kind: 'door' }); }), /no wall or fence/);
  await assert.rejects(world((d) => { d.maps.homestead.terrain.push({ op: 'rect', t: 'lava', rect: [0, 0, 1, 1] }); }), /unknown terrain "lava"/);
  await assert.rejects(world((d) => { d.maps.homestead.fences.push({ type: 'fence_rail', path: [[1, 1], [3, 3]] }); }), /not straight/);
});

test('scatter is seeded: same seed same shrubs, different seed different shrubs', async () => {
  const data = await loadData();
  const a = buildWorld(data, 'homestead', 7, createRng('one'));
  const b = buildWorld(data, 'homestead', 7, createRng('one'));
  const c = buildWorld(data, 'homestead', 7, createRng('two'));
  const pos = (w) => w.props.filter((p) => p.type === 'shrub').map((p) => p.x.toFixed(3) + ',' + p.y.toFixed(3)).join(';');
  assert.equal(pos(a), pos(b));
  assert.notEqual(pos(a), pos(c));
  assert.ok(a.props.filter((p) => p.type === 'shrub').length >= 50);
});
