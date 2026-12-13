/**
 * Commands from the interface (inventory windows, right-click menus, the E key) turned into timed
 * actions. The interface never changes the simulation itself: it sends {do: ...} objects through the
 * step input, and this file checks them and queues the work.
 *   search {id} · open {id} · move {from, to, uid, qty?} · moveKind {from, to, id} · takeAll {from}
 *   equip {uid, slot?, from?} · unequip {uid} · eat {uid, from?} · drink {uid, from?} · openTin {uid}
 *   drop {uid, qty?} · refill {uid} · cancel · lure {id} · inspect {where, uid}
 */
import { getContainer, inReach } from './containers.js';
import { moveBlocked, floorHere } from './inventory.js';
import { queueAction, cancelActions } from './actions.js';
import { carried, tinTool } from './useitems.js';
import { itemDef, stateWord } from '../entities/items.js';
import { useDoor, doorInReach } from './interact.js';
import { toggleTorch } from './torch.js';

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
  const T = sim.data.files.text.inventory;
  say(sim, T.searchStart.replace('{name}', c.name.toLowerCase()));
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
    switch (c.do) {
      case 'cancel': cancelActions(sim, 'esc'); break;
      case 'torch': toggleTorch(sim); break;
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
      case 'takeAll': {
        const box = getContainer(sim, c.from);
        if (!box) break;
        if (!box.items.length) { say(sim, why(sim, 'empty')); break; }
        for (const it of box.items.slice()) if (!queueMove(sim, c.from, 'inv', it.uid)) break;
        break;
      }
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
      default: break;
    }
  }
}

/** An item in a container's list. */
function findIn(sim, where, uid) {
  if (!where || where === 'inv') return null;
  const c = getContainer(sim, where);
  return c ? c.items.find((i) => i.uid === uid) || null : null;
}
