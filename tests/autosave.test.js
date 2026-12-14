// Autosave and permadeath (Milestone 5, B): when a game saves itself, and what dying does to its save.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput } from '../src/systems/sim.js';
import { SaveManager } from '../src/save/saves.js';
import { createMemoryStore } from '../src/save/store.js';
import { Autosaver } from '../src/save/autosave.js';
import { killPlayer } from '../src/systems/health.js';

const data = await loadData();
const setup = (gameOpts = {}, storeOpts) => {
  const store = createMemoryStore(storeOpts);
  const mgr = new SaveManager({ store, data });
  const sim = createSim(data, { seed: 'auto', zombies: 0, scenario: 'yard' });
  const game = { sim, slot: 1, permadeath: true, id: 'g1', owns: false, ...gameOpts };
  const events = [];
  const auto = new Autosaver(mgr, data.files.saves, (e) => events.push(e));
  auto.attach(game);
  return { store, mgr, sim, game, auto, events };
};
const later = (sim, minutes) => { sim.clock.minutes += minutes; };
const idle = () => new Promise((r) => setTimeout(r, 5));

test('a game saves itself every 3 game hours, and not before', async () => {
  const { sim, auto, store, events } = setup();
  later(sim, 179); auto.frame(); await idle();
  assert.equal(store.rows.size, 0, 'not yet');
  later(sim, 2); auto.frame(); await idle();
  assert.ok(store.rows.has('slot1'));
  assert.deepEqual(events.map((e) => [e.kind, e.reason]), [['saved', 'timer']]);
  auto.frame(); await idle();
  assert.equal(events.length, 1, 'counted from the save, so not again at once');
  later(sim, 181); auto.frame(); await idle();
  assert.equal(events.length, 2);
});

test('falling asleep, waking and a hidden tab each save (the last without a note)', async () => {
  const { sim, auto, events } = setup();
  sim.bus.emit('fellAsleep', { where: 'bed' }); await idle();
  sim.bus.emit('woke', { reason: 'rested' }); await idle();
  auto.hidden(); await idle();
  assert.deepEqual(events.map((e) => [e.reason, !!e.quiet]), [['sleep', false], ['woke', false], ['hidden', true]]);
});

test('a game with no slot (a test situation) and a dead player are never saved', async () => {
  const a = setup({ slot: null });
  later(a.sim, 500); a.auto.frame(); a.auto.hidden(); a.sim.bus.emit('woke', {}); await idle();
  assert.equal(a.store.rows.size, 0);
  const b = setup();
  b.sim.player.dead = true;
  later(b.sim, 500); b.auto.frame(); b.auto.hidden(); await idle();
  assert.equal(b.store.rows.size, 0);
  const c = setup();
  c.auto.loading = true;
  later(c.sim, 500); c.auto.frame(); c.auto.hidden(); await idle();
  assert.equal(c.store.rows.size, 0, 'nothing is saved while a load is under way');
});

test('a failed save is reported, not thrown, and the timer waits a full 3 hours before trying again', async () => {
  const { sim, auto, events, store } = setup({}, { failWrites: 'full' });
  later(sim, 200); auto.frame(); await idle();
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, 'failed'); assert.equal(events[0].error.kind, 'full');
  assert.equal(store.rows.size, 0);
  auto.frame(); await idle();
  assert.equal(events.length, 1);
});

test('permadeath ON: dying deletes the save and its backup at that moment', async () => {
  const { sim, auto, store, mgr } = setup();
  await auto.save('manual'); await auto.save('manual');
  assert.ok(store.rows.has('slot1') && store.rows.has('slot1.backup'));
  killPlayer(sim, null);
  await idle(); await idle();
  assert.equal(store.rows.size, 0, 'both gone');
  assert.equal((await mgr.slots())[0].status, 'empty');
  await auto.save('timer');
  assert.equal(store.rows.size, 0, 'and a dead player cannot bring it back');
});

test('permadeath ON: a new game that has not saved yet does not delete another game\'s save when it dies', async () => {
  const { store, mgr, sim: oldSim } = setup({ id: 'old-game' });
  await mgr.save(1, oldSim, { permadeath: true, id: 'old-game' });
  const sim = createSim(data, { seed: 'newer', zombies: 0, scenario: 'yard' });
  const game = { sim, slot: 1, permadeath: true, id: 'new-game', owns: false };
  const auto = new Autosaver(mgr, data.files.saves, () => {});
  auto.attach(game);
  killPlayer(sim, null);
  await idle(); await idle();
  assert.ok(store.rows.has('slot1'), 'the other game is still there');
  assert.equal(await mgr.holds(1, 'old-game'), true);
});

test('permadeath OFF: dying keeps the save, and it loads', async () => {
  const { sim, auto, store, mgr } = setup({ permadeath: false });
  sim.stats.kills = 7;
  await auto.save('manual');
  killPlayer(sim, null);
  await idle(); await idle();
  assert.ok(store.rows.has('slot1'));
  const r = await mgr.load(1);
  assert.equal(r.sim.player.dead, false, 'the save is of the living player');
  assert.equal(r.sim.stats.kills, 7);
  assert.equal(r.meta.permadeath, false);
});

test('permadeath is remembered in the save, so a loaded game keeps its rule', async () => {
  for (const permadeath of [true, false]) {
    const { sim, mgr } = setup({ permadeath });
    await mgr.save(2, sim, { permadeath, id: 'x' });
    assert.equal((await mgr.load(2)).meta.permadeath, permadeath);
  }
});

test('stepping a game for a while with the autosaver watching saves at the right times', async () => {
  const { sim, auto, events } = setup();
  for (let i = 0; i < 30 * (60 * 3 + 2); i++) { stepSim(sim, emptyInput(), 1 / 30); if (i % 30 === 0) auto.frame(); }
  await idle();
  assert.equal(events.filter((e) => e.reason === 'timer').length, 1, 'one autosave in 3 game hours');
});
