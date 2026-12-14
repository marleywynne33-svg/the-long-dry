/**
 * Everything that changes how well the player moves, fights and works, combined once a step into
 * player.mods (MILESTONE4.md): load, needs, wounds and blood. Speed penalties multiply together,
 * never below x0.35. Control, stamina, combat, timed actions and sight read player.mods.
 */
import { needEffects } from './needs.js';
import { woundEffects } from './wounds.js';

/**
 * Work out the player's modifiers now.
 * @param {any} sim
 * @returns {any} {speed, run, staminaRecovery, damage, actions, view, dim, noHealing, noSleep, heartbeat, collapse}
 */
export function bodyModifiers(sim) {
  const p = sim.player, N = sim.data.files.needs, B = sim.data.files.body;
  const n = needEffects(sim), w = woundEffects(sim), L = p.load;
  const lowBlood = p.blood !== undefined && p.blood < B.lowBlood;
  let speed = (L ? L.speed : 1) * n.speed * w.speed * (lowBlood ? B.lowBloodSpeed : 1);
  speed = Math.max(N.minSpeed, speed);
  return {
    speed,
    run: (L ? L.run : true) && w.run,
    staminaRecovery: n.staminaRecovery,
    damage: n.damage * w.damage,
    actions: n.actions * w.actions,
    view: n.view,
    dim: lowBlood ? B.lowBloodDim * (1 - p.blood / B.lowBlood) : 0,
    noHealing: n.noHealing,
    noSleep: n.noSleep,
    heartbeat: n.heartbeat,
    collapse: n.collapse,
  };
}
