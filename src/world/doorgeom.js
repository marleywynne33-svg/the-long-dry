/**
 * Geometry of doors and gates: where the hinge is, which way the leaf points, the open panel's rectangle.
 * Shared by collision, interaction and rendering so they always agree.
 */

/**
 * @typedef {Object} LeafPose
 * @property {number} hx   hinge x
 * @property {number} hy   hinge y
 * @property {number} dx   unit direction of the leaf from the hinge
 * @property {number} dy
 * @property {number} length
 */

/**
 * Centre of a door's edge.
 * @param {any} door
 * @returns {{x:number, y:number}}
 */
export function doorCentre(door) {
  return door.side === 'N' ? { x: door.x + 0.5, y: door.y } : { x: door.x, y: door.y + 0.5 };
}

/**
 * Leaf pose for an opening amount (0 closed, 1 open) and swing side (+1 toward +y/+x, -1 the other way).
 * @param {any} door
 * @param {number} frame frame width in metres
 * @param {number} amount 0..1
 * @param {number} [swing] defaults to door.swing
 * @returns {LeafPose}
 */
export function leafPose(door, frame, amount, swing = door.swing) {
  const length = 1 - 2 * frame;
  const start = door.hinge === 'start';
  let hx, hy, cx, cy, ox, oy;
  if (door.side === 'N') {
    hx = door.x + (start ? frame : 1 - frame); hy = door.y;
    cx = start ? 1 : -1; cy = 0;
    ox = 0; oy = swing;
  } else {
    hx = door.x; hy = door.y + (start ? frame : 1 - frame);
    cx = 0; cy = start ? 1 : -1;
    ox = swing; oy = 0;
  }
  const a = Math.max(0, Math.min(1, amount)) * Math.PI / 2;
  const c = Math.cos(a), s = Math.sin(a);
  return { hx, hy, dx: cx * c + ox * s, dy: cy * c + oy * s, length };
}

/**
 * Axis-aligned rectangle of a fully open leaf, thickened by the panel thickness.
 * @param {any} door
 * @param {number} frame
 * @param {number} thickness
 * @param {number} [swing]
 * @returns {number[]} [x0, y0, x1, y1]
 */
export function openLeafRect(door, frame, thickness, swing = door.swing) {
  const p = leafPose(door, frame, 1, swing);
  const ex = p.hx + p.dx * p.length, ey = p.hy + p.dy * p.length;
  const h = thickness / 2;
  return [Math.min(p.hx, ex) - h, Math.min(p.hy, ey) - h, Math.max(p.hx, ex) + h, Math.max(p.hy, ey) + h];
}

/**
 * Rectangle covering the whole closed edge (used to check nobody stands in the doorway).
 * @param {any} door
 * @param {number} halfThickness
 * @returns {number[]}
 */
export function closedEdgeRect(door, halfThickness) {
  return door.side === 'N'
    ? [door.x, door.y - halfThickness, door.x + 1, door.y + halfThickness]
    : [door.x - halfThickness, door.y, door.x + halfThickness, door.y + 1];
}

/**
 * Which side of the door's edge a point is on: +1 (the +y or +x side) or -1.
 * @param {any} door
 * @param {number} px
 * @param {number} py
 * @returns {number}
 */
export function sideOfDoor(door, px, py) {
  const d = door.side === 'N' ? py - door.y : px - door.x;
  return d >= 0 ? 1 : -1;
}
