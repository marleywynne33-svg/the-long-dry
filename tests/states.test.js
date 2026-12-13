// Every zombie state transition in the table in ARCHITECTURE.md, driven through the real simulation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { emitNoise } from '../src/systems/noise.js';
import { lineOfSight } from '../src/ai/senses.js';
import { hitZombie } from '../src/systems/combat.js';
import { killPlayer } from '../src/systems/health.js';
import { setDoorOpen } from '../src/world/doors.js';

const data = await loadData();
const A = data.files.combat.attacks;

function world() {
  const sim = createSim(data, { seed: 'states', zombies: 0 });
  sim.clock.minutes = 12 * 60;
  return sim;
}

/** Open ground with a clear line east (see senses.test.js). */
function openGround(sim) {
  for (let y = 20; y < 110; y += 3) for (let x = 10; x < 100; x += 3) {
    if (!teleportPlayer(sim, x, y)) continue;
    if (Math.abs(sim.player.x - x) > 0.01 || Math.abs(sim.player.y - y) > 0.01) continue;
    if (lineOfSight(sim.world, x, y, x + 16, y) && lineOfSight(sim.world, x, y + 0.4, x + 16, y + 0.4) && lineOfSight(sim.world, x, y - 0.4, x + 16, y - 0.4)) return { x, y };
  }
  throw new Error('no open ground');
}

function run(sim, seconds, until, input = emptyInput()) {
  for (let i = 0; i < seconds * 30; i++) {
    stepSim(sim, input, 1 / 30);
    if (until && until()) return true;
  }
  return false;
}

/** Park the player far away and out of sight so zombies act alone. */
function away(sim, g) { sim.player.x = sim.player.prevX = g.x - 40; sim.player.y = sim.player.prevY = g.y; }

test('idle -> wander when its timer runs out; wander -> idle on arrival', () => {
  const sim = world(); const g = openGround(sim); away(sim, g);
  const z = addZombie(sim, g.x + 5, g.y, 0);
  z.state = 'idle'; z.timer = 0.1;
  assert.ok(run(sim, 1, () => z.state === 'wander'), 'starts wandering');
  assert.ok(run(sim, 30, () => z.state === 'idle'), 'stops when it gets there');
});

test('idle -> investigate on hearing a noise; investigate -> searching -> idle', () => {
  const sim = world(); const g = openGround(sim); away(sim, g);
  const z = addZombie(sim, g.x + 5, g.y, 0);
  z.state = 'idle'; z.timer = 99;
  emitNoise(sim, g.x + 8, g.y, 6, 'walkStep');
  assert.equal(z.state, 'investigate');
  assert.ok(run(sim, 10, () => z.searching), 'reaches the spot and starts searching');
  const until = z.searchUntil;
  assert.ok(until - sim.time >= 30 - 1e-6 && until - sim.time <= 90 + 1e-6, 'searches 30 to 90 s');
  assert.ok(run(sim, 95, () => z.state === 'idle' || z.state === 'wander'), 'gives up and goes back to wandering');
  const d = Math.hypot(z.x - (g.x + 8), z.y - g.y);
  assert.ok(d <= 8, 'stayed near the search spot: ' + d.toFixed(1));
});

test('wander -> investigate when the meter passes 0.35 -> chase at 1 (with one alert cry)', () => {
  const sim = world(); const g = openGround(sim);
  const z = addZombie(sim, g.x + 12, g.y, Math.PI);
  // Wandering toward the player's side, so it is looking their way.
  z.state = 'wander'; z.goal = { x: g.x + 7, y: g.y + 0.5 }; z.goalKind = 'wander';
  const cries = []; sim.bus.on('zombieCry', (e) => cries.push(e));
  assert.ok(run(sim, 5, () => z.state === 'investigate'), 'turns to investigate');
  assert.ok(z.detection >= 0.35 && z.detection < 1);
  assert.ok(run(sim, 5, () => z.state === 'chase'), 'then chases');
  assert.equal(cries.length, 1);
});

test('chase -> attack in reach -> chase after the strike (with cooldown); at most 4 attack at once', () => {
  const sim = world(); const g = openGround(sim);
  sim.god = true;
  const zs = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const z = addZombie(sim, g.x + Math.cos(a) * 0.62, g.y + Math.sin(a) * 0.62, a + Math.PI);
    z.state = 'chase'; z.detection = 1; z.lastSeen = { x: g.x, y: g.y, t: 0 };
    zs.push(z);
  }
  let most = 0, sawAttack = false, sawCooldown = false;
  run(sim, 4, () => {
    const n = zs.filter((z) => z.state === 'attack').length;
    most = Math.max(most, n);
    if (n) sawAttack = true;
    if (zs.some((z) => z.state === 'chase' && z.cooldown > 0)) sawCooldown = true;
    return false;
  });
  assert.ok(sawAttack && sawCooldown);
  assert.ok(most <= data.files.zombies.attack.maxAttackers, 'at most 4 at once, saw ' + most);
});

test('chase -> investigate where it last saw the player once it loses them', () => {
  const sim = world(); const g = openGround(sim);
  const z = addZombie(sim, g.x + 6, g.y, Math.PI);
  z.state = 'chase'; z.detection = 1; z.lastSeen = { x: g.x, y: g.y, t: 0 };
  away(sim, g);
  assert.ok(run(sim, 10, () => z.state === 'investigate'), 'goes to look');
  assert.ok(Math.hypot(z.goal ? z.goal.x - g.x : 0, z.goal ? z.goal.y - g.y : 0) < 1 || z.searching);
});

test('chase -> bash at a closed door -> back to chasing once it breaks', () => {
  const sim = createSim(data, { seed: 'states', scenario: 'm2_door_bash' });
  const z = sim.zombies[0];
  assert.ok(run(sim, 3, () => z.state === 'bash'), 'starts bashing the front door');
  const door = sim.world.doors.find((d) => d.name === 'Front door');
  assert.ok(run(sim, 30, () => door.broken), 'the door breaks');
  assert.ok(door.hp === 0 && door.open);
  assert.ok(run(sim, 2, () => z.state === 'chase' || z.state === 'attack' || z.state === 'investigate'), 'gets on with it: ' + z.state);
});

test('any awake state -> stunned when hit -> chase; -> down when knocked over -> gets up -> chase', () => {
  const sim = world(); const g = openGround(sim);
  const z = addZombie(sim, g.x + 0.9, g.y, Math.PI);
  z.state = 'idle'; z.timer = 99; z.health = z.maxHealth = 500;
  hitZombie(sim, z, 'punch', A.punch);
  assert.equal(z.state, 'stunned');
  assert.ok(run(sim, 1, () => z.state === 'chase'), 'staggers, then comes on');
  hitZombie(sim, z, 'shove', { ...A.shove, knockdown: 1 });
  assert.equal(z.state, 'down');
  assert.ok(z.timer >= 2.5 && z.timer <= 4);
  sim.god = true;
  assert.ok(run(sim, 6, () => z.state !== 'down'), 'gets up');
  assert.equal(z.state, 'chase');
});

test('any -> dead when health runs out; dead stays dead', () => {
  const sim = world(); const g = openGround(sim);
  const z = addZombie(sim, g.x + 0.9, g.y, Math.PI);
  z.health = 10;
  hitZombie(sim, z, 'bat', { ...A.bat, damage: [30, 30] });
  assert.equal(z.state, 'dead');
  run(sim, 2);
  assert.equal(z.state, 'dead');
  assert.equal(sim.stats.kills, 1);
});

test('chase / attack -> feed once the player is dead; far-off ones do not', () => {
  const sim = world(); const g = openGround(sim);
  const near = addZombie(sim, g.x + 1, g.y, Math.PI);
  near.state = 'chase'; near.detection = 1;
  const far = addZombie(sim, g.x + 40, g.y, Math.PI);
  far.state = 'chase'; far.detection = 1;
  killPlayer(sim, near);
  run(sim, 0.5);
  assert.equal(near.state, 'feed');
  assert.notEqual(far.state, 'feed');
});

test('investigate -> bash a closed window when that is the way to the noise; climbing through when broken', () => {
  // Make doors far too costly so the route goes through the window, not round to a door.
  const d2 = structuredClone(data);
  d2.files.zombies.path.closedDoorCost = 1e6;
  const sim = createSim(d2, { seed: 'states', zombies: 0 });
  // A window on the house with open ground outside it.
  const w = sim.world;
  // A window with clear floor on both sides (not one with a kitchen bench under it).
  const free = (x, y) => x >= 0 && y >= 0 && !w.nav.blocked[y * w.width + x];
  const win = w.windows.find((x) => (x.side === 'N'
    ? free(x.x, x.y - 1) && free(x.x, x.y) && free(x.x, x.y + 1) && free(x.x, x.y - 2)
    : free(x.x - 1, x.y) && free(x.x, x.y) && free(x.x + 1, x.y) && free(x.x - 2, x.y)) && x.z === 0);
  assert.ok(win, 'a clear window exists');
  const out = win.side === 'N' ? { x: win.x + 0.5, y: win.y - 1.2 } : { x: win.x - 1.2, y: win.y + 0.5 };
  const inn = win.side === 'N' ? { x: win.x + 0.5, y: win.y + 1.5 } : { x: win.x + 1.5, y: win.y + 0.5 };
  for (const d of w.doors) setDoorOpen(w, d, false, d.swing);
  sim.player.x = sim.player.prevX = 5; sim.player.y = sim.player.prevY = 5;
  const z = addZombie(sim, out.x, out.y, 0);
  z.state = 'investigate'; z.goal = inn; z.goalKind = 'noise';
  assert.ok(run(sim, 10, () => z.state === 'bash'), 'bashes the window: ' + z.state);
  assert.ok(run(sim, 20, () => win.broken), 'the glass breaks');
  assert.ok(run(sim, 3, () => !!z.climb), 'starts climbing through');
  assert.ok(run(sim, 4, () => !z.climb), 'gets through in about 2 s');
  const inside = win.side === 'N' ? z.y > win.y : z.x > win.x;
  assert.ok(inside, 'ends up inside');
});

test('a zombie put in a state without a destination (wander, investigate) copes instead of failing', () => {
  const sim = world(); const g = openGround(sim); away(sim, g);
  const a = addZombie(sim, g.x + 5, g.y, 0); a.state = 'wander'; a.goal = null;
  const b = addZombie(sim, g.x + 8, g.y, 0); b.state = 'investigate'; b.goal = null;
  run(sim, 2);
  assert.ok(['wander', 'idle'].includes(a.state));
  assert.equal(b.state, 'idle');
});

test('investigate -> bash -> back to investigating once the door gives way', () => {
  const sim = createSim(data, { seed: 'states', scenario: 'm2_door_bash' });
  // Swap the chasers for one zombie that only heard something inside.
  sim.zombies.length = 0;
  sim.player.x = sim.player.prevX = 5; sim.player.y = sim.player.prevY = 5;
  const z = addZombie(sim, 63.5, 64.2, -Math.PI / 2);
  z.state = 'investigate'; z.goal = { x: 63.5, y: 60.5 }; z.goalKind = 'noise';
  assert.ok(run(sim, 4, () => z.state === 'bash'), 'bashes the front door: ' + z.state);
  const door = sim.world.doors.find((d) => d.name === 'Front door');
  assert.ok(run(sim, 20, () => door.broken), 'breaks it on its own');
  assert.ok(run(sim, 1, () => z.state === 'investigate'), 'back to investigating: ' + z.state);
});

test('stunned, down and bashing zombies near the body all turn to feeding', () => {
  const sim = world(); const g = openGround(sim);
  const a = addZombie(sim, g.x + 1.2, g.y, Math.PI); a.state = 'stunned'; a.timer = 0.2;
  const b = addZombie(sim, g.x - 1.2, g.y, 0); b.state = 'down'; b.timer = 0.2; b.getUp = 0;
  const c = addZombie(sim, g.x, g.y + 1.4, 0); c.state = 'bash'; c.bash = null;
  killPlayer(sim, a);
  run(sim, 3);
  for (const z of [a, b, c]) assert.equal(z.state, 'feed', 'from ' + z.prevState);
});
