/**
 * The player character's simulation state. Rendering reads it; only systems change it.
 */

/**
 * @typedef {Object} Player
 * @property {number} x
 * @property {number} y
 * @property {number} z            level (floor) index: the floor stood on, or on stairs the nearer one
 * @property {number} h            height above the ground in metres (eases on stairs)
 * @property {number} stair        the flight of stairs stood on (its index), or -1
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
 * @property {number} health       0..100; 0 is death
 * @property {number} stamina      0..100
 * @property {boolean} winded      ran out of stamina: no running until it recovers
 * @property {boolean} dead
 * @property {boolean} down        dragged to the ground
 * @property {any} weapon          {type, hits} or null for bare hands
 * @property {any} action          the attack or shove under way, or null
 */

/**
 * Create the player at a position.
 * @param {number} x
 * @param {number} y
 * @param {number} facing radians
 * @param {{radius:number}} pdata data/player.json
 * @param {any} [combat] data/combat.json (health and stamina limits)
 * @returns {Player}
 */
export function createPlayer(x, y, facing, pdata, combat) {
  const c = combat || { health: { max: 100 }, stamina: { max: 100 } };
  return {
    health: c.health.max, maxHealth: c.health.max, stamina: c.stamina.max, maxStamina: c.stamina.max,
    winded: false, dead: false, deadAt: 0, down: false, downT: 0, standT: 0, grabT: 0,
    weapon: null, action: null, hitsTaken: 0, flash: 0, lastHurtBy: -1, shoutT: 0, stagger: 0,
    x, y, z: 0, h: 0, prevH: 0, stair: -1,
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
