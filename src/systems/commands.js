/**
 * Commands from the interface (inventory windows, right-click menus, the E key) turned into timed
 * actions. The interface never changes the simulation itself: it sends {do: ...} objects through the
 * step input, and this file checks them and queues the work.
 *   search {id} · open {id} · move {from, to, uid, qty?} · moveKind {from, to, id} · takeAll {from}
 *   equip {uid, slot?, from?} · unequip {uid} · eat {uid, from?} · drink {uid, from?} · openTin {uid}
 *   drop {uid, qty?} · refill {uid} · cancel · lure {id} · inspect {where, uid}
 *   water {id, kind} · treat {how, wound?} · tear {uid} · health (open the health window)
 *   force {index} (a locked door, with a crowbar) · sleep {id} · wake (asleep, only wake is taken) · pastime {uid} (newspaper, cards)
 */
import { getContainer, inReach } from './containers.js';
import { moveBlocked, floorHere } from './inventory.js';
import { queueAction, cancelActions } from './actions.js';
import { carried, tinTool } from './useitems.js';
import { itemDef, stateWord, unitWeight } from '../entities/items.js';
import { carryLimit, carriedWeight } from './inventory.js';
import { listWords } from './invlog.js';
import { useDoor, doorInReach } from './interact.js';
import { toggleTorch } from './torch.js';
import { waterBlocked, waterSource } from './water.js';
import { treatBlocked, tearBlocked } from './firstaid.js';
import { startSleep, wake } from './sleep.js';
import { pastimeBlocked } from './pastime.js';
import { readBlocked } from './books.js';
import { barricadeBlocked, removeBlocked } from './barricade.js';
import { barrierOf } from './actions.js';
import { dismantleBlocked, furnitureById } from './dismantle.js';
import { craftBlocked } from './crafting.js';
import { setTrapBlocked, takeUpTrap } from './traps.js';
import { buildBlocked, structureDef, builtRecord, takeDownBlocked } from './building.js';
import { utilCommand } from './utilactions.js';

/** Say something in the log. */
function say(sim, text, tone = 'info') { sim.bus.emit('message', { text, tone }); }
function why(sim, key) { return sim.data.files.text.inventory.why[key] || key; }

/**
 * Queue moving a stack (or part of it). Returns false and says why if it cannot start.
 * @param {any} sim
 * @param {string} from
 * @param {string} to
 * @param {number} uid
 * @param {number} [qty]
 * @returns {boolean}
 */
export function queueMove(sim, from, to, uid, qty) {
  const reason = moveBlocked(sim, from, to, uid);
  if (reason) { say(sim, why(sim, reason), 'warn'); return false; }
  return queueAction(sim, { kind: 'move', from, to, uid, qty });
}

/** Queue a move into your hands first if the item is in a container; returns the uid to use next. */
function fetchFirst(sim, from, uid) {
  if (!from || from === 'inv') return carried(sim, uid) ? uid : null;
  return queueMove(sim, from, 'inv', uid) ? uid : null;
}

/**
 * Search a container, or (if it has been searched) open it in the inventory window.
 * @param {any} sim
 * @param {string} id
 * @returns {boolean}
 */
export function searchOrOpen(sim, id) {
  const c = getContainer(sim, id);
  if (!c) { say(sim, why(sim, 'gone')); return false; }
  if (!inReach(sim, c)) { say(sim, why(sim, 'outOfReach'), 'warn'); return false; }
  if (c.searched) { sim.bus.emit('openContainer', { id }); return true; }
  // Already searching it: pressing again changes nothing.
  if ((sim.player.queue || []).some((a) => a.kind === 'search' && a.cid === id)) return false;
  const T = sim.data.files.text.inventory;
  say(sim, T.searchStart.replace('{name}', c.name.toLowerCase()));
  // The first time in a run, say what stops a timed action (reference 10).
  if (!sim.toldHowToStop) { sim.toldHowToStop = true; say(sim, T.howToStop); }
  return queueAction(sim, { kind: 'search', cid: id });
}

/**
 * Apply the interface's commands for this step.
 * @param {any} sim
 * @param {any[]} cmds
 * @returns {void}
 */
export function applyCommands(sim, cmds) {
  if (!cmds || !cmds.length) return;
  const p = sim.player;
  for (const c of cmds) {
    if (p.dead) return;
    // Asleep, only Wake up is taken; anything else says why it did nothing.
    if (p.sleep) {
      if (c.do === 'wake') wake(sim, 'esc');
      else if (c.do !== 'cancel' && c.do !== 'inspect') say(sim, why(sim, 'asleep'), 'warn');
      continue;
    }
    switch (c.do) {
      case 'cancel': cancelActions(sim, 'esc'); break;
      case 'torch': toggleTorch(sim); break;
      case 'water': {
        const why2 = waterBlocked(sim, waterSource(sim, c.id), c.kind);
        if (why2) say(sim, why(sim, why2), 'warn'); else queueAction(sim, { kind: c.kind, id: c.id });
        break;
      }
      case 'treat': {
        const w2 = treatBlocked(sim, c.how, c.wound);
        if (w2) { say(sim, why(sim, w2), 'warn'); break; }
        // The same treatment already waiting: asking again changes nothing.
        if ((p.queue || []).some((a) => a.kind === 'treat' && a.how === c.how && a.wound === c.wound)) break;
        queueAction(sim, { kind: 'treat', how: c.how, wound: c.wound });
        break;
      }
      case 'tear': {
        const w2 = tearBlocked(sim, c.uid);
        if (w2) say(sim, why(sim, w2), 'warn'); else queueAction(sim, { kind: 'tear', uid: c.uid });
        break;
      }
      case 'health': sim.bus.emit('openHealth', {}); break;
      case 'barricade': {
        const b = barrierOf(sim, c), w4 = b ? barricadeBlocked(sim, c.what, b) : 'gone';
        if (w4) say(sim, why(sim, w4), 'warn'); else queueAction(sim, { kind: 'barricade', what: c.what, bt: c.bt, i: c.i });
        break;
      }
      case 'unbar': {
        const b = barrierOf(sim, c), w5 = b ? removeBlocked(sim, b) : 'gone';
        if (w5) say(sim, why(sim, w5), 'warn'); else queueAction(sim, { kind: 'unbar', bt: c.bt, i: c.i });
        break;
      }
      case 'dismantle': {
        const f = furnitureById(sim, c.fid), w6 = dismantleBlocked(sim, f);
        if (w6) say(sim, why(sim, w6), 'warn'); else queueAction(sim, { kind: 'dismantle', fid: c.fid });
        break;
      }
      case 'craft': {
        const w7 = craftBlocked(sim, c.id);
        if (w7) say(sim, why(sim, w7), 'warn'); else queueAction(sim, { kind: 'craft', id: c.id });
        break;
      }
      case 'setTrap': {
        const w8 = setTrapBlocked(sim, c.uid);
        if (w8) say(sim, why(sim, w8), 'warn'); else queueAction(sim, { kind: 'setTrap', uid: c.uid });
        break;
      }
      case 'takeUpTrap': { const r = takeUpTrap(sim, c.id); if (!r.ok) say(sim, why(sim, r.why), 'warn'); break; }
      case 'build': {
        const spot = { x: c.x, y: c.y, side: c.side, face: c.face }, w9 = buildBlocked(sim, c.sid, spot);
        if (w9) { say(sim, why(sim, w9), 'warn'); break; }
        const R = sim.data.files.buildables.reach;
        if (Math.hypot(c.x + 0.5 - p.x, c.y + 0.5 - p.y) <= R) { p.walkTo = null; queueAction(sim, { kind: 'build', sid: c.sid, spot }); }
        else p.walkTo = { x: c.x + 0.5, y: c.y + 0.5, sid: c.sid, spot, t: 0 };
        break;
      }
      case 'takeDown': {
        const rec = builtRecord(sim, c.what, c.ref), w10 = takeDownBlocked(sim, rec);
        if (w10) say(sim, why(sim, w10), 'warn'); else queueAction(sim, { kind: 'takeDown', what: c.what, ref: c.ref });
        break;
      }
      case 'openBook': sim.bus.emit('openBook', { uid: c.uid }); break;
      case 'stopRead': { const q0 = p.queue && p.queue[0]; if (q0 && q0.kind === 'read') cancelActions(sim, 'esc'); break; }
      case 'read': {
        const w3 = readBlocked(sim, c.uid);
        if (w3) say(sim, why(sim, w3), 'warn'); else queueAction(sim, { kind: 'read', uid: c.uid });
        break;
      }
      case 'pastime': {
        const w2 = pastimeBlocked(sim, c.uid);
        if (w2) say(sim, why(sim, w2), 'warn'); else queueAction(sim, { kind: 'pastime', uid: c.uid });
        break;
      }
      case 'sleep': { const r = startSleep(sim, c.id); if (!r.ok) say(sim, sim.data.files.text.sleep.why[r.why] || r.why, 'warn'); break; }
      case 'force': {
        const d = sim.world.doors[c.index];
        if (!d || !d.locked) break;
        if (!doorInReach(sim, d)) { say(sim, why(sim, 'outOfReach'), 'warn'); break; }
        if (!p.inv.some((i) => i.id === 'crowbar')) { say(sim, why(sim, 'needCrowbar'), 'warn'); break; }
        if ((p.queue || []).some((a) => a.kind === 'force')) break;
        queueAction(sim, { kind: 'force', index: c.index });
        break;
      }
      case 'door': {
        const d = sim.world.doors[c.index];
        if (d && doorInReach(sim, d)) useDoor(sim, d); else say(sim, why(sim, 'outOfReach'), 'warn');
        break;
      }
      case 'search': case 'open': searchOrOpen(sim, c.id); break;
      case 'move': queueMove(sim, c.from, c.to, c.uid, c.qty); break;
      case 'moveKind': {
        const src = c.from === 'inv' ? p.inv : (getContainer(sim, c.from) || { items: [] }).items;
        for (const it of src.filter((s) => s.id === c.id && (c.from !== 'inv' || !s.slot))) queueMove(sim, c.from, c.to, it.uid);
        break;
      }
      case 'takeAll': takeAllPlanned(sim, c.from); break;
      case 'drop': queueMove(sim, 'inv', floorHere(sim).id, c.uid, c.qty); break;
      case 'equip': { const u = fetchFirst(sim, c.from, c.uid); if (u !== null) queueAction(sim, { kind: 'equip', uid: u, slot: c.slot }); break; }
      case 'unequip': if (carried(sim, c.uid)) queueAction(sim, { kind: 'unequip', uid: c.uid }); break;
      case 'openTin': { const u = fetchFirst(sim, c.from, c.uid); if (u !== null) queueAction(sim, { kind: 'openTin', uid: u }); break; }
      case 'eat': case 'drink': {
        const u = fetchFirst(sim, c.from, c.uid);
        if (u === null) break;
        const it = carried(sim, u) || findIn(sim, c.from, c.uid);
        const d = it && itemDef(sim.data, it.id);
        // A sealed tin is opened first (if you have something to open it with).
        if (d && d.tags.includes('tin') && !it.open) {
          if (!tinTool(sim)) { say(sim, why(sim, 'noOpener'), 'warn'); break; }
          queueAction(sim, { kind: 'openTin', uid: u });
        }
        queueAction(sim, { kind: c.do, uid: u, itemId: d ? d.id : null });
        break;
      }
      case 'refill': if (carried(sim, c.uid)) queueAction(sim, { kind: 'refill', uid: c.uid }); break;
      case 'lure': if (carried(sim, c.uid)) { p.lure = carried(sim, c.uid).id; say(sim, sim.data.files.text.inventory.lureChosen.replace('{name}', itemDef(sim.data, p.lure).name.toLowerCase())); } break;
      case 'inspect': {
        const it = c.where === 'inv' ? carried(sim, c.uid) : findIn(sim, c.where, c.uid);
        if (!it) break;
        const d = itemDef(sim.data, it.id), T = sim.data.files.text.inventory;
        say(sim, d.name + ' (' + stateWord(sim.data, it, T.state) + '). ' + d.about);
        break;
      }
      default: utilCommand(sim, c, (s2, k) => why(s2, k)); break;
    }
  }
}

/**
 * Take all: queue moves for as much as will fit (part of a stack if need be) and say what is left.
 * @param {any} sim
 * @param {string} from container id
 * @returns {void}
 */
export function takeAllPlanned(sim, from) {
  const box = getContainer(sim, from);
  if (!box) return;
  if (!box.items.length) { say(sim, why(sim, 'empty')); return; }
  const reason = moveBlocked(sim, from, 'inv', box.items[0].uid);
  if (reason === 'outOfReach' || reason === 'notSearched' || reason === 'overloaded') { say(sim, why(sim, reason), 'warn'); return; }
  const C = sim.data.files.player.carry, T = sim.data.files.text.inventory;
  let room = carryLimit(sim) * C.pickUpLimit - carriedWeight(sim) + 1e-9;
  const left = [];
  // Moves already queued (a second Take all) are not queued again, and their weight is spoken for.
  const queued = new Set();
  for (const a of sim.player.queue || []) {
    if (a.kind !== 'move' || a.to !== 'inv') continue;
    queued.add(a.uid);
    const q = (getContainer(sim, a.from) || { items: [] }).items.find((i) => i.uid === a.uid);
    if (q) room -= unitWeight(itemDef(sim.data, q.id), q) * Math.min(q.qty, a.qty ?? q.qty);
  }
  for (const it of box.items.slice()) {
    if (queued.has(it.uid)) continue;
    const unit = unitWeight(itemDef(sim.data, it.id), it);
    const n = unit <= 0 ? it.qty : Math.min(it.qty, Math.floor(room / unit));
    if (n > 0) { queueAction(sim, { kind: 'move', from, to: 'inv', uid: it.uid, qty: n }); room -= n * unit; }
    if (n < it.qty) left.push(itemDef(sim.data, it.id).name.toLowerCase() + (it.qty - n > 1 ? ' \u00d7' + (it.qty - n) : ''));
  }
  if (left.length) say(sim, T.leftBehind.replace('{list}', listWords(left)), 'warn');
}

/** An item in a container's list. */
function findIn(sim, where, uid) {
  if (!where || where === 'inv') return null;
  const c = getContainer(sim, where);
  return c ? c.items.find((i) => i.uid === uid) || null : null;
}
