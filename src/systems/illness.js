/**
 * Illness (MILESTONE4.md). Three kinds, and the player only ever sees the same Sickness need
 * (Queasy, Feverish, Very ill, Failing) and the same icon, never which one it is:
 * - food sickness, from rotten food or bad water: over six hours hunger rises 20, condition falls 15;
 * - bacterial infection, from an unclean wound or a dirty bandage (a chance each hour): pain and
 *   fever, and after a day it wears condition down until a course of antibiotics cures it;
 * - the zombie infection, from a zombie's wound (7% a scratch .. 96% a bite): queasy after 6 to 12
 *   hours, feverish at 24, dead at 48 to 72. Nothing cures it.
 * ?infection=off turns both infections off; ?infection=low makes them a quarter as likely.
 */
import { addNeed } from './needs.js';
import { loseCondition } from './condition.js';
import { chance, range } from '../core/random.js';

/**
 * Set up an empty record of illnesses and of the antibiotics course.
 * @param {any} sim
 * @returns {void}
 */
export function initIllness(sim) {
  sim.player.illness = { stomach: null, bacterial: null, zombie: null };
  sim.player.course = { doses: 0, last: -1e9 };
}

/** How likely infections are under ?infection= (1 normally, 0 off, 0.25 low). */
function infectionScale(sim) {
  const S = sim.data.files.illness.settings, s = sim.opts.infection || S.default;
  return s === 'off' ? 0 : s === 'low' ? S.low : 1;
}

/**
 * Catch food sickness (or have it start over if already sick).
 * @param {any} sim
 * @param {'food'|'water'} source
 * @returns {void}
 */
export function catchStomachBug(sim, source) {
  const S = sim.data.files.illness.stomach, p = sim.player;
  const cur = p.illness.stomach;
  if (cur && cur.left > S.hours / 2) return;
  p.illness.stomach = { left: S.hours, source };
  sim.bus.emit('fellIll', { kind: 'stomach', source });
}

/**
 * A zombie's wound may carry the zombie infection (rolled once, when the wound is made).
 * @param {any} sim
 * @param {any} w the wound
 * @returns {boolean} true if it did
 */
export function catchFromWound(sim, w) {
  const Z = sim.data.files.illness.zombie;
  const c = (Z.chance[w.type] || 0) * infectionScale(sim);
  if (c <= 0 || sim.player.illness.zombie || !chance(sim.rng, c)) return false;
  startInfection(sim, 'zombie', w.id);
  return true;
}

/**
 * Start an infection (also the debug panel's "force infection").
 * @param {any} sim
 * @param {'zombie'|'bacterial'} kind
 * @param {number} [woundId]
 * @returns {void}
 */
export function startInfection(sim, kind, woundId = 0) {
  const p = sim.player, Z = sim.data.files.illness.zombie;
  if (kind === 'zombie') {
    if (p.illness.zombie) return;
    p.illness.zombie = { t: 0, queasyAt: range(sim.rng, Z.queasyFrom, Z.queasyTo), deathAt: range(sim.rng, Z.deathFrom, Z.deathTo), wound: woundId };
  } else {
    if (p.illness.bacterial) return;
    p.illness.bacterial = { t: 0, wound: woundId };
  }
  // Internal only: nothing on screen may say which illness it is.
  sim.bus.emit('infected', { kind });
}

/**
 * Is this wound at risk of a bacterial infection: not disinfected, or under a dirty bandage?
 * @param {any} w
 * @returns {boolean}
 */
export function woundAtRisk(w) {
  return !w.clean || !!(w.bandage && w.bandage.dirty);
}

/** Each whole hour a wound is at risk, roll its chance of a bacterial infection. */
function bacterialRisk(sim, h) {
  const p = sim.player, B = sim.data.files.illness.bacterial, k = infectionScale(sim);
  for (const w of p.wounds || []) {
    if (!woundAtRisk(w)) { w.riskT = 0; continue; }
    w.riskT = (w.riskT || 0) + h;
    while (w.riskT >= 1) {
      w.riskT -= 1;
      if (!p.illness.bacterial && chance(sim.rng, (B.perHour[w.type] || 0) * k)) startInfection(sim, 'bacterial', w.id);
    }
  }
}

/**
 * Pain that illness adds (a bacterial infection hurts).
 * @param {any} sim
 * @returns {number}
 */
export function illnessPain(sim) {
  const p = sim.player;
  return p.illness && p.illness.bacterial ? sim.data.files.illness.bacterial.pain : 0;
}

/** The Sickness level the zombie infection shows at its hour t. */
function turningSickness(Z, z) {
  const S = Z.sickness;
  if (z.t >= z.deathAt - Z.failingBefore) return S.failing;
  if (z.t >= z.deathAt - Z.veryIllBefore) return S.veryIll;
  if (z.t >= Z.fever) return S.fever;
  if (z.t >= z.queasyAt) return S.queasy;
  return 0;
}

/**
 * Advance illnesses by a step and set the Sickness need from the worst of them.
 * @param {any} sim
 * @param {number} dt simulation seconds
 * @returns {void}
 */
export function stepIllness(sim, dt) {
  const p = sim.player, I = sim.data.files.illness;
  if (p.dead || !p.illness) return;
  const h = dt / 60;
  let sick = 0;
  const st = p.illness.stomach;
  if (st) {
    const S = I.stomach, part = Math.min(h, st.left);
    addNeed(sim, 'hunger', (S.hunger / S.hours) * part);
    loseCondition(sim, (S.condition / S.hours) * part, 'sickness');
    st.left -= h;
    if (st.left <= 1e-9) { p.illness.stomach = null; sim.bus.emit('illnessCured', { kind: 'stomach' }); }
    else sick = Math.max(sick, S.sickness);
  }
  bacterialRisk(sim, h);
  const ba = p.illness.bacterial;
  if (ba) {
    const B = I.bacterial;
    ba.t += h;
    const harm = Math.min(h, ba.t - B.harmAfter);
    if (harm > 0) loseCondition(sim, B.conditionPerHour * harm, 'infection');
    sick = Math.max(sick, ba.t >= B.harmAfter ? B.sicknessLater : B.sickness);
  }
  const zi = p.illness.zombie;
  if (zi && !p.dead) {
    zi.t += h;
    if (zi.t >= zi.deathAt) { loseCondition(sim, p.condition + 1, 'turning'); return; }
    sick = Math.max(sick, turningSickness(I.zombie, zi));
  }
  if (p.needs) p.needs.sickness = sick;
}

/**
 * Take one dose of antibiotics. Doses count toward a course only at least 8 hours apart (sooner is
 * refused, so nothing is wasted); a course left for a day starts again. A full course cures a
 * bacterial infection and does nothing for anything else.
 * @param {any} sim
 * @returns {{ok:boolean, why?:string, cured?:boolean}}
 */
export function antibioticDose(sim) {
  const A = sim.data.files.treatment.antibiotics, p = sim.player, c = p.course, now = sim.time / 60;
  if (now - c.last < A.doseGapHours - 1e-6) return { ok: false, why: 'tooSoon' };
  if (now - c.last > A.doseGapHours * A.course) c.doses = 0;
  c.doses++;
  c.last = now;
  let cured = false;
  if (c.doses >= A.course) {
    c.doses = 0;
    if (p.illness.bacterial) { p.illness.bacterial = null; cured = true; sim.bus.emit('illnessCured', { kind: 'bacterial' }); }
  }
  return { ok: true, cured };
}

/**
 * Is it too soon for another antibiotics dose?
 * @param {any} sim
 * @returns {boolean}
 */
export function tooSoonForDose(sim) {
  const A = sim.data.files.treatment.antibiotics;
  return sim.time / 60 - sim.player.course.last < A.doseGapHours - 1e-6;
}

/**
 * Is the player ill at all (for healing, which waits until you are well)?
 * @param {any} sim
 * @returns {boolean}
 */
export function isIll(sim) {
  return (sim.player.needs && sim.player.needs.sickness > 0) || false;
}

/**
 * Which illnesses the player has (for the death screen, which may name them afterwards).
 * @param {any} sim
 * @returns {string[]}
 */
export function illnessKinds(sim) {
  const I = sim.player.illness || {};
  return Object.keys(I).filter((k) => I[k]);
}
