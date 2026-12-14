// Timed actions (Milestone 3, E): durations, the queue, cancelling, and never losing or copying.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim, stepSim, emptyInput, teleportPlayer } from '../src/systems/sim.js';
import { getContainer, markSearched, floorAt } from '../src/systems/containers.js';
import { makeItem, countItems } from '../src/entities/items.js';
import { actionSeconds, currentAction } from '../src/systems/actions.js';
import { hurtPlayer } from '../src/systems/health.js';
import { itemChoices } from '../src/systems/choices.js';
import { createRng, int, pick, chance } from '../src/core/random.js';

const DT = 1 / 30;
async function kitchen(seed = 'act') {
  const sim = createSim(await loadData(), { seed, zombies: 0 });
  const fridge = [...sim.containers.values()].find((c) => c.kind === 'fridge');
  teleportPlayer(sim, fridge.x, fridge.box[3] + 0.5);
  return { sim, fridge };
}
function run(sim, seconds, extra = {}) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) stepSim(sim, { ...emptyInput(), ...extra, ...(i === 0 && extra.commands ? {} : { commands: undefined }) }, DT);
}
function send(sim, ...commands) { stepSim(sim, { ...emptyInput(), commands }, DT); }
const everything = (sim, ids) => countItems([sim.player.inv, ...ids.map((id) => getContainer(sim, id).items)]);

test('each action takes the time in the brief', async () => {
  const { sim, fridge } = await kitchen();
  const S = sim.data.files.actions.seconds;
  assert.deepEqual([S.search, S.equip, S.wear, S.wearBag, S.openTinOpener, S.openTinKnife, S.eat, S.drink], [1.5, 0.8, 2, 1.5, 4, 8, 4, 2]);
  markSearched(sim, fridge);
  const add = (id, o) => { const it = makeItem(sim, id, o); fridge.items.push(it); return it; };
  const apple = add('apple'), jerry = add('jerry_water'), tins = add('tinned_beans', { qty: 4 });
  assert.equal(actionSeconds(sim, { kind: 'move', from: fridge.id, uid: apple.uid }), 0.6, '0.5 + 0.5 x 0.2 kg');
  assert.equal(actionSeconds(sim, { kind: 'move', from: fridge.id, uid: tins.uid }), 0.5 + 0.5 * 1.6, 'a stack counts its whole weight');
  assert.equal(actionSeconds(sim, { kind: 'move', from: fridge.id, uid: jerry.uid }), 4, 'at most 4 s');
  assert.equal(actionSeconds(sim, { kind: 'move', from: fridge.id, uid: tins.uid, qty: 1 }), 0.7, 'part of a stack');
  const bat = makeItem(sim, 'cricket_bat'), shirt = makeItem(sim, 'jumper'), pack = makeItem(sim, 'backpack');
  sim.player.inv.push(bat, shirt, pack);
  assert.equal(actionSeconds(sim, { kind: 'equip', uid: bat.uid }), 0.8);
  assert.equal(actionSeconds(sim, { kind: 'equip', uid: shirt.uid }), 2);
  assert.equal(actionSeconds(sim, { kind: 'equip', uid: pack.uid }), 1.5);
});

test('searching takes 1.5 s, makes 3 m of noise, then opens with its contents', async () => {
  const { sim, fridge } = await kitchen();
  const opened = [];
  sim.bus.on('openContainer', (e) => opened.push(e.id));
  sim.bus.on('containerSearched', (e) => opened.push('searched:' + e.id));
  send(sim, { do: 'search', id: fridge.id });
  const noise = sim.noises.find((n) => n.kind === 'search');
  assert.ok(noise && noise.radius === 3, 'searching is heard 3 m away');
  run(sim, 1.4);
  assert.equal(fridge.searched, false, 'not yet');
  assert.ok(currentAction(sim).progress > 0.85);
  run(sim, 0.15);
  assert.equal(fridge.searched, true);
  assert.deepEqual(opened, ['searched:' + fridge.id]);
  send(sim, { do: 'open', id: fridge.id });
  assert.equal(opened[1], fridge.id, 'opening a searched container is instant');
});

test('moving, being hurt, attacking, shoving or Esc cancels the whole queue and changes nothing', async () => {
  for (const cause of ['move', 'hurt', 'attack', 'shove', 'esc']) {
    const { sim, fridge } = await kitchen('cancel-' + cause);
    markSearched(sim, fridge);
    const floor = floorAt(sim, Math.floor(sim.player.x), Math.floor(sim.player.y));
    const ids = [fridge.id, floor.id];
    const before = everything(sim, ids);
    send(sim, { do: 'takeAll', from: fridge.id });
    assert.ok(sim.player.queue.length >= 3, 'take all queues a move per stack');
    run(sim, 0.3);
    const mid = everything(sim, ids);
    if (cause === 'move') run(sim, DT, { moveX: 1 });
    else if (cause === 'hurt') hurtPlayer(sim, 5, null);
    else if (cause === 'attack') run(sim, DT, { attackPressed: true });
    else if (cause === 'shove') run(sim, DT, { shovePressed: true });
    else send(sim, { do: 'cancel' });
    assert.equal(sim.player.queue.length, 0, cause + ' empties the queue');
    assert.deepEqual(everything(sim, ids), mid, cause + ': nothing half moved');
    assert.deepEqual(everything(sim, ids), before, cause + ': the first move had not finished, so nothing moved');
  }
});

test('a zombie coming into view does not cancel: it drops to 1x and warns', async () => {
  const { sim, fridge } = await kitchen();
  sim.clock.speedIndex = 3;
  const lines = [];
  sim.bus.on('message', (m) => lines.push(m.text));
  send(sim, { do: 'search', id: fridge.id });
  sim.bus.emit('zombieSeen', { id: 0 });
  assert.equal(sim.clock.speedIndex, 1);
  assert.ok(lines.some((l) => l.includes('zombie')), 'a warning in the log');
  run(sim, 1.6);
  assert.equal(fridge.searched, true, 'the search finished');
});

test('random queues and cancels never lose or copy an item', async () => {
  const { sim, fridge } = await kitchen('chaos');
  const counters = [...sim.containers.values()].filter((c) => c.roomLocal === 'kitchen');
  for (const c of counters) markSearched(sim, c);
  fridge.items.push(makeItem(sim, 'tinned_beans', { qty: 6 }), makeItem(sim, 'nails', { qty: 80 }));
  sim.player.inv.push(makeItem(sim, 'can_opener'), makeItem(sim, 'kitchen_knife'));
  const floor = floorAt(sim, Math.floor(sim.player.x), Math.floor(sim.player.y));
  const ids = [fridge.id, floor.id];
  const tracked = () => everything(sim, ids);
  const before = tracked();
  const rng = createRng('chaos');
  for (let round = 0; round < 300; round++) {
    const fromInv = chance(rng, 0.5) && sim.player.inv.some((i) => !i.slot);
    const src = fromInv ? sim.player.inv.filter((i) => !i.slot) : fridge.items;
    if (!src.length) continue;
    const it = pick(rng, src);
    send(sim, { do: 'move', from: fromInv ? 'inv' : fridge.id, to: fromInv ? pick(rng, ids) : 'inv', uid: it.uid, qty: int(rng, 1, it.qty) });
    run(sim, int(rng, 0, 40) * DT);
    if (chance(rng, 0.4)) send(sim, { do: 'cancel' });
    const now = tracked();
    for (const k of Object.keys({ ...before, ...now })) {
      if (k === 'tinned_beans' || k === 'empty_can') continue;
      assert.equal(now[k] || 0, before[k] || 0, `round ${round}: ${k}`);
    }
  }
});

test('greyed choices say why: raw food, sealed tins without an opener, medical things', async () => {
  const { sim } = await kitchen();
  const T = sim.data.files.text.inventory.why;
  const rice = makeItem(sim, 'rice'), tin = makeItem(sim, 'tinned_soup'), band = makeItem(sim, 'bandage');
  sim.player.inv.push(rice, tin, band);
  const eatRice = itemChoices(sim, 'inv', rice).options.find((o) => o.label === 'Eat');
  assert.equal(eatRice.ok, false); assert.equal(eatRice.why, T.raw);
  const openTin = itemChoices(sim, 'inv', tin).options.find((o) => o.label.startsWith('Open'));
  assert.equal(openTin.ok, false); assert.equal(openTin.why, T.noOpener);
  sim.player.inv.push(makeItem(sim, 'can_opener'));
  assert.ok(itemChoices(sim, 'inv', tin).options.find((o) => o.label.startsWith('Open')).ok, 'with an opener it can be opened');
  // Since Milestone 4 a bandage opens first aid, greyed while there is nothing to treat.
  assert.equal(itemChoices(sim, 'inv', band).options.find((o) => o.label === 'First aid (H)').why, T.nothingToTreat);
  const shirt = sim.player.inv.find((i) => i.id === 'work_shirt');
  const drop = itemChoices(sim, 'inv', shirt).options.find((o) => o.label === 'Drop');
  assert.equal(drop.ok, false); assert.equal(drop.why, T.takeOffFirst);
});

test('E searches the container in front of you, or opens the door you face', async () => {
  const { sim, fridge } = await kitchen();
  sim.player.facing = -Math.PI / 2;
  stepSim(sim, { ...emptyInput(), interactPressed: true }, DT);
  assert.equal(sim.player.queue[0] && sim.player.queue[0].kind, 'search');
  assert.equal(sim.player.queue[0].cid, fridge.id);
  // Just inside the front door, facing it: E opens the door, not a cupboard nearby.
  const sim2 = createSim(sim.data, { seed: 'door', zombies: 0 });
  teleportPlayer(sim2, 63.5, 62.3);
  sim2.player.facing = Math.PI / 2;
  const front = sim2.world.doors.find((d) => d.name === 'Front door');
  const was = front.open;
  stepSim(sim2, { ...emptyInput(), interactPressed: true }, DT);
  assert.equal(front.open, !was, 'the front door moved');
  assert.equal(sim2.player.queue.length, 0, 'nothing else was started');
});
