/**
 * Stairs (Milestone 6B): a straight flight between the ground floor (level 0) and the upper floor (level 1), 1.2 m wide and
 * 3 m long, rising one storey (data/floors.json). In the tile grid a flight is a strip one tile wide and three long; people
 * walk up its middle metre (the treads run 0.1 m under the floor edges either side). On the ground floor the flight is solid
 * except at its lower end; on the upper floor the strip is the stairwell, a hole (void ground) with a rail on three sides and
 * open at the top of the flight. A body on a flight has `stair` (its index), a height `h` that eases from 0 to one storey,
 * and the level `z` of the floor it is nearer. It enters only from the end it is standing at and leaves at either end.
 */
import { moveCircle, resolveCircle } from './collision.js';

const AXIS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
const EXIT = 0.01;

/**
 * Make a stair record. `at` is the tile of the strip with the smallest x and y; `rise` is the way you face going up.
 * @param {number} id
 * @param {number} building index, or -1
 * @param {number[]} at [x, y] world tile
 * @param {'N'|'S'|'E'|'W'} rise
 * @param {any} cfg data/floors.json stairs
 * @param {number} storey metres
 * @returns {any}
 */
export function makeStair(id, building, at, rise, cfg, storey) {
  const [x, y] = at, L = cfg.length, half = cfg.width / 2, along = rise === 'N' || rise === 'S';
  const [ax, ay] = AXIS[rise];
  if (ax === undefined) throw new Error('A stair rises "' + rise + '": it must be N, S, E or W.');
  const tiles = [];
  for (let k = 0; k < L; k++) tiles.push(along ? [x, y + k] : [x + k, y]);
  let ox, oy, lowTile, highTile;
  if (rise === 'N') { ox = x + 0.5; oy = y + L; lowTile = [x, y + L]; highTile = [x, y - 1]; }
  else if (rise === 'S') { ox = x + 0.5; oy = y; lowTile = [x, y - 1]; highTile = [x, y + L]; }
  else if (rise === 'E') { ox = x; oy = y + 0.5; lowTile = [x - 1, y]; highTile = [x + L, y]; }
  else { ox = x + L; oy = y + 0.5; lowTile = [x + L, y]; highTile = [x - 1, y]; }
  // Lower end first.
  if (rise === 'N' || rise === 'W') tiles.reverse();
  const rect = along ? [x + 0.5 - half, y, x + 0.5 + half, y + L] : [x, y + 0.5 - half, x + L, y + 0.5 + half];
  // The strip itself, in whole tiles (the hole upstairs, the solid flight downstairs).
  const strip = along ? [x, y, x + 1, y + L] : [x, y, x + L, y + 1];
  return {
    id, building, rise, ax, ay, ox, oy, len: L, half, walkHalf: cfg.walkWidth / 2, treads: cfg.treads, storey,
    rect, strip, tiles, lowTile, highTile,
    low: { x: lowTile[0] + 0.5, y: lowTile[1] + 0.5 }, high: { x: highTile[0] + 0.5, y: highTile[1] + 0.5 },
  };
}

/**
 * Where a point is along a flight (a: metres up from the lower end, l: metres to the side of its middle line).
 * @param {any} s stair
 * @param {number} x
 * @param {number} y
 * @returns {{a:number, l:number}}
 */
export function stairLocal(s, x, y) {
  const dx = x - s.ox, dy = y - s.oy;
  return { a: dx * s.ax + dy * s.ay, l: -dx * s.ay + dy * s.ax };
}

/**
 * The world point at (a, l) on a flight.
 * @param {any} s
 * @param {number} a
 * @param {number} l
 * @returns {{x:number, y:number}}
 */
export function stairPoint(s, a, l) {
  return { x: s.ox + a * s.ax - l * s.ay, y: s.oy + a * s.ay + l * s.ax };
}

/**
 * Height above the ground at `a` metres up a flight.
 * @param {any} s
 * @param {number} a
 * @returns {number}
 */
export function stairHeight(s, a) {
  return Math.max(0, Math.min(1, a / s.len)) * s.storey;
}

/**
 * The flight a point stands on (inside its walking width), or null.
 * @param {any} w world
 * @param {number} x
 * @param {number} y
 * @returns {any|null}
 */
export function stairAt(w, x, y) {
  for (const s of w.stairs || []) {
    const q = stairLocal(s, x, y);
    if (q.a >= 0 && q.a <= s.len && Math.abs(q.l) <= s.half) return s;
  }
  return null;
}

/**
 * Would this move take a body onto a flight from the end it is at? Returns the flight or null.
 * From the ground floor it must step into the lower end; from the upper floor, into the top of the stairwell.
 * @param {any} w
 * @param {any} b body {x, y, z}
 * @param {number} dx
 * @param {number} dy
 * @param {number} r
 * @returns {any|null}
 */
export function stairEntry(w, b, dx, dy, r) {
  const list = w.stairs;
  if (!list || !list.length) return null;
  const slack = w.floorCfg ? w.floorCfg.stairs.enterSlack : 0.04;
  for (const s of list) {
    // Quick reject: the body must be within a couple of metres of the end it could enter by.
    const end = (b.z || 0) === 0 ? s.low : s.high;
    if (Math.abs(b.x - end.x) > 2.5 || Math.abs(b.y - end.y) > 2.5) continue;
    const q0 = stairLocal(s, b.x, b.y), q1 = stairLocal(s, b.x + dx, b.y + dy);
    if (Math.abs(q1.l) > s.half) continue;
    if ((b.z || 0) === 0) {
      if (q0.a <= 0.05 && q1.a > q0.a && q1.a >= -r - slack && q1.a < s.len) return s;
    } else if (q0.a >= s.len - 0.05 && q1.a < q0.a && q1.a <= s.len + r + slack && q1.a > 0) return s;
  }
  return null;
}

/**
 * Move a body on a flight: along it freely, across it only within the walking width (eased in, not snapped), and off at
 * either end onto that floor. Keeps `h` (height), `z` (the nearer floor) and `stair` up to date.
 * @param {any} w
 * @param {any} b
 * @param {any} s stair
 * @param {number} dx
 * @param {number} dy
 * @param {number} r
 * @returns {boolean} true if the body was held back (it pressed against the side)
 */
export function moveOnStair(w, b, s, dx, dy, r) {
  const q = stairLocal(s, b.x, b.y);
  const da = dx * s.ax + dy * s.ay, dl = -dx * s.ay + dy * s.ax;
  const lim = Math.max(0.02, s.walkHalf - r);
  let na = q.a + da, nl = q.l + dl, held = false;
  if (Math.abs(nl) > lim) {
    // Coming in off-centre: ease toward the middle at up to twice the step, rather than jump.
    const step = Math.max(0.02, Math.hypot(dx, dy) * 2);
    const want = Math.sign(nl) * lim;
    nl = Math.abs(q.l) > lim ? q.l + Math.max(-step, Math.min(step, want - q.l)) : want;
    held = true;
  }
  if (na < -r - EXIT) return leaveStair(w, b, s, na, nl, 0, r);
  if (na > s.len + r + EXIT) return leaveStair(w, b, s, na, nl, 1, r);
  const p = stairPoint(s, na, nl);
  b.x = p.x; b.y = p.y;
  b.stair = s.id;
  b.h = stairHeight(s, na);
  b.z = na > s.len / 2 ? 1 : 0;
  return held;
}

function leaveStair(w, b, s, a, l, level, r) {
  const p = stairPoint(s, a, l);
  b.x = p.x; b.y = p.y;
  b.stair = -1;
  b.z = level;
  b.h = level * s.storey;
  resolveCircle(w, b, r, level, 4);
  return false;
}

/**
 * Move any body (the player or a zombie) by (dx, dy): on a flight it climbs or goes down; at the foot or the top of one it
 * steps on; anywhere else it slides along walls and furniture on its own floor (src/world/collision.js).
 * @param {any} w
 * @param {any} b body {x, y, z, h?, stair?}
 * @param {number} dx
 * @param {number} dy
 * @param {number} r
 * @param {{maxSubstep:number, iterations:number}} o
 * @returns {boolean} true if movement was stopped short
 */
export function moveBody(w, b, dx, dy, r, o) {
  if (b.stair >= 0 && w.stairs && w.stairs[b.stair]) return moveOnStair(w, b, w.stairs[b.stair], dx, dy, r);
  if (dx || dy) {
    const s = stairEntry(w, b, dx, dy, r);
    if (s) return moveOnStair(w, b, s, dx, dy, r);
  }
  return moveCircle(w, b, dx, dy, r, b.z || 0, o);
}

/**
 * A body's height above the ground in metres: its floor, or where it is on a flight.
 * @param {any} b
 * @param {number} storey
 * @returns {number}
 */
export function bodyHeight(b, storey) {
  if (b.stair >= 0 && b.h !== undefined) return b.h;
  return (b.z || 0) * storey;
}

/**
 * Put a body on a floor (teleports, loading, spawning): off any flight, at that floor's height.
 * @param {any} b
 * @param {number} z
 * @param {number} storey
 * @returns {void}
 */
export function setLevel(b, z, storey) {
  b.z = z; b.stair = -1; b.h = z * storey; b.prevH = b.h;
}

/**
 * How far apart two bodies are in height (metres): blows, grabs and pushes only reach within about a metre (Milestone 6B).
 * @param {any} a
 * @param {any} b
 * @param {number} storey
 * @returns {number}
 */
export function heightGap(a, b, storey) {
  return Math.abs(bodyHeight(a, storey) - bodyHeight(b, storey));
}
