/**
 * Walls and fences people build (Milestone 6): an edge of a tile carries a wall type, so collision, sight and sound treat it like any
 * other wall; w.structs holds its hit points. A zombie with no way round bashes it, and when it breaks the edge is cleared.
 * A built door is an ordinary door record (appended to w.doors) in a built wall edge.
 */
import { edgeIndexN, edgeIndexW, FEATURE } from './world.js';
import { setEdge, placeOpening } from './fences.js';

/**
 * Put a wall or fence on an edge, with its hit points. Returns the record.
 * @param {any} w
 * @param {{type:string, wall?:string, side:'N'|'W', x:number, y:number, hp:number}} o type is the buildable ('wall', 'fence', 'tallfence'); wall the wall type
 * @returns {any}
 */
export function addStructEdge(w, o) {
  const typeIdx = w.wallIndex.get(o.wall || (o.type === 'wall' ? 'built_wall' : 'built_fence'));
  setEdge(w, o.side, o.x, o.y, typeIdx);
  const rec = { index: w.structs.length, struct: true, type: o.type, name: o.type === 'wall' ? 'wall' : 'fence', side: o.side, x: o.x, y: o.y, z: 0, hp: o.hp, maxHp: o.hp, baseHp: o.hp, broken: false, shake: 0, bar: null, splinters: 0 };
  w.structs.push(rec);
  const L = w.levels[0], i = o.side === 'N' ? edgeIndexN(w, o.x, o.y) : edgeIndexW(w, o.x, o.y);
  if (o.side === 'N') L.structN[i] = rec.index + 1; else L.structW[i] = rec.index + 1;
  return rec;
}

/**
 * Clear a built wall or fence from its edge (it broke, or was taken down).
 * @param {any} w
 * @param {any} rec
 * @returns {void}
 */
export function removeStructEdge(w, rec) {
  const L = w.levels[0], i = rec.side === 'N' ? edgeIndexN(w, rec.x, rec.y) : edgeIndexW(w, rec.x, rec.y);
  if (rec.side === 'N') { L.structN[i] = 0; L.edgeN[i] = 0; L.featN[i] = FEATURE.none; } else { L.structW[i] = 0; L.edgeW[i] = 0; L.featW[i] = FEATURE.none; }
  rec.broken = true;
}

/**
 * Put a built door (a built wall edge with a door in it). Returns the door record.
 * @param {any} w
 * @param {{side:'N'|'W', x:number, y:number, hp:number}} o
 * @returns {any}
 */
export function addBuiltDoor(w, o) {
  setEdge(w, o.side, o.x, o.y, w.wallIndex.get('built_wall'));
  const door = placeOpening(w, { side: o.side, x: o.x, y: o.y, kind: 'door', name: 'Door', building: -1 });
  door.built = true;
  door.maxHp = door.hp = door.baseHp = o.hp;
  door.exterior = false; door.broken = false; door.shake = 0; door.bar = null; door.splinters = 0;
  return door;
}

/**
 * Take a built door out again (it broke or was taken down): the whole edge is cleared.
 * @param {any} w
 * @param {any} door
 * @returns {void}
 */
export function removeBuiltDoor(w, door) {
  const L = w.levels[0], i = door.side === 'N' ? edgeIndexN(w, door.x, door.y) : edgeIndexW(w, door.x, door.y);
  if (door.side === 'N') { L.edgeN[i] = 0; L.featN[i] = FEATURE.none; L.doorN[i] = 0; } else { L.edgeW[i] = 0; L.featW[i] = FEATURE.none; L.doorW[i] = 0; }
  door.removed = true; door.open = false; door.leafRect = null; door.bar = null;
}
