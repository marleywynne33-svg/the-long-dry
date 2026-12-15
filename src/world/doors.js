/**
 * Door and gate behaviour: opening (away from whoever opens it), closing, swing animation,
 * and refusing when someone is in the way.
 */
import { leafPose, openLeafRect, closedEdgeRect, sideOfDoor, doorCentre } from './doorgeom.js';
import { segmentBlocked } from './lineofsight.js';

/**
 * @typedef {{x:number, y:number, r:number}} Body
 */

/**
 * Set a door's state directly (no checks) and refresh its collision leaf.
 * @param {import('./world.js').World} w
 * @param {any} door
 * @param {boolean} open
 * @param {number} swing +1 or -1
 * @returns {void}
 */
export function setDoorOpen(w, door, open, swing) {
  door.open = open;
  door.swing = swing >= 0 ? 1 : -1;
  door.leafRect = open ? openLeafRect(door, w.edgeConfig.frame, w.edgeConfig.doorThickness, door.swing) : null;
}

function circleHitsRect(b, rect) {
  const cx = Math.max(rect[0], Math.min(b.x, rect[2]));
  const cy = Math.max(rect[1], Math.min(b.y, rect[3]));
  return (b.x - cx) ** 2 + (b.y - cy) ** 2 < b.r * b.r;
}

function circleHitsSegment(b, ax, ay, bx, by, halfT) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.y - ay) * dy) / len2));
  const px = ax + dx * k, py = ay + dy * k;
  return Math.hypot(b.x - px, b.y - py) < b.r + halfT;
}

/**
 * True if any body is inside the area the leaf sweeps between closed and open on the given swing side.
 * @param {import('./world.js').World} w
 * @param {any} door
 * @param {number} swing
 * @param {Body[]} bodies
 * @returns {Body|null} the first body in the way
 */
export function bodyInSwing(w, door, swing, bodies) {
  const f = w.edgeConfig.frame, halfT = w.edgeConfig.doorThickness / 2;
  for (const b of bodies) {
    for (let s = 1; s <= 6; s++) {
      const p = leafPose(door, f, s / 6, swing);
      if (circleHitsSegment(b, p.hx, p.hy, p.hx + p.dx * p.length, p.hy + p.dy * p.length, halfT)) return b;
    }
  }
  return null;
}

/**
 * Nearest door or gate the body can reach and is roughly facing, or null.
 * @param {import('./world.js').World} w
 * @param {number} px
 * @param {number} py
 * @param {number} facing radians
 * @param {number} reach metres from body centre to door centre
 * @param {number} [z]
 * @returns {any|null}
 */
export function findReachableDoor(w, px, py, facing, reach, z = 0) {
  let best = null, bestScore = Infinity;
  const fx = Math.cos(facing), fy = Math.sin(facing);
  const x0 = Math.floor(px - reach) - 1, x1 = Math.floor(px + reach) + 1;
  const y0 = Math.floor(py - reach) - 1, y1 = Math.floor(py + reach) + 1;
  for (const d of w.doors) {
    if (d.removed || d.z !== z || d.x < x0 || d.x > x1 || d.y < y0 || d.y > y1) continue;
    const c = doorCentre(d);
    const dist = Math.hypot(c.x - px, c.y - py);
    if (dist > reach) continue;
    if (segmentBlocked(w, px, py, c.x, c.y, 'move', z, { side: d.side, x: d.x, y: d.y })) continue;
    const toward = dist > 1e-6 ? ((c.x - px) * fx + (c.y - py) * fy) / dist : 1;
    const score = dist - 0.45 * toward;
    if (score < bestScore) { bestScore = score; best = d; }
  }
  return best;
}

/**
 * Open or close a door on behalf of a body.
 * @param {import('./world.js').World} w
 * @param {any} door
 * @param {Body} opener
 * @param {Body[]} bodies everyone who could be in the way (including the opener)
 * @returns {{ok: boolean, opened?: boolean, reason?: 'blocked'|'inDoorway'|'locked'|'broken'}}
 */
export function toggleDoor(w, door, opener, bodies) {
  if (door.locked) return { ok: false, reason: 'locked' };
  if (door.broken) return { ok: false, reason: 'broken' };
  if (!door.open) {
    // Away from the opener; but a door still swinging shut reopens the way it is already turned,
    // so it never jumps to the other side mid-swing.
    const swing = door.anim > 0.02 ? door.swing : -sideOfDoor(door, opener.x, opener.y);
    if (bodyInSwing(w, door, swing, bodies)) return { ok: false, reason: 'blocked' };
    setDoorOpen(w, door, true, swing);
    return { ok: true, opened: true };
  }
  const halfT = w.wallTypes[door.wallType].thickness / 2;
  const rect = closedEdgeRect(door, halfT);
  for (const b of bodies) {
    if (circleHitsRect(b, rect)) return { ok: false, reason: b === opener ? 'inDoorway' : 'blocked' };
  }
  const inSwing = bodyInSwing(w, door, door.swing, bodies);
  if (inSwing) return { ok: false, reason: inSwing === opener ? 'inDoorway' : 'blocked' };
  setDoorOpen(w, door, false, door.swing);
  return { ok: true, opened: false };
}

/**
 * Advance every door's swing animation toward its open/closed state.
 * @param {import('./world.js').World} w
 * @param {number} dt seconds
 * @param {number} swingSeconds time for a full swing
 * @returns {void}
 */
export function stepDoors(w, dt, swingSeconds) {
  const rate = dt / Math.max(0.01, swingSeconds);
  for (const d of w.doors) {
    d.animPrev = d.anim;
    const target = d.open ? 1 : 0;
    if (d.anim < target) d.anim = Math.min(target, d.anim + rate);
    else if (d.anim > target) d.anim = Math.max(target, d.anim - rate);
  }
}
