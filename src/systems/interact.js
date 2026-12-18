/**
 * The E key: the most obvious action on what the mouse points at (if it is within reach), otherwise
 * on the nearest thing in reach. Doors and gates open or shut; a weapon at your feet is swapped for
 * the one in your hand; anything else on the ground is picked up; a container or body is searched,
 * or opened in the inventory window once searched. Keeps sim.focus on what E would act on, so the
 * interface can show a hint.
 */
import { findReachableDoor, toggleDoor, setDoorOpen } from '../world/doors.js';
import { doorCentre, sideOfDoor } from '../world/doorgeom.js';
import { emitNoise } from './noise.js';
import { itemInReach } from './items.js';
import { containersInReach, nearestPoint, getContainer, inReach, itemReachable, floorId } from './containers.js';
import { searchOrOpen, queueMove, applyCommands } from './commands.js';
import { waterNearby, waterSource, waterInReach } from './water.js';
import { queueAction } from './actions.js';
import { itemDef } from '../entities/items.js';
import { isBarricaded } from '../world/bars.js';

/**
 * Open or shut a door (E, or Open/Close in its menu). Says why if it will not move.
 * @param {any} sim
 * @param {any} door
 * @returns {boolean} true if it moved
 */
export function useDoor(sim, door) {
  const p = sim.player;
  // Nailed up: it stays shut until the barricade is off.
  if (isBarricaded(door)) {
    sim.bus.emit('message', { text: sim.data.files.text.inventory.why.barricaded, tone: 'info' });
    return false;
  }
  // Zombies standing in the way stop a door shutting (or swinging open into them).
  const bodies = [p];
  for (const z of sim.zombies) if (z.state !== 'dead' && z.state !== 'down') bodies.push(z);
  const res = toggleDoor(sim.world, door, p, bodies);
  const c = doorCentre(door);
  if (res.ok) {
    sim.bus.emit('door', { door, action: res.opened ? 'open' : 'close', x: c.x, y: c.y });
    return true;
  }
  sim.bus.emit('door', { door, action: 'blocked', reason: res.reason, x: c.x, y: c.y });
  const msgs = sim.data.files.text.messages;
  const hasBar = sim.player.inv.some((i) => i.id === 'crowbar');
  sim.bus.emit('message', { text: res.reason === 'inDoorway' ? msgs.inDoorway : res.reason === 'broken' ? msgs.broken : res.reason === 'locked' ? (hasBar ? msgs.lockedCrowbar : msgs.locked) : msgs.blocked, tone: 'info' });
  return false;
}

/**
 * Break a locked door's lock with a crowbar (the 8 s bar has filled): it is unlocked and swings open
 * away from you, with a crack that carries 12 m.
 * @param {any} sim
 * @param {any} door
 * @returns {void}
 */
export function forceDoor(sim, door) {
  const p = sim.player, c = doorCentre(door);
  door.locked = false;
  const swing = -sideOfDoor(door, p.x, p.y);
  setDoorOpen(sim.world, door, true, swing);
  emitNoise(sim, c.x, c.y, sim.data.files.actions.noise.forceDoor, 'forceDoor');
  sim.bus.emit('door', { door, action: 'open', x: c.x, y: c.y });
  sim.bus.emit('message', { text: sim.data.files.text.messages.forced, tone: 'info' });
}

/**
 * Is a door close enough to work?
 * @param {any} sim
 * @param {any} door
 * @returns {boolean}
 */
export function doorInReach(sim, door) {
  const p = sim.player, c = doorCentre(door);
  return Math.hypot(c.x - p.x, c.y - p.y) <= (sim.data.files.player.doorReach || 1.6) + 0.35;
}

/** Score: nearer and more in front is better. */
function score(p, x, y, d) {
  const dx = x - p.x, dy = y - p.y;
  const toward = d > 1e-6 ? (dx * Math.cos(p.facing) + dy * Math.sin(p.facing)) / d : 1;
  return d - 0.45 * toward;
}

/**
 * What E would act on now: {kind: 'item'|'door'|'gate'|'container'|'body', ...} or null.
 * @param {any} sim
 * @param {{kind:string, id?:string, index?:number, uid?:number}|null} [target] picked under the mouse
 * @returns {any|null}
 */
export function findFocus(sim, target) {
  const p = sim.player;
  if (target) {
    if ((target.kind === 'container' || target.kind === 'body') && target.id) {
      const c = getContainer(sim, target.id);
      if (c && inReach(sim, c)) return { kind: c.kind === 'body' ? 'body' : 'container', id: c.id, c };
    } else if (target.kind === 'water' && target.id) {
      const wsrc = waterSource(sim, target.id);
      if (wsrc && wsrc.drink && waterInReach(sim, wsrc)) return { kind: 'water', id: wsrc.id, src: wsrc };
    } else if (target.kind === 'door' && target.index !== undefined) {
      const d = sim.world.doors[target.index];
      if (d && doorInReach(sim, d)) return { kind: d.kind, door: d };
    } else if (target.kind === 'item') {
      const it = sim.items.find((i) => i.uid === target.uid);
      if (it && itemReachable(sim, it)) return { kind: 'item', item: it };
    }
  }
  const reach = sim.data.files.player.reach;
  const door = findReachableDoor(sim.world, p.x, p.y, p.facing, sim.data.files.player.doorReach || reach, p.z);
  const item = itemInReach(sim);
  let best = null, bs = Infinity;
  if (item) { best = { kind: 'item', item }; bs = score(p, item.x, item.y, Math.hypot(item.x - p.x, item.y - p.y)) - 0.25; }
  if (door) {
    const c = doorCentre(door), s = score(p, c.x, c.y, Math.hypot(c.x - p.x, c.y - p.y));
    // A weapon at your feet wins over a door a little further off.
    if (s < bs) { best = { kind: door.kind, door }; bs = s; }
  }
  // The tank or a waterhole within reach: E drinks.
  const wat = waterNearby(sim);
  if (wat && wat.drink && !sim.containers.has(wat.id)) {
    const n = nearestPoint(wat, p.x, p.y), s = score(p, n.x, n.y, n.d) + 0.3;
    if (s < bs) { best = { kind: 'water', id: wat.id, src: wat }; bs = s; }
  }
  for (const c of containersInReach(sim)) {
    if (c.kind === 'floor') continue;
    // Doors win ties: they matter more in a hurry.
    const n = nearestPoint(c, p.x, p.y), s = score(p, n.x, n.y, n.d) + 0.3;
    if (s < bs) { best = { kind: c.kind === 'body' ? 'body' : 'container', id: c.id, c }; bs = s; }
  }
  return best;
}

/**
 * Do the obvious thing with a focus.
 * @param {any} sim
 * @param {any} f
 * @returns {void}
 */
export function useFocus(sim, f) {
  if (!f) return;
  if (f.kind === 'item') {
    // A weapon is swapped for the one in your hand: as long as taking it and readying it take.
    if (itemDef(sim.data, f.item.id).weapon) { queueAction(sim, { kind: 'swap', uid: f.item.uid }); return; }
    const c = getContainer(sim, floorId(Math.floor(f.item.x), Math.floor(f.item.y), f.item.z || 0));
    if (c) queueMove(sim, c.id, 'inv', f.item.uid);
    return;
  }
  if (f.kind === 'container' || f.kind === 'body') { searchOrOpen(sim, f.id); return; }
  if (f.kind === 'water') { applyCommands(sim, [{ do: 'water', id: f.id, kind: 'drinkWater' }]); return; }
  if (f.door) useDoor(sim, f.door);
}

/**
 * Update focus and handle an interact press.
 * @param {any} sim
 * @param {{interactPressed?: boolean, useTarget?: any}} input
 * @returns {void}
 */
export function stepInteraction(sim, input) {
  const p = sim.player;
  if (p.down || p.dead) { sim.focus = null; return; }
  sim.focus = findFocus(sim, input.useTarget || null);
  if (input.interactPressed && sim.focus) useFocus(sim, sim.focus);
}
