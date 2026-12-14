/**
 * What the health window shows (reference 14), worked out from the simulation and nothing else, so
 * it can be tested without a browser: each body part's look, a card for each wound (its state in
 * a few words and its treatment buttons, greyed with the reason), the needs that matter, medicine,
 * and how you feel in plain sentences. Never names an illness.
 */
import { bleedRate, woundPain, healHours, partDef } from './wounds.js';
import { treatBlocked } from './firstaid.js';
import { conditionWord } from './condition.js';

/** Bleeding this fast or faster (blood an hour) is "bleeding badly". */
const BADLY = 8;

/** Which buttons a wound card offers, in order (reference 14). */
function buttonsFor(w) {
  if (w.type === 'fracture') return ['splint'];
  const extra = w.type === 'scratch' ? 'strips' : w.type === 'laceration' ? 'stitch' : null;
  if (w.bandage) return ['change', 'remove', 'disinfect', ...(extra ? [extra] : [])];
  return ['disinfect', 'bandage', ...(extra ? [extra] : []), 'rag'];
}

/**
 * A wound's state in a few words: bleeding, dressing, clean or dirty, painful or healing.
 * @param {any} sim
 * @param {any} w
 * @returns {string[]}
 */
export function woundStates(sim, w) {
  const S = sim.data.files.text.health.state, out = [];
  const rate = bleedRate(sim, w);
  if (rate >= BADLY) out.push(S.bleedingBadly);
  else if (rate > 0) out.push(w.bandage ? S.slowBleed : S.bleeding);
  if (w.bandage) out.push(w.bandage.dirty ? S.dirtyBandage : w.bandage.kind === 'rag' ? S.ragged : S.bandaged);
  if (w.strips) out.push(S.taped);
  if (w.stitched) out.push(S.stitched);
  if (w.splinted) out.push(S.splinted);
  if (w.type !== 'fracture') out.push(w.clean ? S.clean : S.dirty);
  const k = w.age / healHours(sim, w);
  out.push(k >= 0.75 ? S.nearlyHealed : woundPain(sim, w) >= 20 && k < 0.5 ? S.painful : S.healing);
  return out;
}

/**
 * How serious a wound looks: 'bleeding' (red), 'broken' (orange) or 'hurt' (yellow).
 * @param {any} sim
 * @param {any} w
 * @returns {'bleeding'|'broken'|'hurt'}
 */
export function woundTone(sim, w) {
  if (bleedRate(sim, w) > 0) return 'bleeding';
  return w.type === 'fracture' && !w.splinted ? 'broken' : 'hurt';
}

const TONE_RANK = { hurt: 1, broken: 2, bleeding: 3 };

/** Plain sentences about how you feel, most urgent first. */
function feelings(sim, wounds) {
  const p = sim.player, H = sim.data.files.text.health, F = H.sentences, N = sim.data.files.needs, out = [];
  const lower = (s) => s.toLowerCase();
  for (const w of wounds.filter((x) => x.rate > 0).sort((a, b) => b.rate - a.rate).slice(0, 2)) out.push((w.rate >= BADLY ? F.bleedingBadly : F.bleeding).replace('{part}', lower(w.partName)));
  for (const w of wounds.filter((x) => x.dirty).slice(0, 1)) out.push(F.dirtyBandage.replace('{part}', lower(w.partName)));
  for (const w of wounds.filter((x) => x.type === 'fracture').slice(0, 1)) out.push(F.fracture.replace('{part}', lower(w.partName)));
  if (p.blood < sim.data.files.body.lowBlood) out.push(F.lowBlood);
  const needs = N.order.filter((id) => p.needStage[id] > 0).sort((a, b) => p.needStage[b] - p.needStage[a]);
  for (const id of needs.slice(0, 3)) if (F[id]) out.push(F[id][p.needStage[id] - 1]);
  if (p.painkiller > 0) out.push(F.painkillers);
  return out.length ? out.slice(0, 6) : [H.fine];
}

/**
 * Everything the health window shows.
 * @param {any} sim
 * @returns {any} {overall, parts, wounds, needs, medicine, feel}
 */
export function healthReport(sim) {
  const p = sim.player, H = sim.data.files.text.health, why = sim.data.files.text.inventory.why;
  const B = sim.data.files.body, N = sim.data.files.needs;
  const wounds = (p.wounds || []).map((w) => {
    const part = partDef(sim, w.part), tone = woundTone(sim, w);
    return {
      id: w.id, part: w.part, partName: part.name, type: w.type, typeName: B.wounds[w.type].name, tone,
      rate: bleedRate(sim, w), dirty: !!(w.bandage && w.bandage.dirty), states: woundStates(sim, w),
      buttons: buttonsFor(w).map((how) => { const r = treatBlocked(sim, how, w.id); return { how, label: H.buttons[how], ok: !r, why: r ? why[r] || r : '' }; }),
    };
  }).sort((a, b) => TONE_RANK[b.tone] - TONE_RANK[a.tone] || b.id - a.id);
  const parts = {};
  for (const pd of B.parts) parts[pd.id] = { name: pd.name, tone: null, count: 0 };
  for (const w of wounds) {
    const q = parts[w.part];
    q.count++;
    if (!q.tone || TONE_RANK[w.tone] > TONE_RANK[q.tone]) q.tone = w.tone;
  }
  const needs = N.order.filter((id) => p.needStage[id] > 0)
    .sort((a, b) => p.needStage[b] - p.needStage[a] || N.order.indexOf(a) - N.order.indexOf(b))
    .map((id) => ({ id, name: N.needs[id].name, icon: N.needs[id].icon, stage: p.needStage[id], stageName: N.needs[id].names[p.needStage[id] - 1] }));
  const medicine = ['painkillers', 'antibiotics'].map((how) => { const r = treatBlocked(sim, how); return { how, label: H.buttons[how], ok: !r, why: r ? why[r] || r : '' }; });
  return { overall: conditionWord(sim), parts, wounds, needs, medicine, feel: feelings(sim, wounds) };
}
