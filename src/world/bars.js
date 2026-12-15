/**
 * What a barricade is made of, with no game rules in it (Milestone 6): door.bar / window.bar = { face, pieces: [{k, hp, max, slot}], tarp, fallen }.
 * The world layer (src/world/barriers.js) asks here when a blow lands and when sight is traced; the rules for putting pieces up and
 * taking them off are in src/systems/barricade.js.
 */

/**
 * The middle of the edge a door or window is on.
 * @param {any} b door or window record
 * @returns {{x:number, y:number, nx:number, ny:number}} the point and the unit normal to the edge
 */
export function edgeCentre(b) {
  return b.side === 'N' ? { x: b.x + 0.5, y: b.y, nx: 0, ny: 1 } : { x: b.x, y: b.y + 0.5, nx: 1, ny: 0 };
}

/**
 * Which face of the edge a point is on: 'N' or 'S' for an edge along x, 'W' or 'E' for one along y.
 * @param {any} b
 * @param {number} px
 * @param {number} py
 * @returns {'N'|'S'|'W'|'E'}
 */
export function faceOf(b, px, py) {
  return b.side === 'N' ? (py < b.y ? 'N' : 'S') : (px < b.x ? 'W' : 'E');
}

/**
 * Is a door record (rather than a window)?
 * @param {any} b
 * @returns {boolean}
 */
export const isDoor = (b) => !!b.kind;

/**
 * Hit points all the pieces have left.
 * @param {any} b
 * @returns {number}
 */
export function barHp(b) {
  let n = 0;
  if (b.bar) for (const p of b.bar.pieces) n += p.hp;
  return n;
}

/**
 * The planks on it now.
 * @param {any} b
 * @returns {number}
 */
export function plankCount(b) {
  return b.bar ? b.bar.pieces.filter((p) => p.k === 'plank').length : 0;
}

/**
 * Is there sheet metal on it?
 * @param {any} b
 * @returns {boolean}
 */
export function hasMetal(b) {
  return !!b.bar && b.bar.pieces.some((p) => p.k === 'metal');
}

/**
 * Does the barricade stop anyone seeing through (two or more planks, sheet metal, or a tarp)? One plank leaves a gap.
 * @param {any} cfg data/barricades.json
 * @param {any} b
 * @returns {boolean}
 */
export function blocksSight(cfg, b) {
  if (!b.bar || b.broken) return false;
  return !!b.bar.tarp || hasMetal(b) || plankCount(b) > cfg.seeThroughPlanks;
}

/**
 * Is anything fixed over it (so a door cannot be opened)?
 * @param {any} b
 * @returns {boolean}
 */
export function isBarricaded(b) {
  return !!b.bar && !b.broken && (b.bar.pieces.length > 0 || !!b.bar.tarp);
}

/** Forget the barricade when nothing is left on it. */
export function settle(b) {
  if (b.bar && !b.bar.pieces.length && !b.bar.tarp) b.bar = null;
}

/**
 * Take a blow on the pieces first. Returns the damage left over for the glass or the door, and how many pieces fell.
 * @param {any} b
 * @param {number} damage
 * @returns {{left:number, fell:number}}
 */
export function absorbBlow(b, damage) {
  let left = damage, fell = 0;
  const bar = b.bar;
  if (!bar) return { left, fell };
  while (left > 1e-9 && bar.pieces.length) {
    // The newest piece goes first, as the one nearest the zombies' hands.
    const piece = bar.pieces[bar.pieces.length - 1];
    const take = Math.min(left, piece.hp);
    piece.hp -= take; left -= take;
    if (piece.hp <= 1e-9) { bar.pieces.pop(); bar.fallen++; fell++; b.splinters = Math.min(14, (b.splinters || 0) + 1); }
  }
  settle(b);
  return { left, fell };
}

/**
 * When the glass or door gives way every piece on it goes with it (a broken window carries no tarp).
 * @param {any} b
 * @returns {void}
 */
export function clearOnBreak(b) {
  b.bar = null;
}

