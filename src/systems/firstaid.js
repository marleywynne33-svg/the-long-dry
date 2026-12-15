/**
 * First aid (MILESTONE4.md): bandages and rags, adhesive strips, antiseptic, stitches, splints,
 * painkillers and antibiotics, and tearing clothes into rags. Each is a timed action: whether it
 * can be done is checked when it is asked for (a greyed button says why) and again when the bar
 * fills; only then is anything used, so a cancelled treatment uses nothing.
 *   how: bandage | rag | change | strips | disinfect | stitch | splint | remove | painkillers | antibiotics
 */
import { itemDef, takeFromList, addToList, makeItem } from '../entities/items.js';
import { syncHands } from './inventory.js';
import { antibioticDose, tooSoonForDose } from './illness.js';
import { partDef, updatePain } from './wounds.js';
import { int } from '../core/random.js';
import { addXp, skillBonus } from './skills.js';

/** Treatments that need a wound (the rest are taken by mouth). */
const ON_WOUND = ['bandage', 'rag', 'change', 'strips', 'disinfect', 'stitch', 'splint', 'remove'];

/**
 * The carried item with this id that still has a use, or null (fewest uses left first).
 * @param {any} sim
 * @param {string} id
 * @returns {any|null}
 */
export function supply(sim, id) {
  let best = null;
  for (const it of sim.player.inv) {
    if (it.id !== id || it.uses <= 0) continue;
    if (!best || it.uses < best.uses || (best.slot && !it.slot)) best = it;
  }
  return best;
}

/** How many of an item are carried (counting stacks). */
function countOf(sim, id) {
  let n = 0;
  for (const it of sim.player.inv) if (it.id === id) n += it.qty;
  return n;
}

/** Use one: a use off a box or bottle, or one off a stack of single-use things. */
function useOne(sim, id) {
  const it = supply(sim, id);
  if (!it) return false;
  const d = itemDef(sim.data, it.id), inv = sim.player.inv;
  const one = takeFromList(sim, inv, it.uid, 1);
  if (d.uses > 1 && one.uses > 1) { one.uses -= 1; addToList(sim.data, inv, one); }
  syncHands(sim);
  return true;
}

/** The bandage kind that "Change" uses: a clean bandage if you have one, else a rag. */
function changeKind(sim) {
  return supply(sim, 'bandage') ? 'bandage' : 'rag';
}

/** What a splint would be made of, or null: a splint, else a picket or plank and two rags. */
function splintMaterial(sim) {
  const S = sim.data.files.treatment.splint;
  if (supply(sim, S.item)) return [S.item];
  const wood = S.improvised.find((id) => supply(sim, id));
  if (wood && countOf(sim, 'rag') >= S.rags) return [wood, ...Array(S.rags).fill('rag')];
  return null;
}

/**
 * A player's wound by id, or null.
 * @param {any} sim
 * @param {number} id
 * @returns {any|null}
 */
export function woundById(sim, id) {
  return (sim.player.wounds || []).find((w) => w.id === id) || null;
}

/**
 * Why a treatment cannot be done now (a key into text.inventory.why), or null if it can.
 * @param {any} sim
 * @param {string} how
 * @param {number} [woundId]
 * @returns {string|null}
 */
export function treatBlocked(sim, how, woundId) {
  const p = sim.player, T = sim.data.files.treatment;
  if (p.dead) return 'gone';
  if (p.sleep) return 'asleep';
  if (how === 'painkillers') return !supply(sim, T.painkillers.item) ? 'noPainkillers' : p.painkiller > 0 ? 'stillWorking' : null;
  if (how === 'antibiotics') return !supply(sim, T.antibiotics.item) ? 'noAntibiotics' : tooSoonForDose(sim) ? 'tooSoon' : null;
  if (!ON_WOUND.includes(how)) return 'gone';
  const w = woundById(sim, woundId);
  if (!w) return 'woundGone';
  const fracture = w.type === 'fracture';
  switch (how) {
    case 'bandage': case 'rag': case 'change': {
      if (fracture) return 'notForFracture';
      if (w.strips) return 'alreadyTaped';
      if (how === 'change' && !w.bandage) return 'noBandageOn';
      if (how !== 'change' && w.bandage) return 'alreadyBandaged';
      const kind = how === 'change' ? changeKind(sim) : how;
      if (supply(sim, T[kind].item)) return null;
      return how === 'change' ? 'noDressing' : kind === 'rag' ? 'noRag' : 'noBandage';
    }
    case 'strips':
      if (w.type !== 'scratch') return 'scratchesOnly';
      if (w.bandage) return 'bandageOffFirst';
      if (w.strips) return 'alreadyTaped';
      return supply(sim, T.strips.item) ? null : 'noStrips';
    case 'disinfect':
      if (fracture) return 'notForFracture';
      if (w.bandage) return 'bandageOffFirst';
      if (w.clean) return 'alreadyClean';
      return supply(sim, T.disinfect.item) ? null : 'noAntiseptic';
    case 'stitch':
      if (w.type !== 'laceration') return 'lacerationsOnly';
      if (w.bandage) return 'bandageOffFirst';
      if (w.stitched) return 'alreadyStitched';
      return supply(sim, T.stitch.item) ? null : 'noSutures';
    case 'splint':
      if (!fracture) return 'fracturesOnly';
      if (w.splinted) return 'alreadySplinted';
      return splintMaterial(sim) ? null : 'noSplint';
    case 'remove': return w.bandage ? null : 'noBandageOn';
    default: return 'gone';
  }
}

/**
 * Seconds a treatment takes at 1x (before pain and hurt hands slow it).
 * @param {any} sim
 * @param {string} how
 * @returns {number}
 */
export function treatSeconds(sim, how) {
  const T = sim.data.files.treatment;
  // First Aid: 5% quicker a level.
  const k = 1 - skillBonus(sim, 'firstaid', 'speed');
  if (how === 'change') return T.bandage.seconds * k;
  if (how === 'remove') return T.removeBandage.seconds * k;
  return ((T[how] && T[how].seconds) || 1) * k;
}

/**
 * Do the treatment (the bar has filled): check again, use the supplies, change the wound.
 * @param {any} sim
 * @param {string} how
 * @param {number} [woundId]
 * @returns {{ok:boolean, why?:string}}
 */
export function applyTreatment(sim, how, woundId) {
  const why = treatBlocked(sim, how, woundId);
  if (why) return { ok: false, why };
  const p = sim.player, T = sim.data.files.treatment, w = woundById(sim, woundId);
  let detail = '';
  switch (how) {
    case 'bandage': case 'rag': case 'change': {
      const kind = how === 'change' ? changeKind(sim) : how;
      useOne(sim, T[kind].item);
      w.bandage = { kind, age: 0, dirty: false };
      detail = kind;
      break;
    }
    case 'strips': useOne(sim, T.strips.item); w.strips = true; break;
    case 'disinfect': useOne(sim, T.disinfect.item); w.clean = true; break;
    case 'stitch':
      useOne(sim, T.stitch.item);
      w.stitched = true;
      w.extraPain = T.stitch.pain;
      w.painFade = T.stitch.pain / T.stitch.painHours;
      break;
    case 'splint': for (const id of splintMaterial(sim)) useOne(sim, id); w.splinted = true; break;
    case 'remove': w.bandage = null; break;
    case 'painkillers': useOne(sim, T.painkillers.item); p.painkiller = T.painkillers.hours; break;
    case 'antibiotics': {
      const r = antibioticDose(sim);
      if (!r.ok) return r;
      useOne(sim, T.antibiotics.item);
      break;
    }
    default: return { ok: false, why: 'gone' };
  }
  updatePain(sim);
  if (how !== 'remove') addXp(sim, 'firstaid', sim.data.files.skills.xp.treatment);
  sim.bus.emit('treated', { how, detail, wound: woundId || 0, part: w ? w.part : null, partName: w ? partDef(sim, w.part).name : '' });
  return { ok: true };
}

/**
 * Why a garment cannot be torn into rags now, or null.
 * @param {any} sim
 * @param {number} uid
 * @returns {string|null}
 */
export function tearBlocked(sim, uid) {
  const it = sim.player.inv.find((i) => i.uid === uid);
  if (!it) return 'gone';
  if (itemDef(sim.data, it.id).category !== 'clothing') return 'notClothing';
  return it.slot ? 'takeOffFirst' : null;
}

/**
 * Tear a garment into 2 to 4 rags (the bar has filled).
 * @param {any} sim
 * @param {number} uid
 * @returns {{ok:boolean, why?:string, rags?:number}}
 */
export function tearIntoRags(sim, uid) {
  const why = tearBlocked(sim, uid);
  if (why) return { ok: false, why };
  const S = sim.data.files.treatment.tearRags, inv = sim.player.inv;
  const it = takeFromList(sim, inv, uid, 1);
  const n = int(sim.rng, S.min, S.max);
  addToList(sim.data, inv, makeItem(sim, 'rag', { qty: n }));
  sim.bus.emit('tore', { id: it.id, name: itemDef(sim.data, it.id).name, rags: n });
  return { ok: true, rags: n };
}
