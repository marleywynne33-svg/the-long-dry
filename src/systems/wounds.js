/**
 * Wounds (MILESTONE4.md). A zombie's hit lands on one of eleven body parts and is a scratch (70%),
 * a laceration (22%) or a bite (8%), unless the clothing there blocks it (systems/protection.js).
 * Each wound costs condition at once, bleeds for some hours (twice as hard from the neck), hurts
 * while it lasts and heals in its own time. Being dragged down can break an arm or a leg. The
 * total pain of every wound becomes the Pain need; hurt arms, hands, legs and feet slow you down.
 * player.wounds holds the list; first aid (systems/firstaid.js) changes the wounds in it.
 */
import { chance, nextFloat, pick } from '../core/random.js';
import { loseCondition, loseBlood } from './condition.js';
import { rollBlock } from './protection.js';
import { strikePlayer } from './health.js';
import { catchFromWound, illnessPain } from './illness.js';

/**
 * Set up an empty list of wounds and listen for being dragged down (a chance of a fracture).
 * @param {any} sim
 * @returns {void}
 */
export function initWounds(sim) {
  const p = sim.player;
  p.wounds = [];
  p.painkiller = 0;
  sim.nextWound = 0;
  sim.bus.on('pulledDown', () => {
    if (sim.god || p.dead || !chance(sim.rng, sim.data.files.body.dragDownFracture)) return;
    addWound(sim, pick(sim.rng, ['leftArm', 'rightArm', 'leftLeg', 'rightLeg']), 'fracture', { cause: 'zombies' });
  });
}

/**
 * A body part's definition.
 * @param {any} sim
 * @param {string} id
 * @returns {any}
 */
export function partDef(sim, id) {
  return sim.data.files.body.parts.find((p) => p.id === id) || null;
}

/** Roll from {key: weight} or a list of {chance}. */
function weighted(sim, entries) {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = nextFloat(sim.rng) * total;
  for (const [k, w] of entries) { if (r < w) return k; r -= w; }
  return entries[entries.length - 1][0];
}

/**
 * Where a hit lands: a body part id, by the odds in data/body.json.
 * @param {any} sim
 * @returns {string}
 */
export function rollPart(sim) {
  return weighted(sim, sim.data.files.body.parts.map((p) => [p.id, p.chance]));
}

/**
 * What a zombie's hit does: scratch, laceration or bite.
 * @param {any} sim
 * @returns {string}
 */
export function rollWoundType(sim) {
  return weighted(sim, Object.entries(sim.data.files.body.hit));
}

/**
 * Add a wound to a part: condition goes at once, then it bleeds and hurts until it heals.
 * opts.zombie rolls the zombie infection for it; opts.cause names what did it (for the death screen).
 * @param {any} sim
 * @param {string} part
 * @param {string} type scratch | laceration | bite | fracture | burn
 * @param {{zombie?:boolean, cause?:string, by?:any, conditionScale?:number}} [opts]
 * @returns {any} the wound
 */
export function addWound(sim, part, type, opts = {}) {
  const p = sim.player, W = sim.data.files.body.wounds[type];
  const w = { id: ++sim.nextWound, part, type, age: 0, bleedLeft: W.stopsAfter || 0, clean: false, bandage: null, strips: false, stitched: false, splinted: false, extraPain: 0, painFade: 0 };
  p.wounds.push(w);
  sim.bus.emit('wounded', { id: w.id, part, type, name: W.name, partName: partDef(sim, part).name });
  // The infection is rolled first, so a blow that kills still puts it on the death record.
  if (opts.zombie) catchFromWound(sim, w);
  loseCondition(sim, W.condition * (opts.conditionScale || 1), opts.cause || 'zombies', opts.by);
  updatePain(sim);
  return w;
}

/**
 * A zombie's strike lands: roll where and what, let the clothing try to stop it, then wound.
 * Being down makes the wound cost more condition (data/combat.json, dragDown).
 * @param {any} sim
 * @param {any} z the zombie
 * @returns {any|null} the wound, or null if blocked (or the player cannot be hurt)
 */
export function zombieHit(sim, z) {
  const p = sim.player, B = sim.data.files.body;
  if (p.dead) return null;
  if (sim.god) { strikePlayer(sim, z, { god: true }); return null; }
  const part = partDef(sim, rollPart(sim)), type = rollWoundType(sim);
  const upper = part.area === 'legs' && chance(sim.rng, B.upperLegShare);
  const blocked = rollBlock(sim, part, type, upper);
  const scale = p.down ? sim.data.files.combat.dragDown.damageMultiplier : 1;
  const W = B.wounds[type];
  strikePlayer(sim, z, { damage: blocked ? 0 : Math.round(W.condition * scale), blocked: !!blocked, part: part.id, type });
  if (blocked) return null;
  return addWound(sim, part.id, type, { zombie: true, cause: 'zombies', by: z, conditionScale: scale });
}

/**
 * Blood lost per hour from one wound now (0 once it has stopped, or is stitched or taped).
 * @param {any} sim
 * @param {any} w
 * @returns {number}
 */
export function bleedRate(sim, w) {
  const B = sim.data.files.body, W = B.wounds[w.type];
  if (w.bleedLeft <= 0 || w.stitched || w.strips || !W.bleed) return 0;
  let rate = W.bleed * (w.part === 'neck' ? B.neckBleed : 1);
  if (w.bandage) {
    const T = sim.data.files.treatment[w.bandage.kind];
    rate *= 1 - (w.type === 'scratch' ? T.stopScratch : T.stopLarger);
  }
  return Math.max(0, rate);
}

/**
 * Is any wound bleeding?
 * @param {any} sim
 * @returns {boolean}
 */
export function isBleeding(sim) {
  return (sim.player.wounds || []).some((w) => bleedRate(sim, w) > 0);
}

/**
 * Hours a wound takes to heal (less when stitched or splinted).
 * @param {any} sim
 * @param {any} w
 * @returns {number}
 */
export function healHours(sim, w) {
  const W = sim.data.files.body.wounds[w.type];
  if (w.stitched && W.healsStitched) return W.healsStitched;
  if (w.splinted && W.healsSplinted) return W.healsSplinted;
  return W.heals;
}

/**
 * How much one wound hurts now (a splint halves a fracture's pain; stitching hurts for a while).
 * @param {any} sim
 * @param {any} w
 * @returns {number}
 */
export function woundPain(sim, w) {
  const B = sim.data.files.body;
  return B.wounds[w.type].pain * (w.splinted ? B.limbs.splintedFactor : 1) + w.extraPain;
}

/**
 * Set the Pain need: every wound and illness added up, at most 100, less what painkillers take.
 * @param {any} sim
 * @returns {void}
 */
export function updatePain(sim) {
  const p = sim.player;
  if (!p.needs) return;
  let pain = illnessPain(sim);
  for (const w of p.wounds) pain += woundPain(sim, w);
  // At most 100 first, then the painkillers take their share off that.
  pain = Math.min(100, pain);
  if (p.painkiller > 0) pain -= sim.data.files.treatment.painkillers.pain;
  p.needs.pain = Math.max(0, pain);
}

/**
 * Advance every wound by a step: bleeding, bandages getting dirty, healing.
 * @param {any} sim
 * @param {number} dt simulation seconds
 * @returns {void}
 */
export function stepWounds(sim, dt) {
  const p = sim.player, T = sim.data.files.treatment;
  if (p.dead || !p.wounds) return;
  const h = dt / 60;
  for (let i = p.wounds.length - 1; i >= 0; i--) {
    const w = p.wounds[i];
    const rate = bleedRate(sim, w);
    if (rate > 0) loseBlood(sim, rate * h);
    if (w.bleedLeft > 0) {
      w.bleedLeft = Math.max(0, w.bleedLeft - h);
      if (w.bleedLeft === 0 && rate > 0) sim.bus.emit('woundStopped', { id: w.id, part: w.part, type: w.type });
    }
    if (w.bandage) {
      w.bandage.age += h;
      if (!w.bandage.dirty && w.bandage.age >= T[w.bandage.kind].dirtyAfter) {
        w.bandage.dirty = true;
        sim.bus.emit('bandageDirty', { id: w.id, part: w.part, partName: partDef(sim, w.part).name });
      }
    }
    if (w.extraPain > 0) w.extraPain = Math.max(0, w.extraPain - w.painFade * h);
    w.age += h;
    if (w.age >= healHours(sim, w)) {
      p.wounds.splice(i, 1);
      sim.bus.emit('woundHealed', { id: w.id, part: w.part, type: w.type, partName: partDef(sim, w.part).name, name: sim.data.files.body.wounds[w.type].name });
    }
    if (p.dead) return;
  }
  if (p.painkiller > 0) p.painkiller = Math.max(0, p.painkiller - h);
  updatePain(sim);
}

/**
 * What wounds do to you: hurt arms or hands weaken blows and slow work; hurt legs or feet slow
 * you; a broken leg halves your speed and stops you running. A splint halves these penalties.
 * @param {any} sim
 * @returns {{speed:number, run:boolean, damage:number, actions:number}}
 */
export function woundEffects(sim) {
  const out = { speed: 1, run: true, damage: 1, actions: 1 };
  const p = sim.player, L = sim.data.files.body.limbs;
  if (!p.wounds || !p.wounds.length) return out;
  // The worst wound on the arms and on the legs decides; a splinted fracture counts for half.
  let arm = 0, leg = 0;
  for (const w of p.wounds) {
    const limb = partDef(sim, w.part).limb;
    if (!limb) continue;
    const f = w.splinted ? L.splintedFactor : 1;
    if (limb === 'arm') arm = Math.max(arm, f);
    else if (w.type === 'fracture') { leg = Math.max(leg, (1 - L.fracturedLegSpeed) * f); out.run = false; }
    else leg = Math.max(leg, 1 - L.legSpeed);
  }
  out.damage = 1 - (1 - L.armDamage) * arm;
  out.actions = 1 + (L.armActions - 1) * arm;
  out.speed = 1 - leg;
  return out;
}
