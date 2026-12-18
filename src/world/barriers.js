/**
 * Barriers zombies can bash through: doors, gates and windows have health (data/walls.json
 * barriers). A broken door hangs open for good; a broken window lets zombies climb through and no
 * longer muffles sound. Windows get their own records (w.windows) indexed from the edge arrays.
 */
import { FEATURE, edgeIndexN, edgeIndexW, roomAt } from './world.js';
import { setDoorOpen } from './doors.js';
import { removeStructEdge } from './structs.js';
import { absorbBlow, clearOnBreak } from './bars.js';

function outdoors(w, x, y, z) {
  const r = roomAt(w, x, y, z);
  return r < 0 || !!w.rooms[r].outdoor;
}

/**
 * Give every door, gate and window its health. Call once after the world is built.
 * @param {import('./world.js').World} w
 * @param {{interiorDoor:number, exteriorDoor:number, gate:number, window:number}} cfg
 * @returns {void}
 */
export function initBarriers(w, cfg) {
  for (const d of w.doors) {
    const a = outdoors(w, d.x, d.y, d.z || 0);
    const b = d.side === 'N' ? outdoors(w, d.x, d.y - 1, d.z || 0) : outdoors(w, d.x - 1, d.y, d.z || 0);
    d.exterior = a !== b;
    d.maxHp = d.kind === 'gate' ? cfg.gate : d.exterior ? cfg.exteriorDoor : cfg.interiorDoor;
    d.hp = d.maxHp;
    d.broken = false;
    d.shake = 0;
    d.baseHp = d.maxHp;
    d.bar = null;
    d.splinters = 0;
  }
  w.windows = [];
  // Walls and fences people build (Milestone 6) have hit points of their own: structN / structW say which one is on an edge.
  w.structs = [];
  for (const key of Object.keys(w.levels)) {
    const L = w.levels[key], z = Number(key);
    L.winN = new Int32Array(L.featN.length);
    L.winW = new Int32Array(L.featW.length);
    L.structN = new Int32Array(L.featN.length);
    L.structW = new Int32Array(L.featW.length);
    for (let y = 0; y <= w.height; y++) {
      for (let x = 0; x < w.width; x++) {
        const i = edgeIndexN(w, x, y);
        if (L.featN[i] === FEATURE.window) L.winN[i] = addWindow(w, 'N', x, y, z, cfg);
      }
    }
    for (let y = 0; y < w.height; y++) {
      for (let x = 0; x <= w.width; x++) {
        const i = edgeIndexW(w, x, y);
        if (L.featW[i] === FEATURE.window) L.winW[i] = addWindow(w, 'W', x, y, z, cfg);
      }
    }
  }
}

function addWindow(w, side, x, y, z, cfg) {
  w.windows.push({ index: w.windows.length, side, x, y, z, hp: cfg.window, maxHp: cfg.window, baseHp: cfg.window, broken: false, shake: 0, bar: null, splinters: 0 });
  return w.windows.length;
}

/**
 * The window on an edge, or null.
 * @param {import('./world.js').World} w
 * @param {'N'|'W'} side
 * @param {number} x
 * @param {number} y
 * @param {number} [z]
 * @returns {any|null}
 */
export function windowOnEdge(w, side, x, y, z = 0) {
  const L = w.levels[z];
  if (!L || !L.winN) return null;
  if (side === 'N') { if (x < 0 || x >= w.width || y < 0 || y > w.height) return null; }
  else if (x < 0 || x > w.width || y < 0 || y >= w.height) return null;
  const i = side === 'N' ? edgeIndexN(w, x, y) : edgeIndexW(w, x, y);
  const k = side === 'N' ? L.winN[i] : L.winW[i];
  return k ? w.windows[k - 1] : null;
}

/**
 * Take damage off a door, gate or window. Returns true if this blow broke it.
 * @param {import('./world.js').World} w
 * @param {any} b door or window record
 * @param {number} damage
 * @param {number} shakeSeconds
 * @returns {boolean}
 */
export function damageBarrier(w, b, damage, shakeSeconds) {
  if (b.broken) return false;
  b.shake = shakeSeconds;
  // Whatever is fixed over it takes the blow first, piece by piece; only what is left reaches the glass or the door.
  const r = absorbBlow(b, damage);
  b.fell = r.fell;
  if (r.left <= 0) return false;
  b.hp = Math.max(0, b.hp - r.left);
  if (b.hp > 0) return false;
  b.broken = true;
  clearOnBreak(b);
  if (b.struct) { removeStructEdge(w, b); return true; }
  if (b.kind) {
    // A door or gate: off its hinges and open for good. The leaf no longer collides.
    setDoorOpen(w, b, true, b.swing || 1);
    b.leafRect = null;
    b.anim = 1;
  }
  return true;
}

/**
 * Count down the shake of every barrier.
 * @param {import('./world.js').World} w
 * @param {number} dt
 * @returns {void}
 */
export function stepBarriers(w, dt) {
  for (const d of w.doors) if (d.shake > 0) d.shake = Math.max(0, d.shake - dt);
  for (const win of w.windows) if (win.shake > 0) win.shake = Math.max(0, win.shake - dt);
}
