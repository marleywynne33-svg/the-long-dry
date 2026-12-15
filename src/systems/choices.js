/**
 * What can be done with something (right-click menus and the E key): only actions that make sense,
 * each either ready (with the commands it sends) or greyed with the reason. Pure: reads the
 * simulation, changes nothing. Targets: an item (in your hands or a container), a container or body,
 * a floor tile, a door or a window.
 */
import { getContainer, inReach } from './containers.js';
import { itemDef } from '../entities/items.js';
import { carryRoomFor, loadInfo } from './inventory.js';
import { tinTool } from './useitems.js';
import { waterSource, waterBlocked } from './water.js';
import { treatBlocked } from './firstaid.js';
import { bedById, sleepBlocked } from './sleep.js';
import { pastimeBlocked } from './pastime.js';
import { readBlocked } from './books.js';
import { barricadeBlocked, removeBlocked, isBarricaded, plankCount, hasMetal, barricadeSeconds } from './barricade.js';
import { dismantleBlocked, dismantleDef, dismantleSeconds, furnitureById } from './dismantle.js';
import { setTrapBlocked } from './traps.js';
import { builtRecord, takeDownBlocked } from './building.js';
import { utilItemOptions, utilFurnitureOptions, waterSay } from './utilchoices.js';

/**
 * @typedef {Object} Choice
 * @property {string} label
 * @property {boolean} ok
 * @property {string} [why]  shown greyed when not ok
 * @property {any[]} [cmds]  commands to send when picked
 * @property {string} [say]  text for the log instead (inspect)
 * @property {boolean} [primary] what E does
 */

function texts(sim) { return sim.data.files.text.inventory; }
function opt(label, ok, why, cmds, extra) { return { label, ok, why: ok ? undefined : why, cmds: ok ? cmds : undefined, ...(extra || {}) }; }

/**
 * Choices for an item. where is 'inv' or a container id.
 * @param {any} sim
 * @param {string} where
 * @param {any} it instance
 * @returns {{title:string, options:Choice[]}}
 */
export function itemChoices(sim, where, it) {
  const T = texts(sim), V = T.verbs, W = T.why, d = itemDef(sim.data, it.id);
  const mine = where === 'inv', from = mine ? undefined : where;
  const box = mine ? null : getContainer(sim, where);
  const reach = mine || (box && inReach(sim, box));
  const out = [];
  const ok = (cond, reason) => (!reach ? [false, W.outOfReach] : cond ? [true] : [false, reason]);
  if (!mine) {
    const [k, r] = ok(carryRoomFor(sim, it) > 0, loadInfo(sim).canPickUp ? W.tooHeavy : W.overloaded);
    out.push(opt(V.take, k, r, [{ do: 'move', from: where, to: 'inv', uid: it.uid }], { primary: true }));
  }
  if (d.category === 'food') {
    const sealed = d.tags.includes('tin') && !it.open;
    if (sealed) {
      const tool = tinTool(sim);
      out.push(opt(tool === 'knife' ? V.openTinKnife : V.openTin, reach && !!tool, reach ? W.noOpener : W.outOfReach, [{ do: 'openTin', uid: it.uid, from }]));
    }
    const [k, r] = ok(!d.tags.includes('raw') && (!sealed || !!tinTool(sim)), d.tags.includes('raw') ? W.raw : W.noOpener);
    out.push(opt(sealed ? V.openAndEat : V.eat, k, r, [{ do: 'eat', uid: it.uid, from }], { primary: mine }));
  }
  if (d.category === 'drink') {
    const [k, r] = ok(!d.tags.includes('hot') && it.uses > 0, d.tags.includes('hot') ? W.hot : W.empty);
    out.push(opt(V.drink, k, r, [{ do: 'drink', uid: it.uid, from }], { primary: mine }));
  }
  if (d.weapon) {
    if (mine && it.slot === 'main') out.push(opt(V.putAway, true, '', [{ do: 'unequip', uid: it.uid }]));
    else out.push(opt(V.equip, reach, W.outOfReach, [{ do: 'equip', uid: it.uid, slot: 'main', from }], { primary: mine }));
  }
  if (d.charge) {
    for (const s of d.slot) {
      if (mine && it.slot === s) continue;
      out.push(opt(s === 'off' ? V.hold : V.belt, reach, W.outOfReach, [{ do: 'equip', uid: it.uid, slot: s, from }]));
    }
    if (mine && it.slot) out.push(opt(V.putAway, true, '', [{ do: 'unequip', uid: it.uid }]));
    if (mine) {
      const has = sim.player.inv.some((i) => i.id === 'batteries');
      out.push(opt(V.refill, has, W.noBatteries, [{ do: 'refill', uid: it.uid }]));
      const held = it.slot === 'off' || it.slot === 'belt';
      out.push(opt(it.lit ? V.torchOff : V.torchOn, held && (it.charge || 0) > 0, held ? W.flat : W.holdTorch, [{ do: 'torch' }]));
    }
  } else if (d.bag || d.category === 'clothing') {
    if (mine && it.slot) out.push(opt(V.takeOff, true, '', [{ do: 'unequip', uid: it.uid }], { primary: true }));
    else out.push(opt(d.bag ? (d.slot[0] === 'off' ? V.carryBag : V.putOn) : V.wear, reach, W.outOfReach, [{ do: 'equip', uid: it.uid, from }], { primary: mine }));
  }
  if (d.category === 'medical' && mine) out.push(medicalChoice(sim, d));
  if (d.category === 'clothing' && mine) out.push(opt(V.tearRags, !it.slot, W.takeOffFirst, [{ do: 'tear', uid: it.uid }]));
  if (mine && sim.data.files.treatment.boredomActivity.items.includes(d.id)) {
    const why = pastimeBlocked(sim, it.uid);
    out.push(opt(d.id === 'newspaper' ? V.readPaper : V.playCards, !why, W[why], [{ do: 'pastime', uid: it.uid }], { primary: true }));
  }
  if (d.tags.includes('trap') && mine) out.push(opt(V.setTrap, !setTrapBlocked(sim, it.uid), W.gone, [{ do: 'setTrap', uid: it.uid }], { primary: true }));
  if (d.book && mine) {
    const why = readBlocked(sim, it.uid), part = it.read > 0 && it.read < 1;
    const mins = sim.data.files.skills.reading.minutes;
    out.push(opt(part ? V.readResume.replace('{done}', String(Math.round(it.read * mins))).replace('{total}', String(mins)) : V.read, !why, W[why], [{ do: 'openBook', uid: it.uid }], { primary: true }));
  }
  if (mine) out.push(...utilItemOptions(sim, it, d));
  if (d.throw && mine) out.push(opt(V.throwThis, true, '', [{ do: 'lure', uid: it.uid }], { primary: !out.some((o) => o.primary) }));
  if (mine) {
    // As in inventory.moveBlocked: clothes and bags come off first; held or clipped things can go.
    const held = it.slot === 'main' || it.slot === 'off' || it.slot === 'belt';
    const worn = !!it.slot && (!held || !!d.bag);
    out.push(opt(V.drop, !worn, W.takeOffFirst, [{ do: 'drop', uid: it.uid }]));
  }
  out.push(opt(V.inspect, true, '', [{ do: 'inspect', where, uid: it.uid }]));
  return { title: d.name + (it.qty > 1 ? ' ×' + it.qty : ''), options: out };
}

/** A medical item: pills are taken at once; the rest open the health window (H). */
function medicalChoice(sim, d) {
  const T = texts(sim), V = T.verbs, W = T.why, M = sim.data.files.treatment;
  for (const how of ['painkillers', 'antibiotics']) {
    if (d.id !== M[how].item) continue;
    const why = treatBlocked(sim, how);
    return opt(how === 'painkillers' ? V.takePainkillers : V.takeAntibiotics, !why, W[why], [{ do: 'treat', how }], { primary: true });
  }
  const hurt = (sim.player.wounds || []).length > 0;
  return opt(V.firstAid, hurt, W.nothingToTreat, [{ do: 'health' }], { primary: true });
}

/**
 * Choices for a container or a body: search, open, take all.
 * @param {any} sim
 * @param {string} id
 * @returns {{title:string, options:Choice[]}}
 */
export function containerChoices(sim, id) {
  const T = texts(sim), V = T.verbs, W = T.why;
  const c = getContainer(sim, id);
  if (!c) return { title: '', options: [] };
  const reach = inReach(sim, c), out = [];
  const title = c.kind === 'body' ? T.body : c.kind === 'floor' ? T.floor : c.name;
  if (!c.searched) {
    out.push(opt(V.search, reach, W.outOfReach, [{ do: 'search', id }], { primary: true }));
    out.push(opt(V.takeAll, false, reach ? W.notSearched : W.outOfReach));
  } else {
    out.push(opt(V.open, reach, W.outOfReach, [{ do: 'open', id }], { primary: true }));
    out.push(opt(V.takeAll, reach && c.items.length > 0, reach ? W.empty : W.outOfReach, [{ do: 'takeAll', from: id }]));
  }
  const n = c.items.length;
  out.push(opt(V.inspect, true, '', undefined, { say: c.searched ? (n ? T.holds.replace('{n}', String(n)) : W.empty) : T.notSearchedYet }));
  // A sink has a tap: water too.
  if (waterSource(sim, id)) out.push(...waterChoices(sim, id).options.map((o) => ({ ...o, primary: false })));
  if (c.ref && c.ref.def && c.ref.id !== undefined && c.id.startsWith('f:')) out.push(...dismantleOptions(sim, c.ref));
  return { title: title + (c.searched ? ' · ' + T.searchedWord : ''), options: out };
}

/**
 * Choices at water: drink, fill an empty bottle, splash yourself (MILESTONE4.md).
 * @param {any} sim
 * @param {string} id
 * @returns {{title:string, options:Choice[]}}
 */
export function waterChoices(sim, id) {
  const T = texts(sim), V = T.verbs, W = T.why, src = waterSource(sim, id);
  if (!src) return { title: '', options: [] };
  const out = [];
  for (const [kind, label] of [['drinkWater', V.drinkWater], ['fillBottle', V.fillBottle], ['splash', V.splash]]) {
    if (!src.drink && kind !== 'splash') continue;
    const why = waterBlocked(sim, src, kind);
    out.push(opt(label, !why, W[why], [{ do: 'water', id, kind }], { primary: kind === 'drinkWater' }));
  }
  if (src.kind === 'creek') out.push(opt(V.inspect, true, '', undefined, { say: T.creekWater }));
  else if (waterSay(sim, src)) out.push(opt(V.inspect, true, '', undefined, { say: waterSay(sim, src) }));
  return { title: src.name, options: out };
}

/**
 * Choices at a bed or couch: sleep (greyed with the reason), or look.
 * @param {any} sim
 * @param {string} id
 * @returns {{title:string, options:Choice[]}}
 */
export function bedChoices(sim, id) {
  const S = sim.data.files.text.sleep, b = bedById(sim, id);
  if (!b) return { title: '', options: [] };
  const why = sleepBlocked(sim, id);
  const out = [opt(S.verb, !why, S.why[why], [{ do: 'sleep', id }], { primary: true })];
  const f = b.furn !== undefined ? furnitureById(sim, b.furn) : null;
  if (f) out.push(...dismantleOptions(sim, f));
  const brec = f ? builtRecord(sim, 'furniture', f.id) : null;
  if (brec) out.push(takeDownOption(sim, brec, 'furniture', f.id));
  return { title: b.name, options: out };
}

/**
 * Choices for a door or gate.
 * @param {any} sim
 * @param {any} door
 * @param {boolean} reach
 * @returns {{title:string, options:Choice[]}}
 */
export function doorChoices(sim, door, reach) {
  const T = texts(sim), V = T.verbs, W = T.why;
  const idx = sim.world.doors.indexOf(door);
  const out = [];
  if (door.locked) {
    // Locked (Milestone 5): greyed "Locked", and a crowbar can force it.
    out.push(opt(V.locked, false, reach ? W.isLocked : W.outOfReach, undefined, { primary: true }));
    const bar = sim.player.inv.some((i) => i.id === 'crowbar');
    out.push(opt(V.force, reach && bar, reach ? W.needCrowbar : W.outOfReach, [{ do: 'force', index: idx }]));
  } else out.push(opt(door.open ? V.close : V.openDoor, reach && !door.broken && !isBarricaded(door), door.broken ? W.broken : isBarricaded(door) ? W.barricaded : W.outOfReach, [{ do: 'door', index: idx }], { primary: true }));
  if (!door.broken) out.push(...barricadeOptions(sim, door, 'door', idx));
  const brec = door.built ? builtRecord(sim, 'door', idx) : null;
  if (brec) out.push(takeDownOption(sim, brec, 'door', idx));
  out.push(opt(V.inspect, true, '', undefined, { say: (door.broken ? T.doorBroken : door.locked ? T.doorLocked : door.open ? T.doorOpen : T.doorShut) + barState(sim, door) }));
  return { title: door.name, options: out };
}

/**
 * Choices for a window: there is nothing to do with one yet but look.
 * @param {any} sim
 * @param {any} win
 * @returns {{title:string, options:Choice[]}}
 */
export function windowChoices(sim, win) {
  const T = texts(sim);
  const say = (win.broken ? T.windowBroken : win.hp < win.maxHp ? T.windowCracked : T.windowIntact) + barState(sim, win);
  const out = win.broken ? [] : barricadeOptions(sim, win, 'window', win.index);
  out.push(opt(T.verbs.inspect, true, '', undefined, { say, primary: out.length === 0 }));
  return { title: T.window, options: out };
}

/** What is nailed over a door or window, in a sentence to add to what Inspect says. */
function barState(sim, b) {
  const S = texts(sim).barState, n = plankCount(b), max = sim.data.files.barricades.plank.max[b.kind ? 'door' : 'window'];
  const parts = [];
  if (hasMetal(b)) parts.push(S.metal);
  else if (n === 1) parts.push(S.plank);
  else if (n > 1) parts.push(S.planks.replace('{n}', String(n)).replace('{max}', String(max)));
  if (b.bar && b.bar.tarp) parts.push(S.tarp);
  return parts.length ? ' ' + parts.join(' ') : '';
}

/** The barricade choices for a door or window: a plank, sheet metal, a tarp (windows) or taking a piece off. */
function barricadeOptions(sim, b, t, i) {
  const V = texts(sim).verbs, W = texts(sim).why;
  const give = (what, verb) => {
    const why = barricadeBlocked(sim, what, b), secs = barricadeSeconds(sim, what).toFixed(0);
    return opt(verb + ' (' + secs + ' s)', !why, W[why], [{ do: 'barricade', what, bt: t, i }]);
  };
  const out = [give('plank', V.barPlank), give('metal', V.barMetal)];
  if (t === 'window') out.push(give('tarp', V.barTarp));
  if (isBarricaded(b)) { const why = removeBlocked(sim, b); out.push(opt(V.barOff + ' (' + barricadeSeconds(sim, 'remove').toFixed(0) + ' s)', !why, W[why], [{ do: 'unbar', bt: t, i }])); }
  return out;
}

/** Take apart, with its time, greyed with the reason when it cannot be done now. Nothing for furniture that cannot be taken apart. */
function dismantleOptions(sim, f) {
  if (!f || f.removed || !dismantleDef(sim, f)) return [];
  const why = dismantleBlocked(sim, f), W = texts(sim).why;
  return [opt(texts(sim).verbs.dismantle + ' (' + dismantleSeconds(sim, f).toFixed(0) + ' s)', !why, W[why], [{ do: 'dismantle', fid: f.id }])];
}

/**
 * Choices for a piece of furniture that is not a container or a bed: look at it, take it apart.
 * @param {any} sim
 * @param {number} fid
 * @returns {{title:string, options:Choice[]}}
 */
export function furnitureChoices(sim, fid) {
  const f = furnitureById(sim, fid);
  if (!f || f.removed) return { title: '', options: [] };
  const out = dismantleOptions(sim, f);
  const built = builtRecord(sim, 'furniture', f.id), util = utilFurnitureOptions(sim, f);
  if (util) out.unshift(...util.options);
  else if (built) out.push(takeDownOption(sim, built, 'furniture', f.id));
  if (util && built && !f.gen) out.push(takeDownOption(sim, built, 'furniture', f.id));
  out.push(opt(texts(sim).verbs.inspect, true, '', undefined, { say: util ? util.say : f.def.name + '.', primary: out.length === 0 }));
  return { title: f.def.name, options: out };
}

/**
 * Choices for a tripwire lying across the way: take it up, or look.
 * @param {any} sim
 * @param {number} id
 * @returns {{title:string, options:Choice[]}}
 */
export function trapChoices(sim, id) {
  const t = sim.traps.find((x) => x.id === id);
  if (!t) return { title: '', options: [] };
  const T = texts(sim), near = Math.hypot(t.x - sim.player.x, t.y - sim.player.y) <= 2;
  return { title: T.trap, options: [opt(T.verbs.takeUp, near, T.why.outOfReach, [{ do: 'takeUpTrap', id }], { primary: true }), opt(T.verbs.inspect, true, '', undefined, { say: T.trapSay })] };
}

/** Take down something somebody built, with half the materials back. */
function takeDownOption(sim, rec, what, ref) {
  const why = takeDownBlocked(sim, rec);
  const secs = rec.kind === 'generator' ? sim.data.files.utilities.generator.pickUpSeconds : barricadeSeconds(sim, 'remove');
  return opt(texts(sim).verbs.takeDown + ' (' + secs.toFixed(0) + ' s)', !why, texts(sim).why[why], [{ do: 'takeDown', what, ref }]);
}

/**
 * Choices for a wall or fence somebody built.
 * @param {any} sim
 * @param {number} index
 * @returns {{title:string, options:Choice[]}}
 */
export function structChoices(sim, index) {
  const s = sim.world.structs[index], rec = s && !s.broken ? builtRecord(sim, 'struct', index) : null;
  if (!rec) return { title: '', options: [] };
  const T = texts(sim), M = sim.data.files.text.make, wall = s.type === 'wall';
  const say = (wall ? M.wallSay : M.fenceSay).replace('{hp}', String(Math.round(s.hp))).replace('{max}', String(s.maxHp));
  return { title: wall ? M.wall : M.fence, options: [takeDownOption(sim, rec, 'struct', index), opt(T.verbs.inspect, true, '', undefined, { say, primary: false })] };
}
