// Death in Milestone 4 (G): every cause has its own sentence and its own last five events.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { deathSummary } from '../src/systems/eventlog.js';
import { addWound } from '../src/systems/wounds.js';
import { startInfection } from '../src/systems/illness.js';
import { updateStages } from '../src/systems/needs.js';

const data = await loadData();
const DT = 1 / 30;
const C = data.files.text.death.causes;
const fresh = (scenario = 'inside') => createSim(data, { seed: 'death4', zombies: 0, scenario });
/** Run until dead (or the hours run out); returns the hours it took. */
function untilDead(sim, maxHours, awake = false) {
  for (let i = 0; i < Math.round((maxHours * 60) / DT); i++) {
    if (awake) sim.player.needs.tiredness = 0;
    stepSim(sim, emptyInput(), DT);
    if (sim.player.dead) return (i * DT) / 60;
  }
  return Infinity;
}
const starts = (s, line) => s.cause.startsWith(line.split(' {place}')[0].replace('{place}', ''));

test('ignore thirst and die: about 22.5 hours to Dehydrated, then about a day; the death screen says thirst', () => {
  const sim = fresh(), p = sim.player;
  let dehydratedAt = null;
  sim.bus.on('needStage', (e) => { if (e.need === 'thirst' && e.stage === 4 && dehydratedAt === null) dehydratedAt = sim.time / 60; });
  // Kept awake: asleep, thirst rises at half the rate (and you would drop asleep at 20 hours).
  const h = untilDead(sim, 60, true);
  assert.ok(Math.abs(dehydratedAt - 22.5) < 0.6, 'dehydrated at ' + dehydratedAt);
  // 25 hours at 4 condition an hour, a little less once hunger reaches its worst too.
  assert.ok(h > 43 && h < 48, 'died after ' + h.toFixed(1) + ' h');
  assert.equal(sim.death.cause, 'thirst');
  const s = deathSummary(sim);
  assert.ok(starts(s, C.thirst), s.cause);
  assert.equal(s.events.length, 5);
  assert.equal(s.events[4].text, 'You died.');
  assert.ok(s.events.some((e) => /dehydrated|parched|thirst/i.test(e.text)), JSON.stringify(s.events));
  assert.ok(!s.events.some((e) => /hungry|starving/i.test(e.text)), 'only what bears on thirst');
});

test('hunger, heat, blood loss, infection and the turning each have their own sentence and events', () => {
  const cases = [
    ['hunger', (sim) => { sim.player.needs.hunger = 95; updateStages(sim); sim.player.condition = 2; }],
    ['heat', (sim) => { sim.player.needs.heat = 99; updateStages(sim); sim.player.condition = 3; }],
    ['blood', (sim) => { addWound(sim, 'neck', 'bite'); addWound(sim, 'torso', 'laceration'); sim.player.blood = 20; }],
    ['infection', (sim) => { addWound(sim, 'leftArm', 'laceration'); startInfection(sim, 'bacterial'); sim.player.illness.bacterial.t = 30; sim.player.condition = 1; sim.player.wounds[0].stitched = true; }],
    ['turning', (sim) => { addWound(sim, 'rightHand', 'bite'); sim.player.illness.zombie = null; startInfection(sim, 'zombie'); sim.player.illness.zombie.t = sim.player.illness.zombie.deathAt - 0.5; }],
  ];
  for (const [cause, set] of cases) {
    const sim = fresh(cause === 'heat' ? 'm4_heat' : 'inside');
    set(sim);
    untilDead(sim, 8);
    assert.equal(sim.player.dead, true, cause);
    assert.equal(sim.death.cause, cause, cause);
    const s = deathSummary(sim);
    assert.ok(starts(s, C[cause]), cause + ': ' + s.cause);
    assert.equal(s.events[s.events.length - 1].text, 'You died.');
    assert.ok(s.events.length >= 2, cause + ' has events');
  }
});

test('the death screen may name the illness afterwards (never before)', () => {
  const sim = fresh();
  addWound(sim, 'leftArm', 'bite');
  sim.player.illness.zombie = null;
  startInfection(sim, 'zombie');
  sim.player.needs.thirst = 99; updateStages(sim); sim.player.condition = 1;
  untilDead(sim, 2);
  const s = deathSummary(sim);
  assert.equal(sim.death.cause, 'thirst');
  assert.equal(s.note, data.files.text.death.illnessNotes.zombie);
});
