/**
 * Writes tests/fixtures/save_v<FORMAT>.json: a real save file of the current format. Format 1 was made on the
 * old one-house map; from format 2 it is a short game in the town of Carrow Creek (explored ground, markers, a crowd
 * with dormant and awake zombies), which only changes by data edits that keep old saves loadable. Run it ONCE when a new save
 * format is introduced and commit the file; never regenerate an old one: its whole point is to be old.
 * Usage: node tools/make-save-fixture.mjs
 */
import { writeFileSync } from 'node:fs';
import { loadData } from '../tests/helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addWound } from '../src/systems/wounds.js';
import { makeItem } from '../src/entities/items.js';
import { cancelActions } from '../src/systems/actions.js';
import { SaveManager } from '../src/save/saves.js';
import { createMemoryStore } from '../src/save/store.js';
import { FORMAT } from '../src/save/format.js';
import { teleportPlayer } from '../src/systems/sim.js';
import { addMarker } from '../src/systems/explore.js';

const data = await loadData();
const town = FORMAT >= 2;
const sim = town ? createSim(data, { seed: 'fixture', zombies: 60, scenario: 'new_town' }) : createSim(data, { seed: 'fixture', zombies: 8, scenario: 'start' });
sim.god = true;
addWound(sim, 'leftArm', 'scratch', { cause: 'zombies' });
sim.player.inv.push(makeItem(sim, 'tinned_beans', { qty: 2 }), makeItem(sim, 'bandage'));
for (let i = 0; i < 1200; i++) {
  if (town && i === 300) teleportPlayer(sim, 160, 124);
  if (town && i === 700) teleportPlayer(sim, 100, 150);
  const q = emptyInput();
  q.moveX = Math.sin(i / 41) > 0.2 ? 1 : 0; q.moveY = Math.cos(i / 59) > 0.2 ? 1 : 0; q.attackPressed = i % 23 === 0; q.aim = { x: sim.player.x + 1, y: sim.player.y };
  stepSim(sim, q, 1 / 30);
}
if (town) { addMarker(sim, 150, 120, { note: 'Tools here', colour: '#e2b93b', shape: 'circle' }); addMarker(sim, 163, 138, { note: 'Foodmart', colour: '#c0392b', shape: 'square' }); }
sim.god = false;
cancelActions(sim, 'esc'); sim.player.action = null;
const store = createMemoryStore();
const mgr = new SaveManager({ store, data, now: () => '2026-12-14T10:00:00.000Z' });
await mgr.save(1, sim, { permadeath: true, id: 'fixture-game' });
const file = await mgr.exportSlot(1);
const path = 'tests/fixtures/save_v' + FORMAT + '.json';
writeFileSync(path, file.text);
console.log('wrote', path, (file.text.length / 1024).toFixed(0), 'KB;', 'tick', sim.tick, 'minutes', sim.clock.minutes.toFixed(2), 'player', sim.player.x.toFixed(3), sim.player.y.toFixed(3));
