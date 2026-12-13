/**
 * Interaction with the world (E key). Milestone 1: doors and gates.
 * Keeps sim.focus pointing at what E would act on, so the UI can show a hint.
 */
import { findReachableDoor, toggleDoor } from '../world/doors.js';
import { doorCentre } from '../world/doorgeom.js';

/**
 * Update focus and handle an interact press.
 * @param {any} sim
 * @param {{interactPressed?: boolean}} input
 * @returns {void}
 */
export function stepInteraction(sim, input) {
  const p = sim.player;
  const reach = sim.data.files.player.reach;
  const door = findReachableDoor(sim.world, p.x, p.y, p.facing, reach, p.z);
  sim.focus = door ? { kind: door.kind, door } : null;
  if (!input.interactPressed || !door) return;
  const res = toggleDoor(sim.world, door, p, [p]);
  const c = doorCentre(door);
  if (res.ok) {
    sim.bus.emit('door', { door, action: res.opened ? 'open' : 'close', x: c.x, y: c.y });
    return;
  }
  sim.bus.emit('door', { door, action: 'blocked', reason: res.reason, x: c.x, y: c.y });
  const msgs = sim.data.files.text.messages;
  sim.bus.emit('message', { text: res.reason === 'inDoorway' ? msgs.inDoorway : msgs.blocked, tone: 'info' });
}
