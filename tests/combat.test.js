// Fighting and the body: damage, head hits, stamina, weapon wear, knockback against walls, being
// dragged down, death and a clean restart, and the same seed giving the same run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { startAttack, hitZombie, fKind } from '../src/systems/combat.js';
import { hurtPlayer } from '../src/systems/health.js';
import { stepBody, contacts } from '../src/systems/body.js';
import { giveWeapon, itemInReach, pickUp } from '../src/systems/items.js';
import { isFree } from '../src/world/collision.js';
import { segmentBlocked } from '../src/world/lineofsight.js';

const data = await loadData();
const C = data.files.combat, A = C.attacks;
const fresh = (opts = {}) => createSim(data, { seed: 'combat', zombies: 0, ...opts });

function steps(sim, n, input = emptyInput()) { for (let i = 0; i < n; i++) stepSim(sim, input, 1 / 30); }

test('a bat swing: wind-up, a 0.1 s strike that lands, recovery; damage in range; noise of 8 m', () => {
  const sim = fresh({ scenario: 'yard' }); // out in the front yard, nothing in the way
  const p = sim.player;
  giveWeapon(sim, 'bat');
  const z = addZombie(sim, p.x + 1.0, p.y, Math.PI);
  z.state = 'idle'; z.timer = 99; z.health = z.maxHealth = 500;
  const noises = [], hits = [];
  sim.bus.on('noise', (e) => noises.push(e)); sim.bus.on('hit', (e) => hits.push(e));
  const inp = emptyInput(); inp.attackPressed = true; inp.aim = { x: z.x, y: z.y };
  stepSim(sim, inp, 1 / 30);
  assert.equal(p.action.kind, 'bat');
  assert.equal(hits.length, 0, 'nothing during the wind-up');
  steps(sim, Math.ceil((A.bat.windup + C.activeSeconds) * 30) + 1);
  assert.equal(hits.length, 1, 'one hit');
  const dmg = hits[0].damage;
  assert.ok((dmg >= 22 && dmg <= 30) || (hits[0].head && dmg >= 44 && dmg <= 60), 'damage ' + dmg);
  assert.ok(noises.some((n) => n.kind === 'meleeHit' && n.radius === 8));
  steps(sim, Math.ceil(A.bat.recover * 30) + 2);
  assert.equal(p.action, null, 'ready again after recovering');
});

test('head hits: about 10% of weapon hits, for double damage', () => {
  const sim = fresh();
  let heads = 0, n = 2000;
  sim.bus.on('hit', (e) => { if (e.head) heads++; });
  for (let i = 0; i < n; i++) {
    const z = addZombie(sim, sim.player.x + 1, sim.player.y, Math.PI);
    z.health = 1e6;
    hitZombie(sim, z, 'bat', A.bat);
    sim.zombies.pop();
  }
  assert.ok(heads > n * 0.07 && heads < n * 0.13, heads + ' head hits in ' + n);
});

test('stamina: running costs 6/s; rest recovers 8/s still, 4/s walking; under 20 damage halves', () => {
  const sim = fresh();
  const p = sim.player;
  p.stamina = 50; p.moving = true; p.mode = 'run';
  stepBody(sim, 1);
  assert.ok(Math.abs(p.stamina - 44) < 1e-9);
  p.mode = 'walk'; stepBody(sim, 1);
  assert.ok(Math.abs(p.stamina - 48) < 1e-9);
  p.moving = false; stepBody(sim, 1);
  assert.ok(Math.abs(p.stamina - 56) < 1e-9);
  // Weak blows below 20.
  const dmg = [];
  sim.bus.on('hit', (e) => { if (!e.head) dmg.push(e.damage); });
  for (const st of [100, 10]) {
    p.stamina = st;
    for (let i = 0; i < 40; i++) { const z = addZombie(sim, p.x + 1, p.y, 0); z.health = 1e6; sim.skills.xp = {}; hitZombie(sim, z, 'bat', A.bat); sim.zombies.pop(); }
  }
  const strong = dmg.slice(0, 20), weak = dmg.slice(-20);
  assert.ok(Math.max(...weak) <= 15 && Math.min(...strong) >= 22, 'half damage when tired');
});

test('an attack that costs more stamina than you have still happens, 1.5 times slower', () => {
  const sim = fresh();
  const p = sim.player;
  p.stamina = 3;
  assert.equal(startAttack(sim, 'bat', 0), true);
  assert.ok(Math.abs(p.action.windup - A.bat.windup * 1.5) < 1e-9);
  assert.ok(Math.abs(p.action.recover - A.bat.recover * 1.5) < 1e-9);
  assert.equal(p.stamina, 0);
});

test('run dry and you cannot run again until stamina is back to 20', () => {
  const sim = fresh();
  const p = sim.player;
  p.stamina = 6;
  const run = emptyInput(); run.moveY = -1; run.run = true;
  steps(sim, 20, run);
  assert.ok(p.winded, 'winded under 5');
  steps(sim, 2, run);
  assert.equal(p.mode, 'walk', 'no running while winded');
  steps(sim, 30 * 5, emptyInput());
  assert.ok(p.stamina >= 20 && !p.winded, 'recovered at 20');
});

test('the bat breaks after 40 hits, the picket after 15; fists never break', () => {
  for (const [type, n] of [['bat', 40], ['picket', 15]]) {
    const sim = fresh();
    giveWeapon(sim, type);
    const broke = [];
    sim.bus.on('weaponBroke', (e) => broke.push(e));
    for (let i = 0; i < n; i++) {
      assert.ok(sim.player.weapon, type + ' still whole before hit ' + (i + 1));
      const z = addZombie(sim, sim.player.x + 1, sim.player.y, 0); z.health = 1e6;
      hitZombie(sim, z, C.weapons[type].attack, A[C.weapons[type].attack]);
    }
    assert.equal(sim.player.weapon, null);
    assert.equal(broke.length, 1);
  }
});

test('E picks up the bat from the verandah and puts down what was in hand', () => {
  const sim = createSim(data, { seed: 'combat', zombies: 0 });
  const bat = sim.items.find((i) => i.type === 'bat');
  const p = sim.player;
  p.x = p.prevX = bat.x - 0.6; p.y = p.prevY = bat.y; p.facing = 0;
  assert.equal(itemInReach(sim), bat);
  giveWeapon(sim, 'picket');
  pickUp(sim, bat);
  assert.equal(p.weapon.type, 'bat');
  assert.ok(sim.items.some((i) => i.type === 'picket'), 'the picket is on the ground now');
});

test('knockback never pushes a zombie through a wall or a closed door', () => {
  const sim = fresh();
  const door = sim.world.doors.find((d) => d.name === 'Front door');
  // Player outside on the verandah, zombie right against the closed front door.
  const p = sim.player;
  p.x = p.prevX = door.x + 0.5; p.y = p.prevY = door.y + 1.25;
  const z = addZombie(sim, door.x + 0.5, door.y + 0.4, Math.PI / 2);
  z.health = 1e6;
  for (let i = 0; i < 5; i++) { hitZombie(sim, z, 'shove', { ...A.shove, knockback: 3 }); steps(sim, 8); }
  assert.ok(z.y > door.y, 'still outside');
  assert.ok(isFree(sim.world, z.x, z.y, z.r - 0.01), 'not inside the wall');
  assert.equal(segmentBlocked(sim.world, p.x, p.y, z.x, z.y, 'move'), false);
});

test('three in contact for 1.5 s drag you down; down you take 1.5x; F shoves them off; 1.5 s to stand', () => {
  const sim = fresh({ scenario: 'yard' });
  const p = sim.player;
  const zs = [0, 2.1, 4.2].map((a) => addZombie(sim, p.x + Math.cos(a) * 0.6, p.y + Math.sin(a) * 0.6, a + Math.PI));
  for (const z of zs) { z.state = 'chase'; z.health = 1e6; }
  assert.equal(contacts(sim), 3);
  for (let i = 0; i < 44; i++) stepBody(sim, 1 / 30);
  assert.equal(p.down, false, 'not yet at 1.47 s');
  for (let i = 0; i < 3; i++) stepBody(sim, 1 / 30);
  assert.equal(p.down, true, 'down at 1.5 s');
  const before = p.health;
  hurtPlayer(sim, 10, zs[0]);
  assert.equal(before - p.health, 15, 'one and a half times the damage');
  assert.equal(fKind(sim), 'shoveOff');
  const inp = emptyInput(); inp.shovePressed = true;
  stepSim(sim, inp, 1 / 30);
  assert.ok(p.standT > 0, 'getting up');
  for (let i = 0; i < 46; i++) stepBody(sim, 1 / 30);
  assert.equal(p.down, false, 'on your feet after 1.5 s');
});

test('death: health 0 kills; zombies nearby feed; the record ends "You died."; restart is clean', () => {
  const sim = createSim(data, { seed: 'death', scenario: 'm2_horde8' });
  let died = 0;
  sim.bus.on('playerDied', () => died++);
  steps(sim, 30 * 20);
  assert.equal(sim.player.dead, true);
  assert.equal(died, 1);
  assert.ok(sim.zombies.some((z) => z.state === 'feed'));
  assert.equal(sim.log[sim.log.length - 1].text, 'You died.');
  assert.ok(sim.death && sim.death.minutes > 0);
  // Try again with the same seed: a fresh world, same start.
  const again = createSim(data, { seed: 'death', scenario: 'm2_horde8' });
  assert.equal(again.player.dead, false);
  assert.equal(again.player.health, 100);
  assert.equal(again.stats.kills, 0);
  assert.equal(again.log.length, 0);
  assert.deepEqual(again.zombies.map((z) => [z.x, z.y, z.health, z.state]), createSim(data, { seed: 'death', scenario: 'm2_horde8' }).zombies.map((z) => [z.x, z.y, z.health, z.state]));
  assert.ok(again.world.doors.every((d) => !d.broken && d.hp === d.maxHp));
});

test('the same seed and the same input give exactly the same run', () => {
  const run = () => {
    const sim = createSim(data, { seed: 'same', scenario: 'm2_horde8' });
    for (let i = 0; i < 30 * 8; i++) {
      const inp = emptyInput();
      inp.moveX = Math.sin(i / 20); inp.moveY = Math.cos(i / 31); inp.run = i % 90 < 40;
      inp.attackPressed = i % 17 === 0; inp.shovePressed = i % 53 === 0;
      inp.aim = { x: sim.player.x + 1, y: sim.player.y + 0.3 };
      stepSim(sim, inp, 1 / 30);
    }
    return JSON.stringify({ p: [sim.player.x, sim.player.y, sim.player.health, sim.player.stamina], z: sim.zombies.map((z) => [z.x, z.y, z.health, z.state]), log: sim.log });
  };
  assert.equal(run(), run());
});
