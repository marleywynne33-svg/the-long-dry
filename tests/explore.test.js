// The map's memory (Milestone 5, G): explored ground, names you have learnt and markers, kept in the save.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { addMarker, editMarker, removeMarker, revealAll, reveal } from '../src/systems/explore.js';
import { snapshotSim, restoreSim } from '../src/save/snapshot.js';
import { readFileSync } from 'node:fs';
import { SaveManager } from '../src/save/saves.js';
import { createMemoryStore } from '../src/save/store.js';

const data = await loadData();
const make = (seed = 'explore') => createSim(data, { seed, scenario: 'new_town', zombies: 0 });
const count = (sim) => sim.explored.reduce((n, v) => n + v, 0);
const run = (sim, n) => { const i = emptyInput(); for (let k = 0; k < n; k++) stepSim(sim, i, 1 / 30); };

test('you start having seen only what is round you; walking reveals more, a disc at a time', () => {
  const sim = make();
  const c = data.files.mapscreen.cell, r = data.files.mapscreen.revealRadius;
  const start = count(sim);
  assert.ok(start > 0 && start * c * c < Math.PI * r * r * 1.3, 'about a disc of radius ' + r + ' m: ' + start * c * c + ' m2');
  const cx = Math.floor(sim.player.x / c), cy = Math.floor(sim.player.y / c);
  assert.equal(sim.explored[cy * sim.exploredCols + cx], 1, 'your own cell');
  assert.equal(sim.explored[0], 0, 'the far corner');
  teleportPlayer(sim, 160, 124); run(sim, 10);
  assert.ok(count(sim) > start * 1.9, 'a second disc');
  const before = count(sim);
  run(sim, 30);
  assert.equal(count(sim), before, 'standing still reveals nothing more');
});

test('a building shows its name only once you have been close; far ones stay unnamed', () => {
  const sim = make();
  assert.ok(!sim.known.includes('foodmart'));
  teleportPlayer(sim, 163.5, 129.5); run(sim, 10);
  assert.ok(sim.known.includes('foodmart'), 'the foodmart is known from its front door');
  assert.ok(!sim.known.includes('school'), 'the school is 70 m away');
  assert.ok(!sim.known.includes('kerrigan_house'), 'a farm across the map is not');
});

test('markers: add, edit and delete, with limits and plain text only', () => {
  const sim = make();
  const m = addMarker(sim, 150, 120, { note: 'Tools here', colour: '#c0392b', shape: 'square' });
  assert.deepEqual([m.note, m.colour, m.shape, m.id], ['Tools here', '#c0392b', 'square', 1]);
  assert.equal(addMarker(sim, -5, 10), null, 'off the map');
  const big = addMarker(sim, 10, 10, { note: '<b>' + 'x'.repeat(100) + '</b>', colour: 'red', shape: 'star' });
  assert.ok(big.note.length <= data.files.mapscreen.markers.noteMax && !/[<>]/.test(big.note), 'cleaned and cut');
  assert.equal(big.colour, data.files.mapscreen.markers.colours[0], 'an unknown colour falls back');
  assert.ok(editMarker(sim, m.id, { note: 'Chemist', shape: 'diamond' }));
  assert.deepEqual([sim.markers[0].note, sim.markers[0].shape, sim.markers[0].colour], ['Chemist', 'diamond', '#c0392b']);
  assert.ok(removeMarker(sim, m.id) && !removeMarker(sim, m.id));
  assert.equal(sim.markers.length, 1);
  for (let i = 0; i < 100; i++) addMarker(sim, 20 + i, 20);
  assert.equal(sim.markers.length, data.files.mapscreen.markers.max);
});

test('explored ground, names and markers are saved and come back exactly', () => {
  const a = make();
  teleportPlayer(a, 163.5, 129.5); run(a, 20);
  teleportPlayer(a, 220, 100); run(a, 20);
  addMarker(a, 150, 120, { note: 'Tools here', colour: '#3f7fbf', shape: 'triangle' });
  const st = JSON.parse(JSON.stringify(snapshotSim(a)));
  const b = make();
  restoreSim(b, st);
  assert.deepEqual([...b.explored], [...a.explored]);
  assert.deepEqual(b.known, a.known);
  assert.deepEqual(b.markers, a.markers);
  assert.equal(b.nextMarker, a.nextMarker);
  assert.ok(count(b) > 0 && b.known.length >= 2);
});

test('reveal map shows everything', () => {
  const sim = make();
  revealAll(sim);
  assert.equal(count(sim), sim.explored.length);
  assert.equal(sim.known.length, sim.world.buildings.length);
  assert.equal(reveal(sim, 100, 100, 10), 0);
});

test('a format-1 save (from before the map screen) loads with nothing explored and no markers', async () => {
  const text = readFileSync(new URL('./fixtures/save_v1.json', import.meta.url), 'utf8');
  const store = createMemoryStore();
  const mgr = new SaveManager({ store, data });
  await mgr.importText(text, 2);
  const r = await mgr.load(2);
  assert.ok(r.sim.explored instanceof Uint8Array && r.sim.explored.length > 0);
  assert.deepEqual([r.sim.known, r.sim.markers], [[], []]);
  addMarker(r.sim, 30, 30, { note: 'ok' });
  assert.equal(r.sim.markers.length, 1);
});

test('the debug damaged-save tool leaves the newest save unreadable and the backup whole', async () => {
  const sim = make('damage');
  const store = createMemoryStore();
  const mgr = new SaveManager({ store, data });
  const game = { permadeath: false, id: 'g1' };
  await mgr.save(1, sim, game);
  await mgr.damage(1);
  const slots = await mgr.slots();
  assert.equal(slots[0].status, 'backup', 'the slot list says the newest is damaged and the backup is in use');
  const r = await mgr.load(1);
  assert.equal(r.usedBackup, true);
  assert.equal(r.sim.tick, sim.tick);
});
