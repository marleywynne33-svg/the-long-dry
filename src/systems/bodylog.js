/**
 * Log lines about the body (data/text.json inventory.log): wounds, clothing that took a hit,
 * bleeding that stops, bandages that need changing, first aid and healing. Illness is never named:
 * getting better is only "You feel better."
 */

/**
 * Subscribe the body's log lines.
 * @param {any} sim
 * @returns {void}
 */
export function attachBodyLog(sim) {
  const L = sim.data.files.text.inventory.log;
  const say = (text, tone = 'info') => { if (text) sim.bus.emit('message', { text, tone }); };
  const low = (s) => (s || '').toLowerCase();
  let wasBleeding = false;
  sim.bus.on('wounded', (e) => {
    say((L.wounded[e.type] || '').replace('{part}', low(e.partName)), 'danger');
    // Reference 15: a new wound that bleeds says so once (not again while you are still bleeding).
    const bleeds = sim.data.files.body.wounds[e.type].bleed > 0;
    if (bleeds && !wasBleeding) say(L.bleeding, 'warn');
    wasBleeding = wasBleeding || bleeds;
  });
  sim.bus.on('woundStopped', () => { wasBleeding = (sim.player.wounds || []).some((w) => w.bleedLeft > 0 && !w.stitched && !w.strips); });
  sim.bus.on('clothingBlocked', (e) => say(L.blocked.replace('{item}', low(e.name))));
  sim.bus.on('clothingWornThrough', (e) => say(L.wornThrough.replace('{item}', low(e.name)), 'warn'));
  sim.bus.on('woundStopped', (e) => say(L.stoppedBleeding.replace('{part}', low(partName(sim, e.part)))));
  sim.bus.on('bandageDirty', (e) => say(L.bandageDirty.replace('{part}', low(e.partName)), 'warn'));
  sim.bus.on('woundHealed', (e) => say(L.healed.replace('{type}', low(e.name)).replace('{part}', low(e.partName))));
  sim.bus.on('treated', (e) => {
    say((L.treated[e.how] || '').replace('{part}', low(e.partName)));
    wasBleeding = (sim.player.wounds || []).some((w) => w.bleedLeft > 0 && !w.stitched && !w.strips && !w.bandage);
  });
  sim.bus.on('tore', (e) => say(L.tore.replace('{name}', low(e.name)).replace('{n}', String(e.rags))));
  sim.bus.on('illnessCured', () => say(L.betterNow));
}

/** A body part's name. */
function partName(sim, id) {
  const p = sim.data.files.body.parts.find((x) => x.id === id);
  return p ? p.name : '';
}
