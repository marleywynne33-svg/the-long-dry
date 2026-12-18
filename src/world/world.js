/**
 * World model: a grid of 1 m tiles with walls, doors, windows and fences on tile edges.
 * Edge N of tile (x,y) runs from (x,y) to (x+1,y); edge W runs from (x,y) to (x,y+1).
 * Levels (floors -1 to 2) each hold their own arrays; Milestone 1 builds only level 0, Milestone 6B adds the upper floor
 * (level 1). On a level above the ground, a tile with no room is nothing (void ground, which nobody can stand on), and so is
 * the stairwell over a flight of stairs.
 */

export const FEATURE = Object.freeze({ none: 0, window: 1, door: 2, opening: 3, gate: 4 });
export const FEATURE_NAMES = ['none', 'window', 'door', 'opening', 'gate'];
export const MIN_LEVEL = -1;
export const MAX_LEVEL = 2;

/**
 * @typedef {Object} Level
 * @property {number} z
 * @property {Uint8Array} terrain  terrain type index per tile
 * @property {Int16Array} room     room index per tile, -1 outside
 * @property {Uint8Array} edgeN    wall type index on the north edge; rows 0..height
 * @property {Uint8Array} featN    feature on the north edge (FEATURE)
 * @property {Int32Array} doorN    door index + 1 on the north edge, 0 = none
 * @property {Uint8Array} edgeW    wall type index on the west edge; columns 0..width
 * @property {Uint8Array} featW
 * @property {Int32Array} doorW
 */

/**
 * @typedef {Object} World
 * @property {number} width
 * @property {number} height
 * @property {number} chunkSize
 * @property {number} seed
 * @property {Object<number, Level>} levels
 * @property {any[]} terrainTypes
 * @property {Map<string, number>} terrainIndex
 * @property {any[]} wallTypes
 * @property {Map<string, number>} wallIndex
 * @property {any[]} rooms
 * @property {any[]} buildings
 * @property {any[]} doors
 * @property {any[]} furniture
 * @property {any[]} props
 * @property {any[]} roadLines
 * @property {any[]} stairs     flights of stairs (src/world/stairs.js)
 * @property {{x:number, y:number, face:number}} start
 * @property {any} colliders   static collision index (see world/colliders.js)
 * @property {string} mapId
 * @property {string} mapName
 */

/**
 * Create an empty world.
 * @param {{width:number, height:number, chunkSize:number, seed:number, terrainTypes:any[], wallTypes:any[]}} o
 * @returns {World}
 */
export function createWorld(o) {
  const terrainIndex = new Map(o.terrainTypes.map((t, i) => [t.id, i]));
  const wallIndex = new Map(o.wallTypes.map((t, i) => [t.id, i]));
  return {
    width: o.width,
    height: o.height,
    chunkSize: o.chunkSize,
    seed: o.seed >>> 0,
    levels: {},
    terrainTypes: o.terrainTypes,
    terrainIndex,
    wallTypes: o.wallTypes,
    wallIndex,
    rooms: [],
    buildings: [],
    doors: [],
    furniture: [],
    props: [],
    roadLines: [],
    stairs: [],
    start: { x: o.width / 2, y: o.height / 2, face: 0 },
    colliders: null,
    mapId: '',
    mapName: '',
  };
}

/**
 * Get or create the arrays for a level.
 * @param {World} w
 * @param {number} z
 * @returns {Level}
 */
export function ensureLevel(w, z) {
  if (z < MIN_LEVEL || z > MAX_LEVEL) throw new Error('Level ' + z + ' is outside ' + MIN_LEVEL + '..' + MAX_LEVEL);
  if (!w.levels[z]) {
    const n = w.width * w.height;
    const nN = w.width * (w.height + 1);
    const nW = (w.width + 1) * w.height;
    w.levels[z] = {
      z,
      terrain: new Uint8Array(n),
      room: new Int16Array(n).fill(-1),
      edgeN: new Uint8Array(nN), featN: new Uint8Array(nN), doorN: new Int32Array(nN),
      edgeW: new Uint8Array(nW), featW: new Uint8Array(nW), doorW: new Int32Array(nW),
    };
  }
  return w.levels[z];
}

/**
 * True if (x,y) is a tile on the map.
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function inBounds(w, x, y) {
  return x >= 0 && y >= 0 && x < w.width && y < w.height;
}

/**
 * Index of tile (x,y) in per-tile arrays.
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function tileIndex(w, x, y) {
  return y * w.width + x;
}

/**
 * Index of the north edge of tile (x,y); valid for y in 0..height.
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function edgeIndexN(w, x, y) {
  return y * w.width + x;
}

/**
 * Index of the west edge of tile (x,y); valid for x in 0..width.
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function edgeIndexW(w, x, y) {
  return y * (w.width + 1) + x;
}

/**
 * True if the north edge index exists.
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function hasEdgeN(w, x, y) {
  return x >= 0 && x < w.width && y >= 0 && y <= w.height;
}

/**
 * True if the west edge index exists.
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function hasEdgeW(w, x, y) {
  return x >= 0 && x <= w.width && y >= 0 && y < w.height;
}

/**
 * Terrain type index at a tile (0 if off the map).
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @param {number} [z]
 * @returns {number}
 */
export function terrainAt(w, x, y, z = 0) {
  if (!inBounds(w, x, y) || !w.levels[z]) return 0;
  return w.levels[z].terrain[tileIndex(w, x, y)];
}

/**
 * Room index at a tile (-1 outside or off the map).
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @param {number} [z]
 * @returns {number}
 */
export function roomAt(w, x, y, z = 0) {
  if (!inBounds(w, x, y) || !w.levels[z]) return -1;
  return w.levels[z].room[tileIndex(w, x, y)];
}

/**
 * Room at a world position (floats), or -1.
 * @param {World} w
 * @param {number} px
 * @param {number} py
 * @param {number} [z]
 * @returns {number}
 */
export function roomAtPoint(w, px, py, z = 0) {
  return roomAt(w, Math.floor(px), Math.floor(py), z);
}

/**
 * Is there a floor to stand on at tile (x, y) of level z? The ground is everywhere; an upper floor only inside a building's
 * upper rooms, and never over a stairwell.
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {boolean}
 */
export function hasFloor(w, x, y, z) {
  if (!inBounds(w, x, y)) return false;
  if (!z) return true;
  const L = w.levels[z];
  if (!L) return false;
  const i = tileIndex(w, x, y);
  return L.room[i] >= 0 && !(L.hole && L.hole[i]);
}

/**
 * Does the world have an upper floor anywhere?
 * @param {World} w
 * @returns {boolean}
 */
export function hasUpper(w) {
  return !!w.levels[1];
}

/**
 * True if the room is enclosed (has walls and is not an outdoor area such as a verandah).
 * @param {World} w
 * @param {number} roomIdx
 * @returns {boolean}
 */
export function isEnclosedRoom(w, roomIdx) {
  return roomIdx >= 0 && !w.rooms[roomIdx].outdoor;
}

/**
 * Door record on an edge, or null.
 * @param {World} w
 * @param {'N'|'W'} side
 * @param {number} x
 * @param {number} y
 * @param {number} [z]
 * @returns {any|null}
 */
export function doorOnEdge(w, side, x, y, z = 0) {
  const L = w.levels[z];
  if (!L) return null;
  if (side === 'N') return hasEdgeN(w, x, y) && L.doorN[edgeIndexN(w, x, y)] ? w.doors[L.doorN[edgeIndexN(w, x, y)] - 1] : null;
  return hasEdgeW(w, x, y) && L.doorW[edgeIndexW(w, x, y)] ? w.doors[L.doorW[edgeIndexW(w, x, y)] - 1] : null;
}

/**
 * Chunk coordinates of a tile.
 * @param {World} w
 * @param {number} x
 * @param {number} y
 * @returns {{cx:number, cy:number}}
 */
export function chunkOf(w, x, y) {
  return { cx: Math.floor(x / w.chunkSize), cy: Math.floor(y / w.chunkSize) };
}
