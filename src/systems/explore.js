/**
 * What you have seen of the map (Milestone 5): explored ground in cells of a couple of metres, the
 * buildings whose names you know (you have been close), and your markers (a note, a colour and a shape).
 * The map screen only reads this; the simulation keeps it up to date and it is saved with the game.
 */
import { roomAt } from '../world/world.js';

/**
 * Start with nothing explored.
 * @param {any} sim
 * @returns {void}
 */
export function initExplore(sim) {
  const m = sim.data.files.mapscreen, w = sim.world;
  sim.exploredCols = Math.ceil(w.width / m.cell);
  sim.exploredRows = Math.ceil(w.height / m.cell);
  sim.explored = new Uint8Array(sim.exploredCols * sim.exploredRows);
  sim.known = [];
  sim.markers = [];
  sim.nextMarker = 1;
}

/**
 * Mark the ground within a radius of a point as explored.
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @param {number} radius metres
 * @returns {number} how many cells were new
 */
export function reveal(sim, x, y, radius) {
  const m = sim.data.files.mapscreen, c = m.cell, cols = sim.exploredCols, rows = sim.exploredRows;
  const x0 = Math.max(0, Math.floor((x - radius) / c)), x1 = Math.min(cols - 1, Math.floor((x + radius) / c));
  const y0 = Math.max(0, Math.floor((y - radius) / c)), y1 = Math.min(rows - 1, Math.floor((y + radius) / c));
  const r2 = radius * radius;
  let fresh = 0;
  for (let j = y0; j <= y1; j++) {
    for (let i = x0; i <= x1; i++) {
      const dx = (i + 0.5) * c - x, dy = (j + 0.5) * c - y;
      if (dx * dx + dy * dy > r2) continue;
      const k = j * cols + i;
      if (!sim.explored[k]) { sim.explored[k] = 1; fresh++; }
    }
  }
  return fresh;
}

/**
 * Explore what the player can see from here, and learn the name of any building close by. Runs every
 * few steps (data/mapscreen.json stepEvery).
 * @param {any} sim
 * @returns {void}
 */
export function stepExplore(sim) {
  const m = sim.data.files.mapscreen;
  if (sim.tick % m.stepEvery) return;
  const w = sim.world, p = sim.player, tx = Math.floor(p.x), ty = Math.floor(p.y);
  const r = tx >= 0 && ty >= 0 && tx < w.width && ty < w.height ? roomAt(w, tx, ty, 0) : -1;
  const indoors = r >= 0 && !w.rooms[r].outdoor;
  reveal(sim, p.x, p.y, indoors ? m.revealRadiusIndoors : m.revealRadius);
  for (const b of w.buildings) {
    if (sim.known.includes(b.id)) continue;
    const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w)), dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.h));
    if (dx * dx + dy * dy <= m.nameRadius * m.nameRadius) sim.known.push(b.id);
  }
}

/**
 * Show the whole map (the debug panel's "reveal map").
 * @param {any} sim
 * @returns {void}
 */
export function revealAll(sim) {
  sim.explored.fill(1);
  for (const b of sim.world.buildings) if (!sim.known.includes(b.id)) sim.known.push(b.id);
}

/**
 * Add a marker. Returns it, or null if there are too many or the position is off the map.
 * @param {any} sim
 * @param {number} x
 * @param {number} y
 * @param {{note?:string, colour?:string, shape?:string}} [o]
 * @returns {any|null}
 */
export function addMarker(sim, x, y, o = {}) {
  const m = sim.data.files.mapscreen.markers;
  if (sim.markers.length >= m.max || !(x >= 0 && y >= 0 && x < sim.world.width && y < sim.world.height)) return null;
  const mk = { id: sim.nextMarker++, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, note: '', colour: m.colours[0], shape: m.shapes[0] };
  setMarker(sim, mk, o);
  sim.markers.push(mk);
  return mk;
}

/** Copy valid note, colour and shape onto a marker (anything else is ignored). */
function setMarker(sim, mk, o) {
  const m = sim.data.files.mapscreen.markers;
  if (typeof o.note === 'string') mk.note = o.note.replace(/[\u0000-\u001f<>]/g, '').slice(0, m.noteMax).trim();
  if (m.colours.includes(o.colour)) mk.colour = o.colour;
  if (m.shapes.includes(o.shape)) mk.shape = o.shape;
}

/**
 * Change a marker's note, colour or shape.
 * @param {any} sim
 * @param {number} id
 * @param {{note?:string, colour?:string, shape?:string}} o
 * @returns {boolean}
 */
export function editMarker(sim, id, o) {
  const mk = sim.markers.find((q) => q.id === id);
  if (!mk) return false;
  setMarker(sim, mk, o);
  return true;
}

/**
 * Delete a marker.
 * @param {any} sim
 * @param {number} id
 * @returns {boolean}
 */
export function removeMarker(sim, id) {
  const i = sim.markers.findIndex((q) => q.id === id);
  if (i < 0) return false;
  sim.markers.splice(i, 1);
  return true;
}
