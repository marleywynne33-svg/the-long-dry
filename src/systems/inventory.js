/**
 * What the player carries (MILESTONE3.md, Carrying). One list, sim.player.inv, of item instances;
 * an instance with a slot is worn or held there (head, torso, legs, feet, hands, back, belt, main,
 * off). The comfortable limit is 12 kg plus what worn bags add; bags and everything carried count,
 * worn clothing does not. Load stages slow you and cost stamina. Moving items between you and a
 * container is all-or-nothing per call: the counts always add up, nothing is lost or copied.
 */
import { makeItem, itemDef, stackWeight, unitWeight, addToList, takeFromList } from '../entities/items.js';
import { getContainer, inReach, roomFor, putOnFloor, floorAt, itemReachable } from './containers.js';
import { skillBonus } from './skills.js';

/**
 * Give the player the starting clothes (work shirt, jeans, boots) and nothing else.
 * @param {any} sim
 * @returns {void}
 */
export function initInventory(sim) {
  const p = sim.player;
  p.inv = [];
  for (const id of sim.data.files.player.carry.start) {
    const it = makeItem(sim, id);
    it.slot = itemDef(sim.data, id).slot[0];
    p.inv.push(it);
  }
  syncHands(sim);
}

/**
 * The instance in a slot, or null.
 * @param {any} sim
 * @param {string} slot
 * @returns {any|null}
 */
export function inSlot(sim, slot) {
  return sim.player.inv.find((i) => i.slot === slot) || null;
}

/**
 * Point player.weapon at the weapon in the main hand (combat reads it), or null.
 * @param {any} sim
 * @returns {void}
 */
export function syncHands(sim) {
  const m = inSlot(sim, 'main');
  sim.player.weapon = m && itemDef(sim.data, m.id).weapon ? m : null;
}

/**
 * How much the player can carry comfortably: 12 kg plus worn bags.
 * @param {any} sim
 * @returns {number}
 */
export function carryLimit(sim) {
  const C = sim.data.files.player.carry;
  // Strength adds half a kilogram of comfortable carrying a level.
  let kg = C.comfortable + skillBonus(sim, 'strength', 'carryKg');
  for (const it of sim.player.inv) if (it.slot && C.bagSlots.includes(it.slot)) kg += itemDef(sim.data, it.id).bag || 0;
  return kg;
}

/**
 * Weight carried: everything except worn clothing.
 * @param {any} sim
 * @returns {number}
 */
export function carriedWeight(sim) {
  const C = sim.data.files.player.carry;
  let kg = 0;
  for (const it of sim.player.inv) if (!(it.slot && C.clothingSlots.includes(it.slot))) kg += stackWeight(sim.data, it);
  return kg;
}

/**
 * The load stage: kg, limit, ratio, index 0..3 and its effects (speed, stamina, run, word, note).
 * @param {any} sim
 * @returns {any}
 */
export function loadInfo(sim) {
  const C = sim.data.files.player.carry;
  const kg = carriedWeight(sim), limit = carryLimit(sim), ratio = kg / limit;
  let i = 0;
  while (i < C.stages.length - 1 && C.stages[i].upTo !== null && ratio > C.stages[i].upTo + 1e-9) i++;
  return { kg, limit, ratio, index: i, ...C.stages[i], canPickUp: ratio <= C.pickUpLimit + 1e-9 };
}

/**
 * How many of an instance the player could take without going over the pick-up limit (150%).
 * @param {any} sim
 * @param {any} it
 * @returns {number}
 */
export function carryRoomFor(sim, it) {
  const C = sim.data.files.player.carry;
  const free = carryLimit(sim) * C.pickUpLimit - carriedWeight(sim);
  const unit = unitWeight(itemDef(sim.data, it.id), it);
  return unit <= 0 ? it.qty : Math.max(0, Math.min(it.qty, Math.floor((free + 1e-9) / unit)));
}

/** The list behind an endpoint: 'inv' or a container id. */
function listOf(sim, where) {
  if (where === 'inv') return sim.player.inv;
  const c = getContainer(sim, where);
  return c ? c.items : null;
}

/**
 * Why a move cannot start, or null if it can (checked again when it completes).
 * @param {any} sim
 * @param {string} from 'inv' or container id
 * @param {string} to 'inv' or container id
 * @param {number} uid
 * @returns {string|null} reason key (text.json inventory.why)
 */
export function moveBlocked(sim, from, to, uid) {
  if (from === to) return 'same';
  for (const end of [from, to]) {
    if (end === 'inv') continue;
    const c = getContainer(sim, end);
    if (!c) return 'gone';
    if (!c.searched) return 'notSearched';
    if (!inReach(sim, c)) return 'outOfReach';
  }
  const list = listOf(sim, from);
  const it = list && list.find((s) => s.uid === uid);
  if (!it) return 'gone';
  // On the floor, reach is to the thing itself, not just to its tile.
  if (from.startsWith('floor:') && !itemReachable(sim, it)) return 'outOfReach';
  // Clothes and bags come off first; things in your hands or clipped to your belt can go straight.
  const held = it.slot === 'main' || it.slot === 'off' || it.slot === 'belt';
  if (from === 'inv' && it.slot && (!held || itemDef(sim.data, it.id).bag)) return 'takeOffFirst';
  if (to === 'inv' && carryRoomFor(sim, it) === 0) return loadInfo(sim).canPickUp ? 'tooHeavy' : 'overloaded';
  if (to !== 'inv') { const c = getContainer(sim, to); if (c && roomFor(sim, c, it) === 0) return 'full'; }
  return null;
}

/**
 * Move up to qty of a stack (default all) between the player and a container, or between two
 * containers. Moves as many as fit; the rest stays where it was.
 * @param {any} sim
 * @param {string} from
 * @param {string} to
 * @param {number} uid
 * @param {number} [qty]
 * @returns {{ok:boolean, moved:number, left:number, reason:string|null, item:any}}
 */
export function moveItem(sim, from, to, uid, qty) {
  const why = moveBlocked(sim, from, to, uid);
  const src = listOf(sim, from);
  const it = src ? src.find((s) => s.uid === uid) : null;
  if (why || !it) return { ok: false, moved: 0, left: it ? it.qty : 0, reason: why || 'gone', item: it };
  const want = Math.min(it.qty, qty ?? it.qty);
  const fits = to === 'inv' ? carryRoomFor(sim, it) : roomFor(sim, getContainer(sim, to), it);
  const n = Math.min(want, fits);
  const part = takeFromList(sim, src, uid, n);
  if (!part) return { ok: false, moved: 0, left: it.qty, reason: 'gone', item: it };
  if (part.slot === 'main' || part.slot === 'off' || part.slot === 'belt') delete part.slot;
  if (to !== 'inv') delete part.lit;
  if (to === 'inv') addToList(sim.data, sim.player.inv, part);
  else {
    const c = getContainer(sim, to);
    if (c.kind === 'floor') { const p = sim.player; putOnFloor(sim, part, p.x + (c.tx + 0.5 - p.x) * 0.3, p.y + (c.ty + 0.5 - p.y) * 0.3, undefined, c.z || 0); }
    else addToList(sim.data, c.items, part);
  }
  syncHands(sim);
  sim.bus.emit('itemMoved', { id: part.id, qty: n, from, to });
  return { ok: true, moved: n, left: want - n, reason: n < want ? (to === 'inv' ? 'tooHeavy' : 'full') : null, item: part };
}

/**
 * The floor container under the player (where dropped things go).
 * @param {any} sim
 * @returns {any}
 */
export function floorHere(sim) {
  const p = sim.player;
  return floorAt(sim, Math.floor(p.x), Math.floor(p.y), p.z || 0);
}

/**
 * Take everything from a container that fits. Returns what was moved and what was left behind.
 * @param {any} sim
 * @param {string} from container id
 * @returns {{moved:number, left:{id:string, qty:number}[], reason:string|null}}
 */
export function takeAll(sim, from) {
  const c = getContainer(sim, from);
  const out = { moved: 0, left: [], reason: null };
  if (!c) { out.reason = 'gone'; return out; }
  for (const it of c.items.slice()) {
    const r = moveItem(sim, from, 'inv', it.uid);
    out.moved += r.moved;
    if (r.left > 0 || !r.ok) { out.left.push({ id: it.id, qty: r.ok ? r.left : it.qty }); out.reason = out.reason || r.reason; }
  }
  return out;
}
