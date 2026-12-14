/**
 * Wounds (MILESTONE4.md): filled in by Phase D. For now, the effects of wounds on the body are
 * neutral when there are none.
 */

/**
 * What the player's wounds do to speed, running, damage and actions.
 * @param {any} sim
 * @returns {{speed:number, run:boolean, damage:number, actions:number}}
 */
export function woundEffects(sim) {
  void sim;
  return { speed: 1, run: true, damage: 1, actions: 1 };
}
