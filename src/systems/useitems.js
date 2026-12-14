/**
 * Using what you carry (MILESTONE3.md, Eating and drinking, Carrying): open a tin, eat, drink, equip
 * a weapon, wear or take off clothes and bags, hold a torch, put batteries in. Each function checks
 * and then changes the inventory in one go (the timed-action queue calls it when the bar fills), so
 * nothing half happens. Food and drink change hunger and thirst (MILESTONE4.md); stale food is
 * worth half, and rotten food and creek water can make you sick.
 */
import { itemDef, takeFromList, addToList, makeItem } from '../entities/items.js';
import { syncHands, carryRoomFor } from './inventory.js';
import { putOnFloor, besideYou } from './containers.js';
import { addNeed } from './needs.js';
import { freshness } from './spoil.js';
import { catchStomachBug } from './illness.js';
import { chance } from '../core/random.js';

/**
 * The instance with this uid in the player's inventory, or null.
 * @param {any} sim
 * @param {number} uid
 * @returns {any|null}
 */
export function carried(sim, uid) {
  return sim.player.inv.find((i) => i.uid === uid) || null;
}

/**
 * A tin-opening tool carried: 'opener', else 'knife', else null.
 * @param {any} sim
 * @returns {'opener'|'knife'|null}
 */
export function tinTool(sim) {
  let knife = false;
  for (const it of sim.player.inv) {
    const d = itemDef(sim.data, it.id);
    if (it.id === 'can_opener') return 'opener';
    if (d.tags.includes('opens_tins')) knife = true;
  }
  return knife ? 'knife' : null;
}

/** Take one off a stack (a part keeps its own uid), changed by fn, and put it back. */
function changeOne(sim, it, fn) {
  const one = takeFromList(sim, sim.player.inv, it.uid, 1);
  fn(one);
  const keepSlot = one.slot;
  addToList(sim.data, sim.player.inv, one);
  if (keepSlot) one.slot = keepSlot;
  return one;
}

/** Leave an empty can or bottle behind: in your hands if you can carry it, else at your feet. */
function leaveEmpty(sim, id) {
  const e = makeItem(sim, id), p = sim.player;
  if (carryRoomFor(sim, e) >= 1) addToList(sim.data, p.inv, e);
  else { const at = besideYou(sim, p.x + Math.cos(p.facing) * 0.3, p.y + Math.sin(p.facing) * 0.3); putOnFloor(sim, e, at.x, at.y); }
  return e;
}

/**
 * Open one tin from a stack.
 * @param {any} sim
 * @param {number} uid
 * @returns {{ok:boolean, why?:string, item?:any}}
 */
export function openTin(sim, uid) {
  const it = carried(sim, uid);
  if (!it) return { ok: false, why: 'gone' };
  const d = itemDef(sim.data, it.id);
  if (!d.tags.includes('tin') || it.open) return { ok: false, why: 'notTin' };
  if (!tinTool(sim)) return { ok: false, why: 'noOpener' };
  const one = changeOne(sim, it, (x) => { x.open = true; });
  sim.bus.emit('tinOpened', { id: it.id, uid: one.uid, tool: tinTool(sim) });
  return { ok: true, item: one };
}

/** Eat or drink one serve. */
function consume(sim, uid, verb) {
  const it = carried(sim, uid);
  if (!it) return { ok: false, why: 'gone' };
  const d = itemDef(sim.data, it.id);
  if (verb === 'eat' && d.category !== 'food') return { ok: false, why: 'notFood' };
  if (verb === 'drink' && d.category !== 'drink') return { ok: false, why: 'notDrink' };
  if (d.tags.includes('tin') && !it.open) return { ok: false, why: 'sealed' };
  if (d.tags.includes('raw')) return { ok: false, why: 'raw' };
  if (d.tags.includes('hot')) return { ok: false, why: 'hot' };
  if (it.uses <= 0) return { ok: false, why: 'empty' };
  // What it does: hunger and thirst (half the hunger if stale), stress, and the risk of a bad
  // stomach from rotten food or creek water (MILESTONE4.md).
  const fresh = freshness(sim, it), I = sim.data.files.illness;
  let hunger = d.hunger || 0;
  if ((fresh === 'stale' || fresh === 'rotten') && hunger < 0) hunger *= I.staleHungerFactor;
  addNeed(sim, 'hunger', hunger);
  addNeed(sim, 'thirst', d.thirst || 0);
  if (d.stress) addNeed(sim, 'stress', d.stress);
  if (fresh === 'rotten' && chance(sim.rng, I.stomach.rottenChance)) catchStomachBug(sim, 'food');
  if (it.unsafe && chance(sim.rng, sim.data.files.water.unsafeChance)) catchStomachBug(sim, 'water');
  const one = changeOne(sim, it, (x) => { x.uses -= 1; if (d.spoilOpened && x.openAge === undefined) x.openAge = 0; });
  let left = null;
  if (one.uses <= 0 && !d.tags.includes('keep_empty')) {
    takeFromList(sim, sim.player.inv, one.uid);
    if (d.empty) left = leaveEmpty(sim, d.empty);
  }
  syncHands(sim);
  sim.bus.emit(verb === 'eat' ? 'ate' : 'drank', { id: d.id, name: d.name, hunger, thirst: d.thirst || 0, fresh, left: left ? left.id : null, finished: one.uses <= 0 });
  return { ok: true, item: one, left };
}

/**
 * Eat one serve of something (an opened tin, bread, an apple...).
 * @param {any} sim
 * @param {number} uid
 * @returns {{ok:boolean, why?:string, left?:any}}
 */
export function eat(sim, uid) { return consume(sim, uid, 'eat'); }

/**
 * Drink one serve.
 * @param {any} sim
 * @param {number} uid
 * @returns {{ok:boolean, why?:string, left?:any}}
 */
export function drink(sim, uid) { return consume(sim, uid, 'drink'); }

/**
 * Where an item would go if worn or held: its slot (the first free one it may use).
 * @param {any} sim
 * @param {any} d definition
 * @returns {string|null}
 */
export function slotFor(sim, d) {
  if (d.weapon) return 'main';
  if (!d.slot) return null;
  for (const s of d.slot) if (!sim.player.inv.some((i) => i.slot === s)) return s;
  return d.slot[0];
}

/**
 * Wear, hold or equip an item in a slot. Whatever was there comes off but stays carried.
 * @param {any} sim
 * @param {number} uid
 * @param {string} [slot] default: slotFor
 * @returns {{ok:boolean, why?:string, replaced?:any}}
 */
export function equip(sim, uid, slot) {
  const it = carried(sim, uid);
  if (!it) return { ok: false, why: 'gone' };
  const d = itemDef(sim.data, it.id);
  const s = slot || slotFor(sim, d);
  if (!s || (s !== 'main' && !(d.slot || []).includes(s))) return { ok: false, why: 'cannotWear' };
  if (it.slot === s) return { ok: true };
  const one = it.qty > 1 ? takeFromList(sim, sim.player.inv, it.uid, 1) : it;
  const old = sim.player.inv.find((i) => i.slot === s && i !== one);
  if (old) delete old.slot;
  if (one !== it) sim.player.inv.push(one);
  one.slot = s;
  if (one.lit && s !== 'off' && s !== 'belt') one.lit = false;
  syncHands(sim);
  sim.bus.emit('equipped', { id: d.id, name: d.name, slot: s, replaced: old ? old.id : null });
  return { ok: true, replaced: old };
}

/**
 * Take off or put away an item (it stays carried).
 * @param {any} sim
 * @param {number} uid
 * @returns {{ok:boolean, why?:string}}
 */
export function unequip(sim, uid) {
  const it = carried(sim, uid);
  if (!it || !it.slot) return { ok: false, why: 'gone' };
  const slot = it.slot;
  delete it.slot;
  if (it.lit) it.lit = false;
  addToList(sim.data, sim.player.inv, takeFromList(sim, sim.player.inv, it.uid));
  syncHands(sim);
  sim.bus.emit('unequipped', { id: it.id, name: itemDef(sim.data, it.id).name, slot });
  return { ok: true };
}

/**
 * Put fresh batteries in a torch (uses one Batteries).
 * @param {any} sim
 * @param {number} torchUid
 * @returns {{ok:boolean, why?:string}}
 */
export function refillTorch(sim, torchUid) {
  const t = carried(sim, torchUid);
  if (!t || !itemDef(sim.data, t.id).charge) return { ok: false, why: 'gone' };
  const b = sim.player.inv.find((i) => i.id === 'batteries');
  if (!b) return { ok: false, why: 'noBatteries' };
  takeFromList(sim, sim.player.inv, b.uid, 1);
  t.charge = itemDef(sim.data, t.id).charge;
  sim.bus.emit('torchRefilled', { uid: t.uid });
  return { ok: true };
}
