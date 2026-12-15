// Milestone 6, Phase C: barricades on windows and doors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addZombie } from '../src/systems/spawn.js';
import { makeItem } from '../src/entities/items.js';
import { queueAction, cancelActions } from '../src/systems/actions.js';
import { putUp, takeOff, barricadeBlocked, plankCount, hasMetal, blocksSight, barHp, barricadeSeconds } from '../src/systems/barricade.js';
import { countMaterial } from '../src/systems/materials.js';
import { setSkillLevel, skillsOf } from '../src/systems/skills.js';
import { useDoor } from '../src/systems/interact.js';
import { lineOfSight } from '../src/ai/senses.js';
import { snapshotSim, restoreSim } from '../src/save/snapshot.js';
import { damageBarrier } from '../src/world/barriers.js';
import { applyCommands } from '../src/systems/commands.js';
import { doorChoices } from '../src/systems/choices.js';
const barricadeMenu = (sim, b, t, i) => doorChoices(sim, b, true).options.find((o) => /^Nail up a plank/.test(o.label));

const data = await loadData();
const C = data.files.barricades;
const fresh = () => createSim(data, { seed: 'bars', zombies: 0, scenario: 'yard' });
const steps = (sim, n) => { for (let i = 0; i < n; i++) stepSim(sim, emptyInput(), 1 / 30); };
// The yard's house: window 6 is on the front wall at (60, 63) and door 0 is at (63, 63); the front yard is south (y > 63).
const win = (sim) => sim.world.windows[6];
const door = (sim) => sim.world.doors[0];
function give(sim, o = {}) {
  const inv = sim.player.inv;
  if (o.hammer !== false) inv.push(makeItem(sim, 'hammer'));
  for (let i = 0; i < (o.planks ?? 6); i++) inv.push(makeItem(sim, 'plank'));
  inv.push(makeItem(sim, 'nails', { qty: o.nails ?? 100 }));
  if (o.metal) inv.push(makeItem(sim, 'sheet_metal'));
  if (o.tarp) { inv.push(makeItem(sim, 'tarp')); inv.push(makeItem(sim, 'duct_tape')); }
}
const outside = (sim) => { const p = sim.player; p.x = p.prevX = 60.5; p.y = p.prevY = 64.1; sim.god = true; };
const inside = (sim) => { const p = sim.player; p.x = p.prevX = 60.5; p.y = p.prevY = 62.1; sim.god = true; };
const count = (sim, id) => sim.player.inv.filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);

test('a plank takes 1 plank and 4 nails and 4 seconds, adds 80 hit points, and a window holds 4, a door 3', () => {
  const sim = fresh(); give(sim, { planks: 8 }); outside(sim);
  const w = win(sim);
  assert.equal(barricadeSeconds(sim, 'plank'), 4);
  for (let n = 1; n <= 4; n++) {
    assert.equal(putUp(sim, 'plank', w).ok, true);
    assert.equal(plankCount(w), n);
    assert.equal(count(sim, 'plank'), 8 - n);
    assert.equal(count(sim, 'nails'), 100 - 4 * n);
  }
  assert.equal(barHp(w), 320, '4 x 80');
  assert.equal(barricadeBlocked(sim, 'plank', w), 'barFull', 'a window holds 4');
  const d = door(sim);
  sim.player.x = 63.5; sim.player.y = 64.1;
  for (let n = 0; n < 3; n++) assert.equal(putUp(sim, 'plank', d).ok, true);
  assert.equal(barricadeBlocked(sim, 'plank', d), 'barFull', 'a door holds 3');
  assert.equal(barHp(d), 240);
});

test('sheet metal: 1 sheet and 8 nails, 8 seconds, 250 hit points, and it replaces planks (they come off first)', () => {
  const sim = fresh(); give(sim, { metal: true }); outside(sim);
  const w = win(sim);
  putUp(sim, 'plank', w);
  assert.equal(barricadeBlocked(sim, 'metal', w), 'barPlanksFirst');
  takeOff(sim, w);
  assert.equal(barricadeBlocked(sim, 'metal', w), null);
  const nails = count(sim, 'nails');
  assert.equal(barricadeSeconds(sim, 'metal'), 8);
  assert.equal(putUp(sim, 'metal', w).ok, true);
  assert.equal(count(sim, 'sheet_metal'), 0); assert.equal(count(sim, 'nails'), nails - 8);
  assert.equal(barHp(w), 250); assert.equal(hasMetal(w), true);
  assert.equal(barricadeBlocked(sim, 'plank', w), 'barMetalUp');
});

test('a tarp: 1 tarp and 1 use of duct tape, 3 seconds, no strength, window only, goes with planks, blocks sight', () => {
  const sim = fresh(); give(sim, { tarp: true }); outside(sim);
  const w = win(sim);
  const tape = sim.player.inv.find((i) => i.id === 'duct_tape'), uses = tape.uses;
  assert.equal(barricadeSeconds(sim, 'tarp'), 3);
  assert.equal(putUp(sim, 'plank', w).ok, true);
  assert.equal(putUp(sim, 'tarp', w).ok, true);
  assert.equal(tape.uses, uses - 1);
  assert.equal(count(sim, 'tarp'), 0);
  assert.equal(barHp(w), 80, 'a tarp adds nothing');
  assert.equal(blocksSight(C, w), true, 'one plank would not, the tarp does');
  const d = door(sim); sim.player.x = 63.5;
  assert.equal(barricadeBlocked(sim, 'tarp', d), 'barNoTarpDoor');
});

test('what each piece does to sight: one plank can be seen through, two cannot, nor can metal or a tarp', () => {
  const sim = fresh(); give(sim, { metal: true, tarp: true }); outside(sim);
  const w = win(sim), A = [60.5, 65.5], B = [60.5, 61.5];
  assert.equal(lineOfSight(sim.world, A[0], A[1], B[0], B[1]), true, 'open window');
  putUp(sim, 'plank', w);
  assert.equal(lineOfSight(sim.world, A[0], A[1], B[0], B[1]), true, '1 plank: see through');
  putUp(sim, 'plank', w);
  assert.equal(lineOfSight(sim.world, A[0], A[1], B[0], B[1]), false, '2 planks: blocked');
  takeOff(sim, w); takeOff(sim, w);
  putUp(sim, 'tarp', w);
  assert.equal(lineOfSight(sim.world, A[0], A[1], B[0], B[1]), false, 'a tarp: blocked');
  takeOff(sim, w);
  putUp(sim, 'metal', w);
  assert.equal(lineOfSight(sim.world, A[0], A[1], B[0], B[1]), false, 'metal: blocked');
});

test('the work is a timed action: hammering is heard 25 m, a tarp not at all, and cancelling uses nothing', () => {
  const sim = fresh(); give(sim, { tarp: true }); outside(sim);
  const w = win(sim), noises = [];
  sim.bus.on('noise', (e) => noises.push(e));
  queueAction(sim, { kind: 'barricade', what: 'plank', bt: 'window', i: w.index });
  steps(sim, 30 * 2);
  cancelActions(sim, 'esc');
  steps(sim, 30 * 5);
  assert.equal(plankCount(w), 0, 'cancelled: nothing put up');
  assert.equal(count(sim, 'plank'), 6); assert.equal(count(sim, 'nails'), 100, 'and nothing used');
  assert.ok(noises.some((n) => n.kind === 'hammer' && n.radius === 25), 'hammering carries 25 m');
  noises.length = 0;
  queueAction(sim, { kind: 'barricade', what: 'plank', bt: 'window', i: w.index });
  steps(sim, 30 * 4.2);
  assert.equal(plankCount(w), 1, 'done after 4 seconds');
  noises.length = 0;
  queueAction(sim, { kind: 'barricade', what: 'tarp', bt: 'window', i: w.index });
  steps(sim, 30 * 3.2);
  assert.equal(w.bar.tarp, true);
  assert.equal(noises.filter((n) => n.kind === 'hammer').length, 0, 'a tarp goes up silently');
});

test('taking a piece off: 3 seconds, 12 m of noise, the plank back 3 times in 4, and 2 nails', () => {
  const sim = fresh(); give(sim, { planks: 4 }); outside(sim);
  const w = win(sim), noises = [];
  sim.bus.on('noise', (e) => noises.push(e));
  for (let i = 0; i < 4; i++) putUp(sim, 'plank', w);
  let planksBack = 0, nailsBack = 0;
  const before = (id) => sim.floor && [...sim.floor.values()].flatMap((c) => c.items).filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);
  for (let i = 0; i < 4; i++) {
    const p0 = before('plank') || 0, n0 = before('nails') || 0;
    queueAction(sim, { kind: 'unbar', bt: 'window', i: w.index });
    steps(sim, 30 * 3.2);
    planksBack += (before('plank') || 0) - p0; nailsBack += (before('nails') || 0) - n0;
  }
  assert.equal(plankCount(w), 0);
  assert.equal(nailsBack, 8, '2 nails a piece');
  assert.ok(planksBack >= 1 && planksBack <= 4);
  assert.ok(noises.some((n) => n.kind === 'hammer' && n.radius === 12), 'removing carries 12 m');
  // Over many tries about three in four come back.
  let back = 0, trials = 400;
  for (let i = 0; i < trials; i++) { const s2 = createSim(data, { seed: 'r' + i, zombies: 0, scenario: 'yard' }); give(s2, { planks: 1 }); outside(s2); putUp(s2, 'plank', win(s2)); takeOff(s2, win(s2)); if ([...s2.floor.values()].some((c) => c.items.some((x) => x.id === 'plank'))) back++; }
  assert.ok(back / trials > 0.68 && back / trials < 0.82, 'returned ' + back + ' of ' + trials);
});

test('a barricaded door cannot be opened until the barricade is off, and a barricade needs a hammer, the right side and a closed door', () => {
  const sim = fresh(); give(sim); sim.player.x = 63.5; sim.player.y = 64.1; sim.god = true;
  const d = door(sim);
  assert.equal(putUp(sim, 'plank', d).ok, true);
  const lines = []; sim.bus.on('message', (e) => lines.push(e.text));
  assert.equal(useDoor(sim, d), false, 'will not open');
  assert.ok(lines.some((l) => /barricaded/i.test(l)));
  assert.equal(d.open, false);
  // From the other side the planks cannot be added to (they are on the outside).
  sim.player.y = 62.1;
  assert.equal(barricadeBlocked(sim, 'plank', d), 'barOtherSide');
  // But they can be taken off from there.
  assert.equal(takeOff(sim, d).ok, true);
  assert.equal(useDoor(sim, d), true, 'opens again');
  assert.equal(barricadeBlocked(sim, 'plank', d), 'barCloseFirst', 'an open door cannot be barricaded');
  useDoor(sim, d);
  sim.player.inv = sim.player.inv.filter((i) => i.id !== 'hammer');
  assert.equal(barricadeBlocked(sim, 'plank', d), 'needHammer');
});

test('a hammer anywhere in the pack will do, and so will a crowbar for taking planks off', () => {
  const sim = fresh(); give(sim, { hammer: false }); outside(sim);
  assert.equal(barricadeBlocked(sim, 'plank', win(sim)), 'needHammer');
  sim.player.inv.push(makeItem(sim, 'hammer'));
  assert.equal(putUp(sim, 'plank', win(sim)).ok, true);
  sim.player.inv = sim.player.inv.filter((i) => i.id !== 'hammer');
  sim.player.inv.push(makeItem(sim, 'crowbar'));
  assert.equal(takeOff(sim, win(sim)).ok, true);
});

test('with no hammer or crowbar a barricade can still be taken off by hand, in three times the time, so a lost hammer never walls you in', () => {
  const sim = fresh(); give(sim); outside(sim);
  assert.ok(putUp(sim, 'plank', win(sim)).ok);
  const withTool = barricadeSeconds(sim, 'remove');
  sim.player.inv = sim.player.inv.filter((i) => i.id !== 'hammer' && i.id !== 'crowbar');
  assert.equal(barricadeSeconds(sim, 'remove'), withTool * C.remove.bareHandsFactor);
  assert.equal(C.remove.bareHandsFactor, 3);
  queueAction(sim, { kind: 'unbar', bt: 'window', i: 6 });
  let n = 0; while (sim.player.queue.length && n++ < 30 * 30) stepSim(sim, emptyInput(), 1 / 30);
  assert.ok(n / 30 > withTool * 2.9 && n / 30 < withTool * 3.2 + 0.5, 'took ' + n / 30 + ' s');
  assert.equal(plankCount(win(sim)), 0);
  // Putting one up still needs the hammer.
  assert.equal(barricadeBlocked(sim, 'plank', win(sim)), 'needHammer');
});

test('a door is barricaded and unbarred through the menu commands (not only a window): the command says which, and the job acts on the door', () => {
  const sim = fresh(); give(sim); sim.god = true;
  const d = door(sim), p = sim.player;
  p.x = p.prevX = 63.5; p.y = p.prevY = 64.1;
  const choice = barricadeMenu(sim, d, 'door', sim.world.doors.indexOf(d));
  assert.ok(choice, 'the door menu offers a plank');
  assert.equal(choice.cmds[0].bt, 'door');
  applyCommands(sim, choice.cmds);
  let n = 0; while (sim.player.queue.length && n++ < 30 * 20) stepSim(sim, emptyInput(), 1 / 30);
  assert.equal(plankCount(d), 1, 'the plank is on the door');
  assert.equal(plankCount(win(sim)), 0, 'and not on a window');
  const off = doorChoices(sim, d, true).options.find((o) => /Take a piece off/.test(o.label));
  assert.ok(off && off.ok); assert.equal(off.cmds[0].bt, 'door');
  applyCommands(sim, off.cmds);
  n = 0; while (sim.player.queue.length && n++ < 30 * 20) stepSim(sim, emptyInput(), 1 / 30);
  assert.equal(plankCount(d), 0, 'and it comes off the door');
});

// ---- Zombies ----
/** Zombies already at the barrier and bashing it (the way one starts is tested with the run below). */
function bashers(sim, b, n) {
  const mid = b.side === 'N' ? [b.x + 0.5, b.y] : [b.x, b.y + 0.5];
  const out = [];
  for (let i = 0; i < n; i++) {
    const z = addZombie(sim, mid[0] + (i - 0.5) * 0.3, mid[1] + 0.9, -Math.PI / 2);
    z.state = 'bash'; z.bashT = 0; z.bash = { ref: b, side: b.side, ex: b.x, ey: b.y, from: 'chase' };
    z.goal = { x: mid[0], y: mid[1] - 1.5 };
    out.push(z);
  }
  return out;
}
function secondsToBreak(sim, b, n, limit = 200) {
  bashers(sim, b, n);
  sim.player.x = sim.player.prevX = 40; sim.player.y = sim.player.prevY = 40; sim.god = true;
  for (let i = 0; i < 30 * limit; i++) { stepSim(sim, emptyInput(), 1 / 30); if (b.broken) return i / 30; }
  return Infinity;
}

test('a full window (30 + 320 = 350) lasts 42 seconds against one zombie and 21 against two', () => {
  const full = () => { const s = fresh(); give(s); outside(s); for (let i = 0; i < 4; i++) putUp(s, 'plank', win(s)); return s; };
  const s1 = full(), t1 = secondsToBreak(s1, win(s1), 1);
  const s2 = full(), t2 = secondsToBreak(s2, win(s2), 2);
  assert.ok(t1 > 41 && t1 < 44, 'one zombie: ' + t1);
  assert.ok(t2 > 20 && t2 < 23, 'two zombies: ' + t2);
});

test('sheet metal (280 in all), a door with 3 planks (120 + 240) and an unbarricaded window (30) hold as long as their numbers say', () => {
  const sM = fresh(); give(sM, { metal: true }); outside(sM); putUp(sM, 'metal', win(sM));
  const tm = secondsToBreak(sM, win(sM), 1);
  assert.ok(Math.abs(tm - 28 * 1.2) < 2, 'metal: ' + tm);
  const sD = fresh(); give(sD); sD.player.x = 63.5; sD.player.y = 64.1; for (let i = 0; i < 3; i++) putUp(sD, 'plank', door(sD));
  const td = secondsToBreak(sD, door(sD), 1);
  assert.ok(Math.abs(td - 36 * 1.2) < 2, 'door: ' + td);
  const sW = fresh();
  const tw = secondsToBreak(sW, win(sW), 1);
  assert.ok(Math.abs(tw - 3 * 1.2) < 1.5, 'bare window: ' + tw);
});

test('planks fall one by one, with a splinter on the ground each time, and a broken window carries nothing', () => {
  const sim = fresh(); give(sim); outside(sim);
  const w = win(sim), fell = [];
  for (let i = 0; i < 4; i++) putUp(sim, 'plank', w);
  sim.bus.on('plankFell', (e) => fell.push(e));
  for (let hit = 1; hit <= 8; hit++) damageBarrier(sim.world, w, 10, 0.2);
  assert.equal(plankCount(w), 3, '80 damage takes exactly one plank');
  assert.equal(w.splinters, 1);
  assert.equal(w.hp, 30, 'the glass is untouched while planks stand');
  for (let hit = 1; hit <= 24; hit++) damageBarrier(sim.world, w, 10, 0.2);
  assert.equal(plankCount(w), 0);
  assert.equal(w.splinters, 4);
  assert.equal(w.bar, null);
  assert.equal(w.hp, 30);
  assert.equal(damageBarrier(sim.world, w, 30, 0.2), true, 'then the glass goes');
  assert.equal(w.broken, true);
  void fell;
});

test('never more than two zombies bash one window or door at once, however many come', () => {
  const sim = fresh(); give(sim); outside(sim);
  const w = win(sim);
  for (let i = 0; i < 4; i++) putUp(sim, 'plank', w);
  const p = sim.player; p.x = p.prevX = 60.5; p.y = p.prevY = 62.2;
  for (let i = 0; i < 6; i++) { const z = addZombie(sim, 59.5 + i * 0.4, 64.4, -Math.PI / 2); z.state = 'chase'; z.detection = 1; z.lastSeen = { x: p.x, y: p.y, t: 0 }; }
  let most = 0;
  for (let i = 0; i < 30 * 60; i++) {
    stepSim(sim, emptyInput(), 1 / 30); p.x = 60.5; p.y = 62.2;
    for (const b of [...sim.world.windows, ...sim.world.doors]) most = Math.max(most, sim.zombies.filter((z) => z.state === 'bash' && z.bash && z.bash.ref === b).length);
  }
  assert.ok(most <= C.maxAttackers, 'most at once on one barrier: ' + most);
  assert.ok(most >= 1, 'somebody did bash');
});

test('Carpentry: 15 experience a plank, planks 5% tougher and the work 5% quicker a level', () => {
  const sim = fresh(); give(sim); outside(sim);
  putUp(sim, 'plank', win(sim));
  assert.equal(skillsOf(sim).xp.carpentry, 15);
  setSkillLevel(sim, 'carpentry', 4);
  putUp(sim, 'plank', win(sim));
  assert.equal(win(sim).bar.pieces[1].hp, 96, '80 x 1.2');
  assert.ok(Math.abs(barricadeSeconds(sim, 'plank') - 3.2) < 1e-9, '4 s x 0.8');
});

test('a barricade, its damage and its splinters survive a save and load', () => {
  const sim = fresh(); give(sim); outside(sim);
  for (let i = 0; i < 3; i++) putUp(sim, 'plank', win(sim));
  for (let i = 0; i < 12; i++) damageBarrier(sim.world, win(sim), 10, 0.2);
  putUp(sim, 'plank', door(sim)); sim.player.x = 63.5; putUp(sim, 'plank', door(sim));
  const snap = JSON.parse(JSON.stringify(snapshotSim(sim)));
  const twin = fresh();
  restoreSim(twin, snap);
  assert.deepEqual(win(twin).bar, win(sim).bar);
  assert.equal(win(twin).splinters, win(sim).splinters);
  assert.equal(barHp(win(twin)), barHp(win(sim)));
  assert.deepEqual(door(twin).bar, door(sim).bar);
  assert.equal(blocksSight(C, win(twin)), blocksSight(C, win(sim)));
});

test('the right-click menu offers the work with its time, and says why when it cannot', () => {
  const sim = fresh(); give(sim, { hammer: false }); outside(sim);
  const lines = []; sim.bus.on('message', (e) => lines.push(e.text));
  applyCommands(sim, [{ do: 'barricade', what: 'plank', bt: 'window', i: win(sim).index }]);
  assert.ok(lines.some((l) => /hammer/i.test(l)), lines.join('|'));
  sim.player.inv.push(makeItem(sim, 'hammer'));
  applyCommands(sim, [{ do: 'barricade', what: 'plank', bt: 'window', i: win(sim).index }]);
  assert.equal(sim.player.queue.length, 1);
  assert.equal(countMaterial(sim, 'plank'), 6);
});
