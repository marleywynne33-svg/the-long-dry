/**
 * The player character's simulation state. Rendering reads it; only systems change it.
 */

/**
 * @typedef {Object} Player
 * @property {number} x
 * @property {number} y
 * @property {number} z            level (floor) index
 * @property {number} prevX        position at the previous step, for render interpolation
 * @property {number} prevY
 * @property {number} r            collision radius in metres
 * @property {number} facing       radians; 0 = east (+x), pi/2 = south (+y)
 * @property {number} prevFacing
 * @property {'walk'|'run'|'sneak'} mode
 * @property {boolean} sneakToggled
 * @property {boolean} moving
 * @property {boolean} backwards   walking away from where they face
 * @property {number} speed        metres per second actually covered last step
 * @property {number} phase        footstep phase: +1 per footstep
 * @property {number} prevPhase
 * @property {number} distance     metres walked in total
 * @property {number} idleTime     seconds since last movement
 */

/**
 * Create the player at a position.
 * @param {number} x
 * @param {number} y
 * @param {number} facing radians
 * @param {{radius:number}} pdata data/player.json
 * @returns {Player}
 */
export function createPlayer(x, y, facing, pdata) {
  return {
    x, y, z: 0,
    prevX: x, prevY: y,
    r: pdata.radius,
    facing, prevFacing: facing,
    mode: 'walk',
    sneakToggled: false,
    moving: false,
    backwards: false,
    speed: 0,
    phase: 0, prevPhase: 0,
    distance: 0,
    idleTime: 0,
  };
}

/**
 * Body record for door checks and similar.
 * @param {Player} p
 * @returns {{x:number, y:number, r:number}}
 */
export function bodyOf(p) {
  return p;
}
