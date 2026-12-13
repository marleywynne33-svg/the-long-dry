import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { toggleDoor, findReachableDoor, setDoorOpen, stepDoors } from '../src/world/doors.js';
import { isFree } from '../src/world/collision.js';

const data = await loadData();
const sim0 = () => createSim(data, { seed: 'doors' });
const byName = (sim, n) => sim.world.doors.find((d) => d.name === n);

test('a door opens away from whoever opens it', () => {
  const sim = sim0();
  const d = byName(sim, 'Front door'); // N edge at y = 63
  const inside = { x: 63.5, y: 62.6, r: 0.25 };
  assert.deepEqual(toggleDoor(sim.world, d, inside, [inside]), { ok: true, opened: true });
  assert.equal(d.swing, 1, 'swings out, onto the verandah');
  assert.ok(isFree(sim.world, inside.x, inside.y, 0.25));
  toggleDoor(sim.world, d, inside, [inside]);
  stepDoors(sim.world, 5, 0.4); // let it swing fully shut
  const outside = { x: 63.5, y: 63.4, r: 0.25 };
  toggleDoor(sim.world, d, outside, [outside]);
  assert.equal(d.swing, -1, 'swings in, into the hall');
});

test('a door reopened while still swinging shut turns back the way it was, with no jump', () => {
  const sim = sim0();
  const d = byName(sim, 'Front door');
  const inside = { x: 63.5, y: 62.6, r: 0.25 };
  toggleDoor(sim.world, d, inside, [inside]);
  stepDoors(sim.world, 5, 0.4);
  toggleDoor(sim.world, d, inside, [inside]);
  stepDoors(sim.world, 0.1, 0.4); // a quarter of the way shut
  const before = d.anim;
  const outside = { x: 63.5, y: 64.2, r: 0.25 }; // within reach, clear of the swing
  assert.deepEqual(toggleDoor(sim.world, d, outside, [outside]), { ok: true, opened: true });
  assert.equal(d.swing, 1, 'keeps its side');
  stepDoors(sim.world, 1 / 30, 0.4);
  assert.ok(d.anim > before && d.anim - before < 0.1, 'carries on smoothly from where it was');
});

test('closing refuses while you stand in the doorway; opening refuses if someone is in the swing', () => {
  const sim = sim0();
  const d = byName(sim, 'Front door');
  const me = { x: 63.5, y: 62.6, r: 0.25 };
  toggleDoor(sim.world, d, me, [me]);
  const inDoorway = { x: 63.5, y: 63.0, r: 0.25 };
  assert.deepEqual(toggleDoor(sim.world, d, inDoorway, [inDoorway]), { ok: false, reason: 'inDoorway' });
  assert.equal(d.open, true);
  setDoorOpen(sim.world, d, false, 1);
  const other = { x: 63.4, y: 63.5, r: 0.25 };
  assert.deepEqual(toggleDoor(sim.world, d, me, [me, other]), { ok: false, reason: 'blocked' });
  assert.equal(d.open, false);
});

test('you cannot reach a door through a wall', () => {
  const sim = sim0();
  const back = byName(sim, 'Back door');
  assert.equal(findReachableDoor(sim.world, 61.7, 53.0, -Math.PI / 2, 1.35), null, 'kitchen side of the hall wall');
  assert.equal(findReachableDoor(sim.world, 62.5, 52.6, -Math.PI / 2, 1.35), back, 'from the hall it works');
});

test('pressing E opens then closes the nearest door, with events; doors animate', () => {
  const sim = sim0();
  teleportPlayer(sim, 63.5, 62.5);
  sim.player.facing = Math.PI / 2;
  const events = [];
  sim.bus.on('door', (e) => events.push(e.action));
  stepSim(sim, { ...emptyInput(), interactPressed: true }, 1 / 30);
  assert.equal(byName(sim, 'Front door').open, true);
  for (let i = 0; i < 15; i++) stepSim(sim, emptyInput(), 1 / 30);
  assert.equal(byName(sim, 'Front door').anim, 1);
  stepSim(sim, { ...emptyInput(), interactPressed: true }, 1 / 30);
  assert.equal(byName(sim, 'Front door').open, false);
  assert.deepEqual(events, ['open', 'close']);
});

test('every door and gate can be opened and closed from both sides', () => {
  const sim = sim0();
  for (const d of sim.world.doors) {
    for (const side of [-1, 1]) {
      const off = 0.45 * side;
      const p = d.side === 'N' ? { x: d.x + 0.5, y: d.y + off, r: 0.25 } : { x: d.x + off, y: d.y + 0.5, r: 0.25 };
      const a = toggleDoor(sim.world, d, p, [p]);
      assert.ok(a.ok && a.opened, d.name + ' opens from side ' + side);
      const b = toggleDoor(sim.world, d, p, [p]);
      assert.ok(b.ok && !b.opened, d.name + ' closes from side ' + side);
    }
  }
});
