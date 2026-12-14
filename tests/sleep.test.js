// Sleep (Milestone 4, F): who may lie down, how fast tiredness falls, and every reason to wake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { sleepBlocked, startSleep, wake } from '../src/systems/sleep.js';
import { bedChoices } from '../src/systems/choices.js';
import { addZombie } from '../src/systems/spawn.js';
import { zombieHit } from '../src/systems/wounds.js';
import { emitNoise } from '../src/systems/noise.js';

const data = await loadData();
const S = data.files.sleep;
const DT = 1 / 30;
/** Awake beside the double bed, late at night, no zombies. */
function bedside(tired = 60) {
  const sim = createSim(data, { seed: 'sleep', zombies: 0, scenario: 'm4_sleep' });
  wake(sim, 'esc');
  sim.player.needs.tiredness = tired;
  return sim;
}
const bed = (sim, where = 'bed') => [...sim.beds.values()].filter((b) => b.where === where).sort((a, b) => Math.hypot((a.box[0] + a.box[2]) / 2 - sim.player.x, (a.box[1] + a.box[3]) / 2 - sim.player.y) - Math.hypot((b.box[0] + b.box[2]) / 2 - sim.player.x, (b.box[1] + b.box[3]) / 2 - sim.player.y))[0];
function run(sim, hours, input = {}) { for (let i = 0; i < Math.round((hours * 60) / DT); i++) { stepSim(sim, { ...emptyInput(), ...input }, DT); if (!sim.player.sleep && input.untilAwake) return; } }
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

test('the sleep numbers from the brief', () => {
  assert.deepEqual(S.fall, { bed: 12, couch: 9, floor: 6 });
  assert.equal(S.needsRate, 0.5);
  assert.deepEqual([S.minTiredness, S.maxPain, S.maxStress], [25, 70, 90]);
  assert.equal(data.files.time.speeds[S.speedIndex], 20);
});

test('refused, with the reason: not tired, a zombie in view, too much pain, too stressed, out of reach', () => {
  const sim = bedside(10), b = bed(sim), W = data.files.text.sleep.why;
  assert.equal(sleepBlocked(sim, b.id), 'notTired');
  assert.equal(bedChoices(sim, b.id).options[0].why, W.notTired);
  sim.player.needs.tiredness = 40;
  assert.equal(sleepBlocked(sim, b.id), null);
  const z = addZombie(sim, sim.player.x - 1.5, sim.player.y, 0);
  z.seenByPlayer = true;
  assert.equal(sleepBlocked(sim, b.id), 'zombieInView');
  sim.zombies.length = 0;
  sim.player.needs.pain = 70;
  assert.equal(sleepBlocked(sim, b.id), 'pain');
  sim.player.needs.pain = 0; sim.player.needs.stress = 90;
  assert.equal(sleepBlocked(sim, b.id), 'stress');
  sim.player.needs.stress = 0;
  teleportPlayer(sim, 61, 69);
  assert.equal(sleepBlocked(sim, b.id), 'outOfReach');
  const msgs = [];
  sim.bus.on('message', (e) => msgs.push(e.text));
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'sleep', id: b.id }] }, DT);
  assert.ok(msgs.includes(W.outOfReach));
});

test('in bed: 20x, tiredness falls 12 an hour, thirst and hunger at half rate; wakes rested at 1x', () => {
  const sim = bedside(60), p = sim.player;
  const msgs = [];
  sim.bus.on('message', (e) => msgs.push(e.text));
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'sleep', id: bed(sim).id }] }, DT);
  assert.ok(p.sleep);
  assert.equal(sim.clock.speedIndex, S.speedIndex);
  assert.ok(msgs.includes('You lie down on the bed.'));
  const t0 = p.needs.thirst, h0 = p.needs.hunger;
  run(sim, 2);
  near(p.needs.tiredness, 60 - 24, 0.1, 'tiredness after 2 h');
  near(p.needs.hunger - h0, 2.5, 0.05, 'hunger at half rate');
  near(p.needs.thirst - t0, 4, 0.3, 'thirst at half rate (cool night indoors)');
  run(sim, 4, { untilAwake: true });
  assert.equal(p.sleep, null, 'awake');
  assert.equal(sim.clock.speedIndex, 1, 'back to 1x');
  assert.ok(msgs.some((m) => m.startsWith('You wake rested after 5 hours')), msgs.slice(-3).join(' | '));
});

test('on the couch 9 an hour; dropping where you stand at 100 tiredness, 6 an hour on the floor', () => {
  const sim = bedside(60), p = sim.player;
  teleportPlayer(sim, 58.5, 61.5);
  const couch = bed(sim, 'couch');
  assert.ok(startSleep(sim, couch.id).ok);
  run(sim, 1);
  near(p.needs.tiredness, 51, 0.1, 'couch');
  wake(sim, 'esc');
  p.needs.tiredness = 99.99;
  const msgs = [];
  sim.bus.on('message', (e) => msgs.push(e.text));
  run(sim, 0.05);
  assert.ok(p.sleep && p.sleep.where === 'floor', 'collapsed');
  assert.ok(msgs.some((m) => m.startsWith('You cannot keep your eyes open')));
  const t = p.needs.tiredness;
  run(sim, 1);
  near(t - p.needs.tiredness, 6, 0.1, 'floor');
});

test('asleep, nothing you press moves you; a hit wakes you', () => {
  const sim = bedside(60), p = sim.player;
  startSleep(sim, bed(sim).id);
  const x = p.x;
  run(sim, 0.02, { moveX: 1, attackPressed: true });
  assert.equal(p.x, x);
  assert.ok(p.sleep);
  const msgs = [];
  sim.bus.on('message', (e) => msgs.push(e.text));
  zombieHit(sim, addZombie(sim, p.x - 0.7, p.y, 0));
  assert.equal(p.sleep, null);
  assert.equal(sim.clock.speedIndex, 1);
  assert.ok(msgs.includes(data.files.text.sleep.woke.hurt));
});

test('a noise louder than a walk that reaches you wakes you; a footstep or a far, muffled one does not', () => {
  const sim = bedside(60), p = sim.player, R = data.files.noise.radius;
  startSleep(sim, bed(sim).id);
  emitNoise(sim, p.x + 1, p.y, R.walkStep, 'walkStep');
  assert.ok(p.sleep, 'a footstep does not');
  emitNoise(sim, p.x + 30, p.y + 30, R.zombieBash, 'zombieBash');
  assert.ok(p.sleep, 'too far');
  emitNoise(sim, 63.5, 70, R.zombieBash, 'zombieBash');
  assert.ok(p.sleep, 'out in the yard, through the walls');
  emitNoise(sim, p.x - 2, p.y, R.zombieBash, 'zombieBash');
  assert.equal(p.sleep, null, 'a bash in the room');
});

test('Esc wakes you; a need reaching its worst wakes you; the log says why each time', () => {
  const sim = bedside(60), p = sim.player;
  const msgs = [];
  sim.bus.on('message', (e) => msgs.push(e.text));
  startSleep(sim, bed(sim).id);
  run(sim, 0.5);
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'wake' }] }, DT);
  assert.equal(p.sleep, null);
  assert.ok(msgs.some((m) => m.startsWith('You get up after')), msgs.slice(-2).join(' | '));
  startSleep(sim, bed(sim).id);
  p.needs.thirst = 89.99;
  run(sim, 0.2);
  assert.equal(p.sleep, null);
  assert.ok(msgs.includes(data.files.text.sleep.woke.need.thirst));
});

test('the same seed and the same night give the same morning', () => {
  const night = () => {
    const sim = createSim(data, { seed: 'night', scenario: 'm4_sleep' });
    run(sim, 3);
    return JSON.stringify([sim.player.needs, sim.player.sleep, sim.zombies.map((z) => [z.x, z.y, z.state])]);
  };
  assert.equal(night(), night());
});

test('a newspaper or cards: 20 s, boredom -30, then not again for an hour; nothing used up', async () => {
  const { makeItem } = await import('../src/entities/items.js');
  const { itemChoices } = await import('../src/systems/choices.js');
  const sim = bedside(10), p = sim.player;
  const paper = makeItem(sim, 'newspaper'); p.inv.push(paper);
  p.needs.boredom = 60;
  const read = () => itemChoices(sim, 'inv', paper).options.find((o) => o.label === 'Read it');
  assert.ok(read().ok);
  stepSim(sim, { ...emptyInput(), commands: read().cmds }, DT);
  for (let i = 0; i < 30 * 19; i++) stepSim(sim, emptyInput(), DT);
  assert.ok(p.needs.boredom > 50, 'not yet');
  for (let i = 0; i < 30 * 2; i++) stepSim(sim, emptyInput(), DT);
  near(p.needs.boredom, 30, 1, 'boredom after reading');
  assert.ok(p.inv.includes(paper));
  assert.equal(read().ok, false);
  assert.equal(read().why, data.files.text.inventory.why.doneLately);
  run(sim, 1);
  assert.ok(read().ok, 'an hour later');
});

test('how long you slept reads naturally', () => {
  const sim = bedside(60), p = sim.player;
  const msgs = [];
  sim.bus.on('message', (e) => msgs.push(e.text));
  startSleep(sim, bed(sim).id);
  run(sim, 1 / 60);
  wake(sim, 'esc');
  assert.equal(msgs[msgs.length - 1], 'You get up after a minute.');
  startSleep(sim, bed(sim).id);
  run(sim, 0.5);
  wake(sim, 'esc');
  assert.equal(msgs[msgs.length - 1], 'You get up after 30 minutes.');
  startSleep(sim, bed(sim).id);
  run(sim, 1);
  wake(sim, 'esc');
  assert.equal(msgs[msgs.length - 1], 'You get up after an hour.');
  assert.ok(p.needs.tiredness < 60);
});

test('review fixes: getting worse wakes you (no bleeding to death asleep); no lying down with a need at its worst', async () => {
  const { addWound } = await import('../src/systems/wounds.js');
  const { updateStages } = await import('../src/systems/needs.js');
  const sim = bedside(80), p = sim.player;
  addWound(sim, 'neck', 'laceration');
  assert.ok(startSleep(sim, bed(sim).id).ok);
  const woke = [];
  sim.bus.on('woke', (e) => woke.push(e.reason));
  run(sim, 3, { untilAwake: true });
  assert.equal(p.dead, false);
  assert.deepEqual(woke, ['weak'], 'woke as the bleeding took hold');
  assert.equal(sim.clock.speedIndex, 1);
  const s2 = bedside(80);
  s2.player.needs.thirst = 95; updateStages(s2);
  assert.equal(sleepBlocked(s2, bed(s2).id), 'need_thirst');
  assert.equal(bedChoices(s2, bed(s2).id).options[0].why, data.files.text.sleep.why.need_thirst);
});
