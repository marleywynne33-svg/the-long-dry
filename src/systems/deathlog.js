/**
 * The body's part of the record kept for the death screen (MILESTONE4.md): need warnings, wounds,
 * bleeding, treatment, bad food and water, sleep and changes in condition, each tagged with the
 * causes of death it bears on, so the death screen can show the last five things that led to that
 * one (thirst, hunger, heat, blood loss, infection, the turning or zombies).
 */
import { record } from './eventlog.js';

const ALL = ['*'];
const NEED_TAGS = { thirst: ['thirst'], hunger: ['hunger'], heat: ['heat'], sickness: ['infection', 'turning', 'sickness'], pain: ['blood', 'infection', 'turning', 'zombies'], stress: ['zombies'] };

/**
 * Subscribe the body's record lines.
 * @param {any} sim
 * @returns {void}
 */
export function attachDeathLog(sim) {
  const N = sim.data.files.needs.needs, T = sim.data.files.text, L = T.inventory.log, D = T.deathLog;
  const low = (s) => (s || '').toLowerCase();
  sim.bus.on('needStage', (e) => {
    const tags = NEED_TAGS[e.need];
    if (tags && e.stage > e.was && e.stage > 0) record(sim, N[e.need].warn[e.stage - 1], false, '', 0, tags);
  });
  sim.bus.on('wounded', (e) => {
    record(sim, (L.wounded[e.type] || '').replace('{part}', low(e.partName)), false, '', 0, ['zombies', 'blood', 'infection', 'turning']);
    if (sim.data.files.body.wounds[e.type].bleed > 0) record(sim, L.bleeding, false, 'bleeding', 30, ['blood']);
  });
  sim.bus.on('woundStopped', (e) => record(sim, L.stoppedBleeding.replace('{part}', low(partName(sim, e.part))), false, '', 0, ['blood']));
  sim.bus.on('bandageDirty', (e) => record(sim, L.bandageDirty.replace('{part}', low(e.partName)), false, '', 0, ['infection']));
  sim.bus.on('treated', (e) => record(sim, (L.treated[e.how] || '').replace('{part}', low(e.partName)), false, '', 0, ['blood', 'infection']));
  sim.bus.on('ate', (e) => {
    if (e.fresh === 'rotten') record(sim, D.ateRotten.replace('{name}', low(e.name)), false, '', 0, ['sickness', 'hunger']);
    else record(sim, L[e.finished ? 'ateAll' : 'ate'].replace('{name}', low(e.name)), false, 'ate', 20, ['hunger']);
  });
  sim.bus.on('drank', (e) => {
    if (e.id === 'water' && e.source === 'creek') record(sim, D.drankCreek, false, 'creek', 20, ['sickness', 'thirst']);
    else record(sim, e.id === 'water' ? L.drankFrom.replace('{name}', low(e.name)) : L[e.finished ? 'drankAll' : 'drank'].replace('{name}', low(e.name)), false, 'drank', 20, ['thirst']);
  });
  sim.bus.on('conditionChanged', (e) => { if (e.index > e.was) record(sim, D.condition[e.index], false, '', 0, ALL); });
  sim.bus.on('woke', (e) => {
    if (e.reason === 'need') record(sim, T.sleep.woke.need[e.detail] || '', false, '', 0, NEED_TAGS[e.detail] || ALL);
    else if (e.reason === 'hurt') record(sim, T.sleep.woke.hurt, false, '', 0, ['zombies']);
    else if (e.reason === 'weak') record(sim, T.sleep.woke.weak, false, '', 0, ALL);
  });
  sim.bus.on('collapsed', () => record(sim, T.sleep.lie.floor, false, '', 0, ALL));
}

/** A body part's name. */
function partName(sim, id) {
  const p = sim.data.files.body.parts.find((x) => x.id === id);
  return p ? p.name : '';
}
