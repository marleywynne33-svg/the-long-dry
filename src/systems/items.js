/**
 * Loose items and the weapon in hand. Items on the ground live in floor containers (one per tile,
 * systems/containers.js) and keep the spot they were dropped on. The map lays a cricket bat on the
 * verandah and a fence picket by the woodpile. E on a weapon at your feet swaps it with the one in
 * your hand (that one is put down where you stand) once the swap has had time; E on anything else
 * takes it. Both only within reach with no wall or glass between. A weapon wears with
 * every hit and breaks after its number of hits (data/combat.json breaksAfter).
 */
import { mapItems } from '../world/mapbuild.js';
import { makeItem, itemDef, itemIndex, addToList, takeFromList } from '../entities/items.js';
import { putOnFloor, itemReachable, besideYou } from './containers.js';
import { syncHands, carryRoomFor, loadInfo } from './inventory.js';

/**
 * The item id for a combat weapon key ('bat' -> 'cricket_bat'); ids pass straight through.
 * @param {any} sim
 * @param {string} type
 * @returns {string}
 */
export function itemIdFor(sim, type) {
  const idx = itemIndex(sim.data);
  if (idx.has(type)) return type;
  for (const d of idx.values()) if (d.weapon === type) return d.id;
  throw new Error('There is no item or weapon called "' + type + '".');
}

/**
 * Every item lying on the ground (a flat list, for drawing and for E).
 * @param {any} sim
 * @returns {any[]}
 */
export function floorItems(sim) {
  const out = [];
  for (const c of sim.floor.values()) for (const it of c.items) out.push(it);
  return out;
}

/**
 * Lay the map's items on the ground. A weapon the scenario puts in the player's hands is left out.
 * @param {any} sim
 * @param {string|null} inHand weapon key or item id
 * @returns {void}
 */
export function placeWorldItems(sim, inHand) {
  for (const c of sim.floor.values()) c.items.length = 0;
  const skip = inHand ? itemIdFor(sim, inHand) : null;
  for (const it of mapItems(sim.data, sim.world.mapId)) {
    const id = itemIdFor(sim, it.type);
    if (id === skip) continue;
    putOnFloor(sim, makeItem(sim, id, { qty: it.qty || 1 }), it.at[0], it.at[1], it.rot || 0);
  }
}

/**
 * Put a new item on the ground.
 * @param {any} sim
 * @param {string} type item id or weapon key
 * @param {number} x
 * @param {number} y
 * @param {number} [rot] radians
 * @param {number} [hits] wear so far (weapons)
 * @returns {any} the instance
 */
export function dropItem(sim, type, x, y, rot, hits = 0) {
  const id = itemIdFor(sim, type), d = itemDef(sim.data, id);
  const it = makeItem(sim, id);
  if (d.weapon && hits) it.cond = Math.max(0, 100 - (100 * hits) / sim.data.files.combat.attacks[sim.data.files.combat.weapons[d.weapon].attack].breaksAfter);
  putOnFloor(sim, it, x, y, rot);
  return it;
}

/**
 * Put a weapon straight into the player's hand (any weapon already there goes into the inventory).
 * @param {any} sim
 * @param {string} type weapon key or item id
 * @returns {any} the instance
 */
export function giveWeapon(sim, type) {
  const id = itemIdFor(sim, type);
  if (!itemDef(sim.data, id).weapon) throw new Error('"' + type + '" is not a weapon.');
  for (const it of sim.player.inv) if (it.slot === 'main') delete it.slot;
  const it = makeItem(sim, id);
  it.slot = 'main';
  sim.player.inv.push(it);
  syncHands(sim);
  return it;
}

/**
 * The nearest item on the ground within reach that the player is roughly facing, or null.
 * @param {any} sim
 * @returns {any|null}
 */
export function itemInReach(sim) {
  const p = sim.player, reach = sim.data.files.player.reach;
  let best = null, bestScore = Infinity;
  const fx = Math.cos(p.facing), fy = Math.sin(p.facing);
  for (const c of sim.floor.values()) {
    if (!c.items.length || Math.abs(c.x - p.x) > reach + 1 || Math.abs(c.y - p.y) > reach + 1) continue;
    for (const it of c.items) {
      const dx = it.x - p.x, dy = it.y - p.y, d = Math.hypot(dx, dy);
      if (d > reach || !itemReachable(sim, it)) continue;
      const toward = d > 1e-6 ? (dx * fx + dy * fy) / d : 1;
      const score = d - 0.45 * toward;
      if (score < bestScore) { bestScore = score; best = it; }
    }
  }
  return best;
}

/** The floor container holding an instance. */
function floorOf(sim, item) {
  for (const c of sim.floor.values()) if (c.items.includes(item)) return c;
  return null;
}

/**
 * Pick an item up (E). A weapon goes into your hand and the one you held is put down where you
 * stand; anything else goes into what you carry, if you can carry it.
 * @param {any} sim
 * @param {any} item instance on the ground
 * @returns {boolean} true if it was picked up
 */
export function pickUp(sim, item) {
  const p = sim.player, c = floorOf(sim, item);
  if (!c) return false;
  const d = itemDef(sim.data, item.id);
  const held = d.weapon ? p.inv.find((i) => i.slot === 'main') : null;
  const heldKg = held ? itemDef(sim.data, held.id).weight : 0;
  if (carryRoomFor(sim, item) < item.qty && !(held && heldKg >= d.weight)) {
    sim.bus.emit('message', { text: sim.data.files.text.inventory.why[loadInfo(sim).canPickUp ? 'tooHeavy' : 'overloaded'], tone: 'warn' });
    return false;
  }
  const { x, y } = item;
  const it = takeFromList(sim, c.items, item.uid);
  if (held) {
    takeFromList(sim, p.inv, held.uid);
    const spot = besideYou(sim, p.x + Math.cos(p.facing + 2.2) * 0.35, p.y + Math.sin(p.facing + 2.2) * 0.35);
    putOnFloor(sim, held, spot.x, spot.y, p.facing);
    sim.bus.emit('itemDropped', { type: held.type, id: held.id, name: itemDef(sim.data, held.id).name, x: held.x, y: held.y });
  }
  if (d.weapon && !p.inv.some((i) => i.slot === 'main')) { it.slot = 'main'; p.inv.push(it); }
  else addToList(sim.data, p.inv, it);
  syncHands(sim);
  sim.bus.emit('itemPicked', { type: it.type, id: it.id, name: d.name, x, y });
  return true;
}

/**
 * How worn the weapon in hand is: 1 new .. 0 about to break; 1 for bare hands.
 * @param {any} sim
 * @returns {number}
 */
export function weaponCondition(sim) {
  const w = sim.player.weapon;
  return w ? Math.max(0, w.cond / 100) : 1;
}

/**
 * Wear the weapon in hand by one hit; at nothing left it breaks and is gone.
 * @param {any} sim
 * @returns {boolean} true if it broke
 */
export function wearWeapon(sim) {
  const p = sim.player, w = p.weapon;
  if (!w) return false;
  const c = sim.data.files.combat, a = c.attacks[c.weapons[w.type].attack];
  if (!a.breaksAfter) return false;
  w.cond -= 100 / a.breaksAfter;
  if (w.cond > 1e-6) return false;
  takeFromList(sim, p.inv, w.uid);
  syncHands(sim);
  sim.bus.emit('weaponBroke', { type: w.type, id: w.id, name: c.weapons[w.type].name, x: p.x, y: p.y });
  return true;
}
