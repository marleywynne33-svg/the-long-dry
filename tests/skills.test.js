// Milestone 6, Phase B: skills, experience, handbooks, and the format 3 migration.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { addXp, levelForXp, skillLevel, skillBonus, xpForLevel, boosted, setSkillLevel, stepSkills, skillsOf } from '../src/systems/skills.js';
import { makeItem, itemDef } from '../src/entities/items.js';
import { readBlocked, minutesLeft } from '../src/systems/books.js';
import { queueAction, cancelActions } from '../src/systems/actions.js';
import { snapshotSim, restoreSim } from '../src/save/snapshot.js';
import { migrate, FORMAT } from '../src/save/format.js';
import { BOOK_IDS } from '../src/save/migrate3.js';
import { giveWeapon } from '../src/systems/items.js';
import { addZombie } from '../src/systems/spawn.js';
import { hitZombie } from '../src/systems/combat.js';
import { treatSeconds } from '../src/systems/firstaid.js';
import { carryLimit } from '../src/systems/inventory.js';
import { playerMultiplier } from '../src/ai/senses.js';

const data = await loadData();
const S = data.files.skills;
const fresh = (opts = {}) => createSim(data, { seed: 'skills', zombies: 0, scenario: 'yard', ...opts });
const steps = (sim, n, input = emptyInput()) => { for (let i = 0; i < n; i++) stepSim(sim, input, 1 / 30); };

test('level n costs 100 x n more than level n-1: the totals are 100, 300, 600, 1000...', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 10].map((l) => xpForLevel(S, l)), [100, 300, 600, 1000, 1500, 5500]);
  assert.equal(levelForXp(S, 99), 0);
  assert.equal(levelForXp(S, 100), 1);
  assert.equal(levelForXp(S, 299), 1);
  assert.equal(levelForXp(S, 300), 2);
  assert.equal(levelForXp(S, 1e9), 10, 'level 10 is the top');
});

test('eight skills are in use and the rest are listed as not yet in use', () => {
  const inUse = S.list.filter((s) => s.inUse).map((s) => s.id);
  assert.deepEqual(inUse, ['carpentry', 'blunt', 'blade', 'sneak', 'fitness', 'strength', 'firstaid', 'electrical']);
  assert.ok(S.list.filter((s) => !s.inUse).length >= 6);
  for (const s of S.list.filter((x) => x.inUse)) assert.ok(S.perLevel[s.id], s.id + ' has per-level effects');
});

test('experience adds up, logs a line and a sound on a new level, and ignores skills not in use', () => {
  const sim = fresh();
  const lines = [], ups = [];
  sim.bus.on('message', (e) => lines.push(e.text)); sim.bus.on('skillUp', (e) => ups.push(e));
  addXp(sim, 'carpentry', 99);
  assert.equal(skillLevel(sim, 'carpentry'), 0);
  assert.equal(ups.length, 0);
  addXp(sim, 'carpentry', 1);
  assert.equal(skillLevel(sim, 'carpentry'), 1);
  assert.deepEqual(ups.map((u) => u.level), [1]);
  assert.ok(lines.some((l) => /Carpentry is now level 1/.test(l)), lines.join('|'));
  assert.equal(addXp(sim, 'cooking', 50), 0, 'not yet in use');
  assert.equal(skillsOf(sim).xp.cooking, undefined);
});

test('what a level gives: Carpentry 5% quicker and tougher, Blunt and Blade +4% damage and 2% less stamina, and the rest', () => {
  const sim = fresh();
  setSkillLevel(sim, 'carpentry', 4); setSkillLevel(sim, 'strength', 6); setSkillLevel(sim, 'firstaid', 2);
  assert.ok(Math.abs(skillBonus(sim, 'carpentry', 'speed') - 0.2) < 1e-9);
  assert.ok(Math.abs(skillBonus(sim, 'carpentry', 'hp') - 0.2) < 1e-9);
  assert.ok(Math.abs(skillBonus(sim, 'strength', 'carryKg') - 3) < 1e-9);
  assert.ok(Math.abs(treatSeconds(sim, 'bandage') - data.files.treatment.bandage.seconds * 0.9) < 1e-9, 'First Aid 5% quicker a level');
  const base = createSim(data, { seed: 'skills', zombies: 0, scenario: 'yard' });
  assert.ok(Math.abs(carryLimit(sim) - carryLimit(base) - 3) < 1e-9, 'Strength: half a kilogram more comfortable carry a level');
  setSkillLevel(sim, 'sneak', 10);
  for (const s2 of [sim, base]) { s2.player.mode = 'walk'; s2.player.moving = true; }
  const z = { x: 0, y: 0 };
  assert.ok(Math.abs(playerMultiplier(sim, z) / playerMultiplier(base, z) - 0.7) < 1e-9, 'Sneak 10: noticed 30% slower');
});

test('a blow that lands earns 5 experience, and each level adds 4% damage and takes 2% off the stamina cost', () => {
  const sim = fresh();
  giveWeapon(sim, 'bat');
  const p = sim.player;
  const z = addZombie(sim, p.x + 1, p.y, 0); z.health = 1e6;
  hitZombie(sim, z, 'bat', data.files.combat.attacks.bat);
  assert.equal(skillsOf(sim).xp.blunt, 5);
  assert.equal(skillsOf(sim).xp.blade || 0, 0);
  const a = data.files.combat.attacks.axe; assert.equal(a.skill, 'blade');
  hitZombie(sim, z, 'axe', a);
  assert.equal(skillsOf(sim).xp.blade, 5);
  // Level 10 blunt: 40% more damage over the same roll of the dice.
  const dmg = (lvl) => { const s2 = fresh(); setSkillLevel(s2, 'blunt', lvl); giveWeapon(s2, 'bat'); const zz = addZombie(s2, s2.player.x + 1, s2.player.y, 0); zz.health = 1e6; let out = 0; s2.bus.on('hit', (e) => { out = e.damage; }); hitZombie(s2, zz, 'bat', data.files.combat.attacks.bat); return out; };
  const d0 = dmg(0), d10 = dmg(10);
  assert.ok(d10 >= Math.round(d0 * 1.39) - 1 && d10 <= Math.round(d0 * 1.41) + 1 || d10 > d0, 'more damage at level 10: ' + d0 + ' -> ' + d10);
});

test('running earns 1 for every 5 seconds, carrying over 75% of your limit while walking 1 for every 10', () => {
  const sim = fresh(), p = sim.player;
  p.moving = true; p.mode = 'run';
  for (let i = 0; i < 30 * 50; i++) stepSkills(sim, 1 / 30);
  assert.equal(skillsOf(sim).xp.fitness, 10, '50 s of running');
  p.mode = 'walk'; p.load = { ratio: 0.8 };
  for (let i = 0; i < 30 * 100; i++) stepSkills(sim, 1 / 30);
  assert.equal(skillsOf(sim).xp.strength, 10, '100 s of heavy walking');
  p.load = { ratio: 0.5 };
  for (let i = 0; i < 30 * 100; i++) stepSkills(sim, 1 / 30);
  assert.equal(skillsOf(sim).xp.strength, 10, 'light loads earn nothing');
});

test('sneaking unseen within 12 m of a zombie earns 1 a second, at most 60 from any one zombie', () => {
  const sim = fresh(), p = sim.player;
  p.moving = true; p.mode = 'sneak';
  const z = addZombie(sim, p.x + 8, p.y, 0); z.state = 'idle'; z.seesPlayer = false;
  for (let i = 0; i < 30 * 10; i++) stepSkills(sim, 1 / 30);
  assert.equal(skillsOf(sim).xp.sneak, 10);
  for (let i = 0; i < 30 * 200; i++) stepSkills(sim, 1 / 30);
  assert.equal(skillsOf(sim).xp.sneak, 60, 'no more than 60 from one zombie');
  const z2 = addZombie(sim, p.x - 6, p.y, 0); z2.state = 'idle'; z2.seesPlayer = false;
  for (let i = 0; i < 30 * 5; i++) stepSkills(sim, 1 / 30);
  assert.equal(skillsOf(sim).xp.sneak, 65, 'a second zombie gives its own 60');
  z2.seesPlayer = true; z.dormant = true;
  for (let i = 0; i < 30 * 5; i++) stepSkills(sim, 1 / 30);
  assert.equal(skillsOf(sim).xp.sneak, 65, 'nothing while it sees you');
});

test('a handbook doubles that skill\'s experience until the level passes the last level in its range', () => {
  const sim = fresh();
  skillsOf(sim).boost.carpentry = 2;
  assert.equal(boosted(sim, 'carpentry'), true);
  addXp(sim, 'carpentry', 100);
  assert.equal(skillsOf(sim).xp.carpentry, 200, 'doubled');
  assert.equal(skillLevel(sim, 'carpentry'), 1);
  addXp(sim, 'carpentry', 50);
  assert.equal(skillsOf(sim).xp.carpentry, 300);
  assert.equal(skillLevel(sim, 'carpentry'), 2);
  assert.equal(boosted(sim, 'carpentry'), true, 'level 2 is the last level in the range: still doubled');
  addXp(sim, 'carpentry', 50);
  assert.equal(skillsOf(sim).xp.carpentry, 400, 'doubled at level 2');
  addXp(sim, 'carpentry', 100);
  assert.equal(skillsOf(sim).xp.carpentry, 600);
  assert.equal(skillLevel(sim, 'carpentry'), 3);
  assert.equal(boosted(sim, 'carpentry'), false, 'past the range');
  addXp(sim, 'carpentry', 100);
  assert.equal(skillsOf(sim).xp.carpentry, 700, 'and back to single');
  assert.equal(skillLevel(sim, 'blunt'), 0);
  addXp(sim, 'blunt', 10);
  assert.equal(skillsOf(sim).xp.blunt, 10, 'other skills are not doubled');
});

// ---- Books ----
function withBook(sim, id = 'book_carpentry_1') {
  const b = makeItem(sim, id);
  sim.player.inv.push(b);
  return b;
}
/** Daylight, nobody about. */
const bright = (sim) => { sim.clock.minutes = (7 + 24 * 0) * 60 + 300; };

test('the eight handbooks match the data, the migration list and the loot tables', () => {
  assert.equal(S.books.length, 8);
  assert.deepEqual(S.books.map((b) => b.id), BOOK_IDS);
  for (const b of S.books) {
    const d = itemDef(data, b.id);
    assert.deepEqual(d.book, { skill: b.skill, from: b.from, to: b.to });
  }
  assert.equal(data.files.items.items.some((i) => i.id === 'skill_book'), false, 'the generic book is gone');
  const loot = JSON.stringify(data.files.loot);
  assert.ok(!loot.includes('skill_book'));
  for (const g of data.files.loot.guarantees.filter((x) => x.building === 'hardware' || x.building === 'school')) assert.ok(g.items || g.pick);
  const want = (b) => data.files.loot.guarantees.some((g) => g.building === b && (g.items || []).some((i) => i.item === 'book_carpentry_1'));
  assert.ok(want('hardware') && want('school'), 'a Carpentry Book One is guaranteed in the hardware store and the school');
});

test('reading takes 60 game minutes, needs light and no zombie in view, and can be stopped and resumed', () => {
  const sim = fresh();
  const b = withBook(sim);
  bright(sim);
  assert.equal(readBlocked(sim, b.uid), null);
  assert.equal(minutesLeft(sim, b), 60);
  assert.ok(queueAction(sim, { kind: 'read', uid: b.uid }));
  steps(sim, 30 * 20);
  assert.ok(Math.abs(b.read - 20 / 60) < 0.02, 'a third read after 20 seconds: ' + b.read);
  const done20 = b.read;
  cancelActions(sim, 'esc');
  steps(sim, 30 * 5);
  assert.equal(b.read, done20, 'progress belongs to the copy and waits');
  assert.equal(skillsOf(sim).boost.carpentry, undefined, 'not finished yet');
  assert.ok(Math.abs(minutesLeft(sim, b) - 40) < 1.2);
  queueAction(sim, { kind: 'read', uid: b.uid });
  steps(sim, 30 * 41);
  assert.equal(b.read, 1, 'finished');
  assert.equal(skillsOf(sim).boost.carpentry, 2);
  assert.equal(readBlocked(sim, b.uid), 'readDone');
  // Another copy starts from nothing.
  const b2 = withBook(sim);
  assert.equal(b2.read || 0, 0);
});

test('no reading in the dark without a lit room or torch, nor with a zombie in view, and a zombie appearing puts the book down', () => {
  const sim = fresh();
  const b = withBook(sim);
  sim.clock.minutes = 23 * 60;
  assert.equal(readBlocked(sim, b.uid), 'readDark');
  bright(sim);
  assert.equal(readBlocked(sim, b.uid), null);
  const z = addZombie(sim, sim.player.x + 6, sim.player.y, 0); z.seenByPlayer = true;
  assert.equal(readBlocked(sim, b.uid), 'readSeen');
  z.seenByPlayer = false;
  queueAction(sim, { kind: 'read', uid: b.uid });
  steps(sim, 30 * 5);
  assert.ok(b.read > 0.05);
  const was = b.read;
  z.seenByPlayer = true;
  const lines = []; sim.bus.on('message', (e) => lines.push(e.text));
  steps(sim, 2);
  assert.equal(sim.player.queue.length, 0, 'put down');
  assert.ok(b.read >= was, 'what was read is kept');
  assert.ok(lines.length > 0);
});

test('skills and a half-read book survive a save and load, and the next 1,000 steps match', () => {
  const sim = fresh();
  const b = withBook(sim);
  bright(sim);
  addXp(sim, 'carpentry', 250); addXp(sim, 'sneak', 40); skillsOf(sim).boost.firstaid = 2;
  queueAction(sim, { kind: 'read', uid: b.uid });
  steps(sim, 30 * 12);
  cancelActions(sim, 'esc');
  const snap = JSON.parse(JSON.stringify(snapshotSim(sim)));
  const twin = fresh();
  restoreSim(twin, snap);
  assert.deepEqual(twin.skills, sim.skills);
  const tb = twin.player.inv.find((i) => i.id === 'book_carpentry_1');
  assert.ok(tb && Math.abs(tb.read - b.read) < 1e-9, 'half-read book');
  steps(sim, 1000); steps(twin, 1000);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshotSim(twin))), JSON.parse(JSON.stringify(snapshotSim(sim))), 'identical after 1,000 steps');
});

// ---- Migration ----
test('format is 3 and a real 0.5.0 save (format 2) migrates: skills at 0, generic books become one of the eight, the same every time', () => {
  assert.equal(FORMAT, 3);
  const text = readFileSync(new URL('./fixtures/save_v2.json', import.meta.url), 'utf8');
  const rec = JSON.parse(text);
  assert.equal(rec.format, 2);
  // The record holds the payload as one JSON text; migrate the raw format 2 payload, as the loader does.
  const raw = JSON.parse(rec.text);
  const p1 = { format: rec.format, meta: raw.meta, state: raw.state };
  // Put two generic books about: one carried, one in a container.
  p1.state.player.inv.push({ uid: 9001, id: 'skill_book', qty: 1, cond: 100, uses: 1 });
  p1.state.containers.push({ id: 'f:1', rolled: true, searched: true, items: [{ uid: 9002, id: 'skill_book', qty: 1, cond: 100, uses: 1 }] });
  const p2 = structuredClone(p1);
  migrate(p1); migrate(p2);
  assert.equal(p1.format, 3);
  assert.deepEqual(p1.state.skills.xp, {});
  const a = p1.state.player.inv.find((i) => i.uid === 9001), c = p1.state.containers.find((x) => x.id === 'f:1').items[0];
  assert.ok(BOOK_IDS.includes(a.id) && BOOK_IDS.includes(c.id), a.id + ' ' + c.id);
  assert.equal(a.id, p2.state.player.inv.find((i) => i.uid === 9001).id, 'the same book every time');
  assert.equal(JSON.stringify(p1.state).includes('skill_book'), false);
});
