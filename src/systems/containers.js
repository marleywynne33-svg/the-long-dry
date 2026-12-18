/**
 * Containers: every cupboard, drawer unit, fridge, wardrobe, shelf, workbench, drum, wheelie bin and
 * letterbox (data/furniture.json and data/props.json "container"), zombie bodies, and the floor of
 * each tile. Contents are rolled on first search (systems/loot.js) and then kept exactly as the
 * player leaves them until the run ends. Reach: within 1.6 m with no wall, closed door or glass
 * between (fences do not stop a reach).
 */
import { segmentBlocked } from '../world/lineofsight.js';
import { rollLoot } from './loot.js';
import { addToList, itemDef, listWeight } from '../entities/items.js';
import { hashFloat } from '../core/random.js';

/**
 * Build the container list for the world's furniture and props.
 * @param {any} sim
 * @returns {void}
 */
export function initContainers(sim) {
  const L = sim.data.files.loot, w = sim.world;
  /** @type {Map<string, any>} */
  const all = new Map();
  sim.containers = all;
  const make = (id, kind, name, box, roomIdx, furnType, ref) => {
    const room = roomIdx >= 0 ? w.rooms[roomIdx] : null;
    const c = {
      id, kind, name, box, furnType, ref,
      x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2,
      capacity: L.kinds[kind].capacity,
      buildingId: room && room.building >= 0 ? w.buildings[room.building].id : null,
      roomId: room ? room.id : null, roomLocal: room ? room.id.split(':').pop() : null,
      roomType: room ? (room.outdoor ? 'outdoors' : room.type) : 'outdoors', roomName: room ? room.name : null,
      items: [], rolled: false, searched: false,
      // A fridge in a building with the power on keeps food five times longer.
      // wired: it has mains to lose (Milestone 6: when the power fails, or a generator feeds the building, cold follows the building).
      buildingIndex: room ? room.building : -1,
      wired: kind === 'fridge' && !!room && room.building >= 0 && !!w.buildings[room.building].wired,
      cold: kind === 'fridge' && !!room && room.building >= 0 && !!w.buildings[room.building].power,
    };
    all.set(id, c);
    return c;
  };
  for (const f of w.furniture) {
    if (!f.def.container) continue;
    const c = make('f:' + f.id, f.def.container, f.def.name, f.collide.slice(), f.room, f.type, f);
    if (f.z) c.z = f.z;
  }
  for (const p of w.props) {
    if (!p.def.container) continue;
    const r = p.collide && p.collide.rect ? p.collide.rect : [p.x - 0.3, p.y - 0.3, p.x + 0.3, p.y + 0.3];
    let room = -1;
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    if (tx >= 0 && ty >= 0 && tx < w.width && ty < w.height) room = w.levels[0].room[ty * w.width + tx];
    make('p:' + p.id, p.def.container, p.def.name, r.slice(), room, p.type, p);
  }
  sim.floor = new Map();
  // Which containers each room started with, kept as they were: a guarantee picks its container from this list, so taking a piece of
  // furniture apart (or building a crate) never changes where the guaranteed things are.
  sim.baseRooms = new Map();
  for (const c of all.values()) {
    if (!c.roomId) continue;
    let list = sim.baseRooms.get(c.roomId);
    if (!list) sim.baseRooms.set(c.roomId, list = []);
    list.push({ id: c.id, kind: c.kind, furnType: c.furnType });
  }
  for (const list of sim.baseRooms.values()) list.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * A container for a piece of furniture someone built (a crate): created already searched and empty, so it never rolls loot.
 * @param {any} sim
 * @param {any} f furniture record
 * @returns {any}
 */
export function addBuiltContainer(sim, f) {
  const w = sim.world, L = sim.data.files.loot, tx = Math.floor((f.collide[0] + f.collide[2]) / 2), ty = Math.floor((f.collide[1] + f.collide[3]) / 2);
  const ri = tx >= 0 && ty >= 0 && tx < w.width && ty < w.height ? w.levels[0].room[ty * w.width + tx] : -1, room = ri >= 0 ? w.rooms[ri] : null;
  const c = {
    id: 'f:' + f.id, kind: f.def.container, name: f.def.name, box: f.collide.slice(), furnType: f.type, ref: f, z: f.z || 0,
    x: (f.collide[0] + f.collide[2]) / 2, y: (f.collide[1] + f.collide[3]) / 2, capacity: L.kinds[f.def.container].capacity,
    buildingId: room && room.building >= 0 ? w.buildings[room.building].id : null, roomId: room ? room.id : null, roomLocal: room ? room.id.split(':').pop() : null,
    roomType: room ? (room.outdoor ? 'outdoors' : room.type) : 'outdoors', roomName: room ? room.name : null,
    items: [], rolled: true, searched: true, cold: false, built: true,
  };
  sim.containers.set(c.id, c);
  return c;
}

/**
 * The container for an id, creating a body's or a floor tile's on demand. Null if there is none
 * (for example a body id for a zombie that is not dead).
 * @param {any} sim
 * @param {string} id
 * @returns {any|null}
 */
export function getContainer(sim, id) {
  let c = sim.containers.get(id) || sim.floor.get(id);
  if (c) return c;
  if (id.startsWith('z:')) {
    const z = sim.zombies.find((q) => q.id === Number(id.slice(2)));
    if (!z || z.state !== 'dead') return null;
    const L = sim.data.files.loot;
    c = { id, kind: 'body', name: L.kinds.body.name, box: [z.x - 0.5, z.y - 0.5, z.x + 0.5, z.y + 0.5], x: z.x, y: z.y, ref: z, capacity: L.kinds.body.capacity, roomType: 'body', items: [], rolled: false, searched: false };
    sim.containers.set(id, c);
    return c;
  }
  if (id.startsWith('floor:')) {
    const [xy, lv] = id.slice(6).split('@');
    const [tx, ty] = xy.split(',').map(Number);
    return floorAt(sim, tx, ty, Number(lv) || 0);
  }
  return null;
}

/**
 * The id of a tile's floor container: 'floor:x,y' on the ground (as in every save before Milestone 6B), 'floor:x,y@1' upstairs.
 * @param {number} tx
 * @param {number} ty
 * @param {number} [z]
 * @returns {string}
 */
export function floorId(tx, ty, z = 0) {
  return 'floor:' + tx + ',' + ty + (z ? '@' + z : '');
}

/**
 * The floor container of a tile (made on first use).
 * @param {any} sim
 * @param {number} tx
 * @param {number} ty
 * @param {number} [z] the floor (level)
 * @returns {any}
 */
export function floorAt(sim, tx, ty, z = 0) {
  const id = floorId(tx, ty, z);
  let c = sim.floor.get(id);
  if (!c) {
    const L = sim.data.files.loot;
    c = { id, kind: 'floor', name: L.kinds.floor.name, box: [tx, ty, tx + 1, ty + 1], x: tx + 0.5, y: ty + 0.5, tx, ty, z, capacity: L.kinds.floor.capacity, roomType: 'floor', items: [], rolled: true, searched: true };
    sim.floor.set(id, c);
  }
  return c;
}

/**
 * Put an instance on the floor at a point (it keeps that spot, for drawing).
 * @param {any} sim
 * @param {any} inst
 * @param {number} x
 * @param {number} y
 * @param {number} [rot]
 * @param {number} [z] the floor (default: the one you are on)
 * @returns {any} the floor container
 */
export function putOnFloor(sim, inst, x, y, rot, z) {
  const c = floorAt(sim, Math.floor(x), Math.floor(y), z ?? (sim.player.z || 0));
  delete inst.slot;
  const got = addToList(sim.data, c.items, inst);
  // A stack that merged keeps its own spot; a new one lies where it was dropped.
  if (got.includes(inst)) { inst.x = x; inst.y = y; inst.rot = rot ?? hashFloat(inst.uid, 7, sim.seed) * Math.PI * 2; if (c.z) inst.z = c.z; else delete inst.z; }
  return c;
}

/**
 * Roll a container's contents if that has not happened yet (the first search does this).
 * @param {any} sim
 * @param {any} c
 * @returns {void}
 */
export function ensureContents(sim, c) {
  if (c.rolled) return;
  c.rolled = true;
  c.items = rollLoot(sim, c);
}

/**
 * Nearest point of a container's box to (x, y).
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @returns {{x:number, y:number, d:number}}
 */
export function nearestPoint(c, x, y) {
  const px = Math.max(c.box[0], Math.min(c.box[2], x)), py = Math.max(c.box[1], Math.min(c.box[3], y));
  return { x: px, y: py, d: Math.hypot(px - x, py - y) };
}

/**
 * Can the player reach this container? Within reach, and no wall, closed door or glass between.
 * @param {any} sim
 * @param {any} c
 * @returns {boolean}
 */
export function inReach(sim, c) {
  const p = sim.player;
  if (c.kind === 'body' && c.ref) { c.x = c.ref.x; c.y = c.ref.y; c.z = c.ref.z || 0; c.box = [c.x - 0.5, c.y - 0.5, c.x + 0.5, c.y + 0.5]; }
  // Only on your own floor (Milestone 6B), and not from the stairs to the floor above or below.
  if ((c.z || 0) !== (p.z || 0) || (p.stair >= 0 && c.kind !== 'body')) return false;
  const n = nearestPoint(c, p.x, p.y);
  if (n.d > sim.data.files.loot.reach) return false;
  // Aim a hair inside the box so a cupboard against a wall is reached from its own side.
  const ix = n.x + Math.sign(c.x - n.x) * 0.05, iy = n.y + Math.sign(c.y - n.y) * 0.05;
  return !segmentBlocked(sim.world, p.x, p.y, ix, iy, 'sound', p.z);
}

/**
 * Can the player reach this one thing on the floor? Measured to where it lies, not to its tile.
 * @param {any} sim
 * @param {any} it instance with x, y
 * @returns {boolean}
 */
export function itemReachable(sim, it) {
  const p = sim.player;
  if (it.x === undefined || (it.z || 0) !== (p.z || 0) || Math.hypot(it.x - p.x, it.y - p.y) > sim.data.files.loot.reach) return false;
  return !segmentBlocked(sim.world, p.x, p.y, it.x, it.y, 'sound', p.z);
}

/**
 * A spot to put something down near (x, y) that is on the player's side of any wall (else at
 * the player's feet), so nothing set down ends up out of reach in the next room.
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @returns {{x:number, y:number}}
 */
export function besideYou(sim, x, y) {
  const p = sim.player;
  return segmentBlocked(sim.world, p.x, p.y, x, y, 'sound', p.z) ? { x: p.x, y: p.y } : { x, y };
}

/**
 * Weight of what a container holds, in kg.
 * @param {any} sim
 * @param {any} c
 * @returns {number}
 */
export function containerWeight(sim, c) {
  return listWeight(sim.data, c.items);
}

/**
 * How many of an item still fit in a container by weight.
 * @param {any} sim
 * @param {any} c
 * @param {any} inst
 * @returns {number}
 */
export function roomFor(sim, c, inst) {
  const d = itemDef(sim.data, inst.id), unit = inst.qty ? listWeight(sim.data, [{ ...inst, qty: 1 }]) : d.weight;
  const free = c.capacity - containerWeight(sim, c);
  return unit <= 0 ? inst.qty : Math.max(0, Math.floor((free + 1e-9) / unit));
}

/**
 * Every container within reach, nearest first (floor tiles only when they hold something).
 * @param {any} sim
 * @returns {any[]}
 */
export function containersInReach(sim) {
  const p = sim.player, out = [];
  for (const c of sim.containers.values()) if (Math.abs(c.x - p.x) < 4 && Math.abs(c.y - p.y) < 4 && inReach(sim, c)) out.push(c);
  for (const z of sim.zombies) {
    if (z.state !== 'dead' || Math.abs(z.x - p.x) > 3 || Math.abs(z.y - p.y) > 3 || sim.containers.has('z:' + z.id)) continue;
    const c = getContainer(sim, 'z:' + z.id);
    if (c && inReach(sim, c)) out.push(c);
  }
  for (const c of sim.floor.values()) if (c.items.length && Math.abs(c.x - p.x) < 3 && Math.abs(c.y - p.y) < 3 && inReach(sim, c)) out.push(c);
  return out.sort((a, b) => nearestPoint(a, p.x, p.y).d - nearestPoint(b, p.x, p.y).d);
}

/**
 * Finish searching a container: its contents are decided (first time only) and it shows as searched.
 * @param {any} sim
 * @param {any} c
 * @returns {void}
 */
export function markSearched(sim, c) {
  const first = !c.searched;
  ensureContents(sim, c);
  c.searched = true;
  sim.bus.emit('containerSearched', { id: c.id, name: c.name, count: c.items.length, first, x: c.x, y: c.y });
}
