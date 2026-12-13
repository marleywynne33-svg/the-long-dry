// Fixes from the Milestone 2 review, each checked through the real simulation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { reachableFrom, findPath } from '../src/ai/path.js';
import { setDoorOpen } from '../src/world/doors.js';
import { hitZombie, startAttack } from '../src/systems/combat.js';
import { emitNoise } from '../src/systems/noise.js';
import { createLoop } from '../src/core/loop.js';
import { killPlayer } from '../src/systems/health.js';

const data = await loadData();
const A = data.files.combat.attacks, pc = data.files.zombies.path;
const run = (sim, s, input = emptyInput()) => { for (let i = 0; i < s * 30; i++) stepSim(sim, input, 1 / 30); };

test('new-game zombies always start somewhere they can find a way to the player', () => {
  for (let k = 0; k < 12; k++) {
    const sim = createSim(data, { seed: 'reach' + k });
    const reach = reachableFrom(sim.world, sim.world.nav, sim.player.x, sim.player.y, pc);
    assert.equal(sim.zombies.length, data.files.zombies.spawn.count);
    for (const z of sim.zombies) {
      assert.equal(reach[Math.floor(z.y) * sim.world.width + Math.floor(z.x)], 1, 'seed ' + k + ' zombie at ' + z.x.toFixed(1) + ',' + z.y.toFixed(1));
      assert.ok(findPath(sim.world, sim.world.nav, z.x, z.y, sim.player.x, sim.player.y, { bash: true }, { ...pc, maxNodes: 1e6 }), 'a route exists');
    }
  }
});

test('chasers that can never reach the player do not starve the others of route searches', () => {
  const sim = createSim(data, { seed: 'starve', scenario: 'yard', zombies: 0 });
  const p = sim.player;
  const reach = reachableFrom(sim.world, sim.world.nav, p.x, p.y, pc);
  // Four zombies somewhere the player cannot be reached from, all chasing.
  const shut = [];
  for (let y = 3; y < sim.world.height - 3 && shut.length < 4; y += 2) {
    for (let x = 3; x < sim.world.width - 3 && shut.length < 4; x += 2) {
      const i = y * sim.world.width + x;
      if (!reach[i] && !sim.world.nav.blocked[i]) shut.push([x + 0.5, y + 0.5]);
    }
  }
  for (const [x, y] of shut) { const z = addZombie(sim, x, y, 0); z.state = 'chase'; z.detection = 1; z.seesPlayer = true; z.lastSeen = { x: p.x, y: p.y, t: 0 }; }
  // One that can: behind the house, chasing where the player is.
  const z = addZombie(sim, 60.5, 49.5, 0);
  z.state = 'chase'; z.detection = 1; z.lastSeen = { x: p.x, y: p.y, t: 0 };
  const x0 = z.x, y0 = z.y;
  run(sim, 6);
  assert.ok(Math.hypot(z.x - x0, z.y - y0) > 4, 'the reachable one got going: ' + Math.hypot(z.x - x0, z.y - y0).toFixed(1) + ' m');
});

test('no hits, grabs or touches through an unbroken window', () => {
  const sim = createSim(data, { seed: 'glass', zombies: 0 });
  const w = sim.world;
  const free = (x, y) => !w.nav.blocked[y * w.width + x];
  // A window with floor on both sides; the player against the glass inside, a zombie against it outside.
  const win = w.windows.find((o) => (o.side === 'N' ? free(o.x, o.y) && free(o.x, o.y - 1) : free(o.x, o.y) && free(o.x - 1, o.y)));
  assert.ok(win, 'a window with floor on both sides');
  const p = sim.player;
  const N = win.side === 'N';
  p.x = p.prevX = N ? win.x + 0.5 : win.x + 0.3; p.y = p.prevY = N ? win.y + 0.3 : win.y + 0.5;
  const z = addZombie(sim, N ? win.x + 0.5 : win.x - 0.33, N ? win.y - 0.33 : win.y + 0.5, N ? Math.PI / 2 : 0);
  z.state = 'chase'; z.detection = 1; z.lastSeen = { x: p.x, y: p.y, t: 0 };
  const hp = p.health;
  let attacked = 0;
  sim.bus.on('zombieWindup', () => attacked++);
  run(sim, 3);
  assert.equal(p.health, hp, 'not hurt through glass');
  assert.equal(attacked, 0, 'did not even try to strike through it');
  assert.ok(win.hp < win.maxHp || z.state === 'bash', 'it went for the window instead');
});

test('the player cannot walk through zombies, and a crowd round a still player drags them down', () => {
  const sim = createSim(data, { seed: 'crowd', scenario: 'yard', zombies: 0 });
  const p = sim.player;
  const ring = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const z = addZombie(sim, p.x + Math.cos(a) * 0.62, p.y + Math.sin(a) * 0.62, a + Math.PI);
    z.state = 'idle'; z.timer = 999; z.health = 1e6;
    ring.push(z);
  }
  sim.god = true;
  const x0 = p.x, y0 = p.y;
  const walk = emptyInput(); walk.moveX = 1;
  run(sim, 1.5, walk);
  assert.ok(Math.hypot(p.x - x0, p.y - y0) < 0.6, 'hemmed in: moved ' + Math.hypot(p.x - x0, p.y - y0).toFixed(2) + ' m');
  // Standing still in the middle of the eight from the horde scenario: dragged down.
  const h = createSim(data, { seed: 'crowd', scenario: 'm2_horde8' });
  h.god = true;
  let pulled = 0;
  h.bus.on('pulledDown', () => pulled++);
  run(h, 12);
  assert.ok(pulled >= 1, 'dragged down in real play');
});

test('a door will not shut on a zombie in the doorway', () => {
  const sim = createSim(data, { seed: 'door', zombies: 0 });
  const w = sim.world, door = w.doors.find((d) => d.name === 'Front door');
  setDoorOpen(w, door, true, -1); door.anim = 1;
  const p = sim.player;
  p.x = p.prevX = 63.5; p.y = p.prevY = 61.9; p.facing = p.prevFacing = Math.PI / 2;
  const z = addZombie(sim, 63.5, 63.05, -Math.PI / 2);
  z.state = 'stunned'; z.timer = 5;
  const inp = emptyInput(); inp.interactPressed = true; inp.aim = { x: 63.5, y: 63.3 };
  stepSim(sim, inp, 1 / 30);
  assert.equal(door.open, true);
});

test('a chaser that lost sight goes to a noise at a run and keeps chasing', () => {
  const sim = createSim(data, { seed: 'noise', scenario: 'yard', zombies: 0 });
  const p = sim.player;
  p.x = p.prevX = 20; p.y = p.prevY = 100; // far off and out of sight
  const z = addZombie(sim, 62, 68, 0);
  z.state = 'chase'; z.detection = 0.9; z.lastSeen = { x: 61, y: 70, t: 0 };
  emitNoise(sim, 66, 66, 8, 'zombieBash', null);
  assert.equal(z.state, 'chase');
  assert.deepEqual([z.lastSeen.x, z.lastSeen.y], [66, 66]);
});

test('a bash ends when someone opens the door; a climbing zombie can be hit', () => {
  const sim = createSim(data, { seed: 'bash', scenario: 'm2_door_bash' });
  const z = sim.zombies[0], door = sim.world.doors.find((d) => d.name === 'Front door');
  run(sim, 2.5);
  assert.equal(z.state, 'bash');
  setDoorOpen(sim.world, door, true, -1);
  run(sim, 0.3);
  assert.notEqual(z.state, 'bash');
  // Climbing: hit it mid-climb.
  const c = addZombie(sim, 40, 100, 0);
  c.climb = { fx: 40, fy: 100, tx: 40, ty: 101, t: 0.5 };
  c.state = 'chase';
  hitZombie(sim, c, 'bat', A.bat);
  assert.equal(c.climb, null, 'knocked off the sill');
  assert.ok(c.health < c.maxHealth);
});

test('at 20x a frame stops running steps the moment time drops back to 1x', () => {
  let speed = 20, steps = 0;
  const loop = createLoop({
    stepDt: 1 / 30, maxCatchUpSteps: 5, maxFrameSeconds: 0.25, getSpeed: () => speed,
    step: () => { steps++; if (steps === 3) speed = 1; }, render: () => {}, now: () => 0, requestFrame: () => {},
  });
  loop.tick(1 / 30);
  assert.ok(steps <= 4, 'ran ' + steps + ' steps after the drop (20x would be 20)');
});

test('feeding zombies walk to the body first', () => {
  const sim = createSim(data, { seed: 'feed', scenario: 'yard', zombies: 0 });
  const p = sim.player;
  const z = addZombie(sim, p.x + 4, p.y, Math.PI);
  z.state = 'chase'; z.detection = 1;
  killPlayer(sim, z);
  run(sim, 4);
  assert.equal(z.state, 'feed');
  assert.ok(Math.hypot(z.x - p.x, z.y - p.y) <= 1.1, 'beside the body');
});

test('tired blows are judged on the stamina you had when you swung', () => {
  const sim = createSim(data, { seed: 'weak', scenario: 'yard', zombies: 0 });
  const p = sim.player;
  p.stamina = 25; // above 20 before the 9 the bat costs
  startAttack(sim, 'bat', 0);
  assert.equal(p.action.weak, false);
  assert.ok(p.stamina < 20);
  const dmg = [];
  sim.bus.on('hit', (e) => { if (!e.head) dmg.push(e.damage); });
  for (let i = 0; i < 10; i++) { const z = addZombie(sim, p.x + 1, p.y, 0); z.health = 1e6; hitZombie(sim, z, 'bat', A.bat); }
  assert.ok(Math.min(...dmg) >= 22, 'full-strength blows');
});
