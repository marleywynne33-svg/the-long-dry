/**
 * Interaction with the world (E key): doors, gates and (Milestone 2) weapons on the ground.
 * Keeps sim.focus pointing at what E would act on, so the UI can show a hint.
 */
import { findReachableDoor, toggleDoor } from '../world/doors.js';
import { doorCentre } from '../world/doorgeom.js';
import { itemInReach, pickUp } from './items.js';

/**
 * Update focus and handle an interact press.
 * @param {any} sim
 * @param {{interactPressed?: boolean}} input
 * @returns {void}
 */
export function stepInteraction(sim, input) {
  const p = sim.player;
  const reach = sim.data.files.player.reach;
  if (p.down) { sim.focus = null; return; }
  // Doors reach a little further than hands, so you can shut one behind you from clear of its swing.
  const door = findReachableDoor(sim.world, p.x, p.y, p.facing, sim.data.files.player.doorReach || reach, p.z);
  const item = itemInReach(sim);
  // A weapon at your feet wins over a door further off.
  const itemFirst = item && (!door || Math.hypot(item.x - p.x, item.y - p.y) <= Math.hypot(doorCentre(door).x - p.x, doorCentre(door).y - p.y) + 0.2);
  sim.focus = itemFirst ? { kind: 'item', item } : door ? { kind: door.kind, door } : null;
  if (!input.interactPressed || !sim.focus) return;
  if (itemFirst) { pickUp(sim, item); return; }
  // Zombies standing in the way stop a door shutting (or swinging open into them).
  const bodies = [p];
  for (const z of sim.zombies) if (z.state !== 'dead' && z.state !== 'down') bodies.push(z);
  const res = toggleDoor(sim.world, door, p, bodies);
  const c = doorCentre(door);
  if (res.ok) {
    sim.bus.emit('door', { door, action: res.opened ? 'open' : 'close', x: c.x, y: c.y });
    return;
  }
  sim.bus.emit('door', { door, action: 'blocked', reason: res.reason, x: c.x, y: c.y });
  const msgs = sim.data.files.text.messages;
  sim.bus.emit('message', { text: res.reason === 'inDoorway' ? msgs.inDoorway : res.reason === 'broken' ? msgs.broken : msgs.blocked, tone: 'info' });
}
