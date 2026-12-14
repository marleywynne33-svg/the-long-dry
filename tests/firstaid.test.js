// First aid and illness (Milestone 4, E): each treatment, bandages getting dirty, a cancelled
// treatment using nothing, tearing rags, both infections and the antibiotics course.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addWound, stepWounds, bleedRate } from '../src/systems/wounds.js';
import { treatBlocked, applyTreatment, tearIntoRags } from '../src/systems/firstaid.js';
import { stepIllness, startInfection, catchFromWound } from '../src/systems/illness.js';
import { queueAction, cancelActions, stepActions } from '../src/systems/actions.js';
import { makeItem } from '../src/entities/items.js';

const data = await loadData();
const T = data.files.treatment;
const fresh = (opts = {}) => createSim(data, { seed: 'firstaid', zombies: 0, scenario: 'yard', ...opts });
const give = (sim, id, opts) => { const it = makeItem(sim, id, opts); sim.player.inv.push(it); return it; };
const count = (sim, id) => sim.player.inv.filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);
const usesOf = (sim, id) => sim.player.inv.filter((i) => i.id === id).reduce((n, i) => n + i.qty * i.uses, 0);
function woundHours(sim, h) { for (let i = 0; i < Math.round(h * 60 * 30); i++) stepWounds(sim, 1 / 30); }
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

test('the treatment table: items, uses and times from the brief', () => {
  assert.deepEqual([T.bandage.seconds, T.bandage.stopScratch, T.bandage.stopLarger, T.bandage.dirtyAfter], [4, 1, 0.8, 12]);
  assert.deepEqual([T.rag.seconds, T.rag.stopLarger, T.rag.dirtyAfter], [4, 0.6, 6]);
  assert.deepEqual([T.strips.seconds, T.disinfect.seconds, T.stitch.seconds, T.stitch.pain, T.splint.seconds, T.splint.rags], [2, 2, 10, 10, 6, 2]);
  assert.deepEqual([T.painkillers.seconds, T.painkillers.pain, T.painkillers.hours, T.antibiotics.course, T.antibiotics.doseGapHours], [2, 50, 6, 3, 8]);
  const uses = Object.fromEntries(['adhesive_strips', 'antiseptic', 'suture_kit', 'painkillers', 'antibiotics'].map((id) => [id, data.files.items.items.find((d) => d.id === id).uses]));
  assert.deepEqual(uses, { adhesive_strips: 10, antiseptic: 10, suture_kit: 3, painkillers: 12, antibiotics: 6 });
});

test('a bandage stops a scratch and 80% of a bigger wound; a rag 60%; both get dirty, a rag twice as fast', () => {
  const sim = fresh();
  const s = addWound(sim, 'leftArm', 'scratch'), l = addWound(sim, 'rightArm', 'laceration'), b = addWound(sim, 'torso', 'bite');
  give(sim, 'bandage', { qty: 2 }); give(sim, 'rag', { qty: 1 });
  assert.ok(applyTreatment(sim, 'bandage', s.id).ok);
  assert.ok(applyTreatment(sim, 'bandage', l.id).ok);
  assert.ok(applyTreatment(sim, 'rag', b.id).ok);
  assert.equal(count(sim, 'bandage'), 0); assert.equal(count(sim, 'rag'), 0);
  assert.equal(bleedRate(sim, s), 0);
  near(bleedRate(sim, l), 10 * 0.2, 1e-9, 'laceration bandaged');
  near(bleedRate(sim, b), 14 * 0.4, 1e-9, 'bite under a rag');
  sim.player.blood = 1e6;
  woundHours(sim, 6.01);
  assert.equal(b.bandage.dirty, true, 'rag dirty after 6 h');
  assert.equal(l.bandage.dirty, false);
  woundHours(sim, 6);
  assert.equal(l.bandage.dirty, true, 'bandage dirty after 12 h');
  // Change it (a clean bandage if you have one, else a rag) or take it off.
  assert.equal(treatBlocked(sim, 'change', l.id), 'noDressing');
  give(sim, 'bandage');
  assert.ok(applyTreatment(sim, 'change', l.id).ok);
  assert.equal(l.bandage.dirty, false);
  assert.ok(applyTreatment(sim, 'remove', b.id).ok);
  assert.equal(b.bandage, null);
});

test('strips: scratches only, stop the bleeding; disinfect, stitch and splint do what the brief says', () => {
  const sim = fresh(), p = sim.player;
  const s = addWound(sim, 'leftHand', 'scratch'), l = addWound(sim, 'leftArm', 'laceration'), f = addWound(sim, 'rightLeg', 'fracture');
  give(sim, 'adhesive_strips'); give(sim, 'antiseptic'); give(sim, 'suture_kit'); give(sim, 'bandage');
  assert.equal(treatBlocked(sim, 'strips', l.id), 'scratchesOnly');
  assert.ok(applyTreatment(sim, 'strips', s.id).ok);
  assert.equal(bleedRate(sim, s), 0);
  assert.equal(usesOf(sim, 'adhesive_strips'), 9);
  assert.ok(applyTreatment(sim, 'disinfect', l.id).ok);
  assert.equal(l.clean, true); assert.equal(usesOf(sim, 'antiseptic'), 9);
  const pain = p.needs.pain;
  assert.ok(applyTreatment(sim, 'stitch', l.id).ok);
  assert.equal(bleedRate(sim, l), 0, 'stitched: no more bleeding');
  assert.equal(p.needs.pain, pain + 10, 'stitching hurts');
  assert.equal(usesOf(sim, 'suture_kit'), 2);
  // A bandage over a wound has to come off before it can be cleaned or stitched (reference 14).
  const l2 = addWound(sim, 'torso', 'laceration');
  applyTreatment(sim, 'bandage', l2.id);
  assert.equal(treatBlocked(sim, 'disinfect', l2.id), 'bandageOffFirst');
  assert.equal(treatBlocked(sim, 'stitch', l2.id), 'bandageOffFirst');
  // A splint: a splint, or a picket or plank and two rags.
  assert.equal(treatBlocked(sim, 'splint', f.id), 'noSplint');
  give(sim, 'plank'); give(sim, 'rag', { qty: 2 });
  assert.equal(treatBlocked(sim, 'splint', f.id), null);
  assert.ok(applyTreatment(sim, 'splint', f.id).ok);
  assert.equal(f.splinted, true);
  assert.equal(count(sim, 'plank'), 0); assert.equal(count(sim, 'rag'), 0);
  assert.equal(treatBlocked(sim, 'bandage', f.id), 'notForFracture');
});

test('stitches and splints heal faster: 48 h for a stitched laceration, 10 days for a splinted fracture', () => {
  const sim = fresh();
  sim.player.blood = 1e6; sim.player.condition = 1e6;
  const l = addWound(sim, 'leftArm', 'laceration'), f = addWound(sim, 'leftLeg', 'fracture');
  l.stitched = true; f.splinted = true;
  woundHours(sim, 48.01);
  assert.ok(!sim.player.wounds.includes(l), 'laceration healed');
  woundHours(sim, 240 - 48);
  assert.ok(!sim.player.wounds.includes(f), 'fracture healed');
});

test('painkillers take 50 off pain for 6 hours; another dose waits until they wear off', () => {
  const sim = fresh(), p = sim.player;
  addWound(sim, 'leftLeg', 'fracture');
  addWound(sim, 'torso', 'bite');
  give(sim, 'painkillers');
  assert.equal(p.needs.pain, 75);
  assert.ok(applyTreatment(sim, 'painkillers').ok);
  assert.equal(p.needs.pain, 25);
  assert.equal(usesOf(sim, 'painkillers'), 11);
  assert.equal(treatBlocked(sim, 'painkillers'), 'stillWorking');
  p.blood = 1e6;
  woundHours(sim, 6.01);
  assert.equal(p.needs.pain, 75);
});

test('a cancelled treatment uses nothing; a finished one uses its supplies', () => {
  const sim = fresh(), p = sim.player;
  const w = addWound(sim, 'leftArm', 'laceration');
  give(sim, 'bandage', { qty: 3 }); give(sim, 'suture_kit'); give(sim, 'antiseptic');
  for (const how of ['disinfect', 'stitch', 'bandage']) {
    const before = JSON.stringify(p.inv.map((i) => [i.id, i.qty, i.uses]));
    queueAction(sim, { kind: 'treat', how, wound: w.id });
    for (let i = 0; i < 20; i++) stepActions(sim, 1 / 30);
    assert.ok(cancelActions(sim, 'esc'));
    assert.equal(JSON.stringify(p.inv.map((i) => [i.id, i.qty, i.uses])), before, how + ': nothing used');
  }
  assert.equal(w.clean, false); assert.equal(w.stitched, false); assert.equal(w.bandage, null);
  queueAction(sim, { kind: 'treat', how: 'bandage', wound: w.id });
  for (let i = 0; i < 30 * 5; i++) stepActions(sim, 1 / 30);
  assert.equal(count(sim, 'bandage'), 2);
  assert.ok(w.bandage);
});

test('tearing clothes: off first, 3 s, 2 to 4 rags', () => {
  const sim = fresh(), p = sim.player;
  const shirt = p.inv.find((i) => i.id === 'work_shirt');
  assert.equal(tearIntoRags(sim, shirt.uid).why, 'takeOffFirst');
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const j = give(sim, 'jumper');
    const before = count(sim, 'rag');
    const r = tearIntoRags(sim, j.uid);
    assert.ok(r.ok);
    seen.add(count(sim, 'rag') - before);
    assert.ok(!p.inv.includes(j));
  }
  assert.deepEqual([...seen].sort(), [2, 3, 4]);
  assert.equal(T.tearRags.seconds, 3);
});

test('zombie infection: 7% a scratch, 25% a laceration, 96% a bite; off and low settings', () => {
  for (const [setting, k] of [[null, 1], ['low', 0.25], ['off', 0]]) {
    const sim = fresh({ infection: setting }), p = sim.player;
    for (const [type, pc] of [['scratch', 0.07], ['laceration', 0.25], ['bite', 0.96]]) {
      let n = 0;
      const N = 20000;
      for (let i = 0; i < N; i++) { p.illness.zombie = null; if (catchFromWound(sim, { id: 1, type })) n++; }
      near(n / N, pc * k, 0.012, `${setting || 'on'} ${type}`);
    }
  }
});

test('the zombie infection: hidden, then queasy at 6 to 12 h, feverish at 24, dead at 48 to 72 (the turning)', () => {
  const deaths = [];
  for (let s = 0; s < 12; s++) {
    const sim = createSim(data, { seed: 'turn' + s, zombies: 0, scenario: 'yard' }), p = sim.player;
    startInfection(sim, 'zombie');
    const z = p.illness.zombie;
    assert.ok(z.queasyAt >= 6 && z.queasyAt <= 12 && z.deathAt >= 48 && z.deathAt <= 72);
    let h = 0;
    while (!p.dead && h < 100) {
      stepIllness(sim, 6); // a tenth of an hour
      h += 0.1;
      if (Math.abs(h - 5) < 0.05) assert.equal(p.needs.sickness, 0, 'nothing to see at 5 h');
      if (Math.abs(h - 13) < 0.05) { assert.ok(p.needs.sickness >= 25 && p.needs.sickness < 50, 'queasy by 13 h'); }
      if (Math.abs(h - 30) < 0.05) assert.ok(p.needs.sickness >= 50, 'feverish by 30 h');
    }
    assert.equal(p.dead, true);
    assert.equal(sim.death.cause, 'turning');
    assert.ok(sim.death.illness.includes('zombie'));
    deaths.push(h);
  }
  assert.ok(Math.min(...deaths) >= 47.9 && Math.max(...deaths) <= 72.2, deaths.join(','));
});

test('bacterial infection: a chance an hour from an unclean wound; disinfecting removes it, a dirty bandage brings it back', () => {
  const rate = (setup) => {
    const sim = fresh(), p = sim.player;
    let n = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) {
      p.wounds.length = 0; p.illness.bacterial = null;
      const w = addWound(sim, 'leftArm', 'laceration');
      p.condition = 100;
      setup(w);
      stepIllness(sim, 60);
      if (p.illness.bacterial) n++;
    }
    return n / N;
  };
  near(rate(() => {}), 0.02, 0.004, 'unclean laceration');
  assert.equal(rate((w) => { w.clean = true; }), 0, 'disinfected');
  assert.equal(rate((w) => { w.clean = true; w.bandage = { kind: 'bandage', age: 0, dirty: false }; }), 0, 'clean under a clean bandage');
  near(rate((w) => { w.clean = true; w.bandage = { kind: 'bandage', age: 13, dirty: true }; }), 0.02, 0.004, 'dirty bandage');
  assert.equal(data.files.illness.bacterial.perHour.scratch, 0.005);
  assert.equal(data.files.illness.bacterial.perHour.bite, 0.02);
});

test('bacterial infection: pain and fever, condition after a day; three doses eight hours apart cure it', () => {
  const sim = fresh(), p = sim.player;
  give(sim, 'antibiotics');
  startInfection(sim, 'bacterial');
  stepIllness(sim, 1);
  stepWounds(sim, 1);
  assert.equal(p.needs.pain, 10);
  assert.ok(p.needs.sickness >= 50, 'feverish');
  const c0 = p.condition;
  for (let i = 0; i < 30; i++) stepIllness(sim, 60);
  near(c0 - p.condition, 6, 0.05, 'a condition an hour after 24 h');
  sim.time = 1000;
  assert.ok(applyTreatment(sim, 'antibiotics').ok);
  assert.equal(treatBlocked(sim, 'antibiotics'), 'tooSoon');
  const r = applyTreatment(sim, 'antibiotics');
  assert.equal(r.ok, false); assert.equal(usesOf(sim, 'antibiotics'), 5, 'a refused dose uses nothing');
  sim.time += 8 * 60; applyTreatment(sim, 'antibiotics');
  assert.ok(p.illness.bacterial, 'two doses do not cure');
  sim.time += 8 * 60; applyTreatment(sim, 'antibiotics');
  assert.equal(p.illness.bacterial, null, 'three doses do');
  assert.equal(usesOf(sim, 'antibiotics'), 3);
});

test('treating through the game: commands queue the work and the log says so', () => {
  const sim = fresh(), p = sim.player;
  const w = addWound(sim, 'leftArm', 'laceration');
  give(sim, 'bandage');
  const msgs = [];
  sim.bus.on('message', (e) => msgs.push(e.text));
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'treat', how: 'bandage', wound: w.id }] }, 1 / 30);
  for (let i = 0; i < 30 * 5; i++) stepSim(sim, emptyInput(), 1 / 30);
  assert.ok(w.bandage);
  assert.ok(msgs.includes('You bandage your left arm.'), msgs.join(' | '));
  stepSim(sim, { ...emptyInput(), commands: [{ do: 'treat', how: 'stitch', wound: w.id }] }, 1 / 30);
  assert.ok(msgs.includes('Take the bandage off first.'));
});

test('the health window report: cards, greyed buttons with reasons, figure colours, plain sentences', async () => {
  const { healthReport } = await import('../src/systems/healthview.js');
  const { itemChoices } = await import('../src/systems/choices.js');
  const sim = fresh(), p = sim.player;
  const l = addWound(sim, 'leftArm', 'laceration');
  const s = addWound(sim, 'rightLeg', 'scratch');
  s.bandage = { kind: 'bandage', age: 0, dirty: false }; s.clean = true;
  give(sim, 'bandage');
  const r = healthReport(sim);
  const card = (w) => r.wounds.find((x) => x.id === w.id);
  assert.equal(r.wounds[0].id, l.id, 'the bleeding wound first');
  assert.deepEqual(card(l).buttons.map((b) => b.label), ['Disinfect', 'Bandage', 'Stitch', 'Use rag']);
  assert.deepEqual(card(s).buttons.map((b) => b.label), ['Change', 'Remove', 'Disinfect', 'Strips']);
  const dis = card(s).buttons.find((b) => b.how === 'disinfect');
  assert.equal(dis.ok, false); assert.equal(dis.why, 'Take the bandage off first.');
  assert.ok(card(l).states.includes('Bleeding badly') && card(l).states.includes('Dirty'));
  assert.ok(card(s).states.includes('Bandaged') && card(s).states.includes('Clean'));
  assert.equal(r.parts.leftArm.tone, 'bleeding'); assert.equal(r.parts.rightLeg.tone, 'hurt'); assert.equal(r.parts.head.tone, null);
  assert.equal(r.feel[0], 'Your left arm is bleeding badly.');
  assert.equal(Object.keys(r.parts).length, 11);
  // Right-click: a jumper you carry can be torn up; the shirt you wear has to come off first.
  const j = give(sim, 'jumper');
  assert.ok(itemChoices(sim, 'inv', j).options.find((o) => o.label === 'Tear into rags').ok);
  const shirt = p.inv.find((i) => i.id === 'work_shirt');
  assert.equal(itemChoices(sim, 'inv', shirt).options.find((o) => o.label === 'Tear into rags').why, 'Take it off first.');
  assert.ok(itemChoices(sim, 'inv', p.inv.find((i) => i.id === 'bandage')).options.find((o) => o.label === 'First aid (H)').ok);
});

test('review fixes: painkillers count from the capped pain; stitch pain fades over 12 h; asleep, treatments are greyed and commands say why', async () => {
  const { startSleep } = await import('../src/systems/sleep.js');
  const { healthReport } = await import('../src/systems/healthview.js');
  const sim = fresh(), p = sim.player;
  for (const [part, type] of [['leftLeg', 'fracture'], ['rightArm', 'fracture'], ['torso', 'bite'], ['leftArm', 'laceration']]) addWound(sim, part, type);
  assert.equal(p.needs.pain, 100);
  give(sim, 'painkillers');
  assert.ok(applyTreatment(sim, 'painkillers').ok);
  assert.equal(p.needs.pain, 50, 'at most 100, then 50 off');
  const s2 = fresh(), l = addWound(s2, 'leftArm', 'laceration');
  give(s2, 'suture_kit');
  applyTreatment(s2, 'stitch', l.id);
  s2.player.blood = 1e6;
  woundHours(s2, 6);
  near(l.extraPain, 5, 0.05, 'half the stitching pain gone after 6 h');
  assert.equal(data.files.treatment.stitch.painHours, 12);
  // Asleep.
  const s3 = createSim(data, { seed: 'firstaid', zombies: 0, scenario: 'm4_sleep' }), q = s3.player;
  const w = addWound(s3, 'leftArm', 'scratch');
  give(s3, 'bandage');
  assert.ok(q.sleep);
  assert.equal(treatBlocked(s3, 'bandage', w.id), 'asleep');
  assert.ok(healthReport(s3).wounds[0].buttons.every((b) => !b.ok && b.why === data.files.text.inventory.why.asleep));
  const msgs = [];
  s3.bus.on('message', (e) => msgs.push(e.text));
  stepSim(s3, { ...emptyInput(), commands: [{ do: 'treat', how: 'bandage', wound: w.id }] }, 1 / 30);
  assert.ok(msgs.includes(data.files.text.inventory.why.asleep));
  void startSleep;
});

test('review fix: an infection caught on the blow that kills you is on the death record', () => {
  let checked = 0;
  for (let i = 0; i < 20 && checked < 3; i++) {
    const sim = createSim(data, { seed: 'lastblow' + i, zombies: 0, scenario: 'yard' }), p = sim.player;
    p.condition = 5;
    addWound(sim, 'torso', 'bite', { zombie: true });
    assert.equal(p.dead, true);
    if (!p.illness.zombie) continue;
    checked++;
    assert.ok(sim.death.illness.includes('zombie'));
  }
  assert.ok(checked >= 3);
});
