/**
 * Log lines about the body (data/text.json inventory.log and sleep): wounds, clothing that took a
 * hit, bleeding that stops, bandages that need changing, first aid, healing, falling asleep and
 * why you woke. Illness is never named:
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
  // Whether a bleeding wound has already been announced (kept on sim.flags so a save holds it).
  sim.flags = sim.flags || {};
  sim.flags.wasBleeding = !!sim.flags.wasBleeding;
  sim.bus.on('wounded', (e) => {
    say((L.wounded[e.type] || '').replace('{part}', low(e.partName)), 'danger');
    // Reference 15: a new wound that bleeds says so once (not again while you are still bleeding).
    const bleeds = sim.data.files.body.wounds[e.type].bleed > 0;
    if (bleeds && !sim.flags.wasBleeding) say(L.bleeding, 'warn');
    sim.flags.wasBleeding = sim.flags.wasBleeding || bleeds;
  });
  sim.bus.on('woundStopped', () => { sim.flags.wasBleeding = (sim.player.wounds || []).some((w) => w.bleedLeft > 0 && !w.stitched && !w.strips); });
  sim.bus.on('clothingBlocked', (e) => say(L.blocked.replace('{item}', low(e.name))));
  sim.bus.on('clothingWornThrough', (e) => say(L.wornThrough.replace('{item}', low(e.name)), 'warn'));
  sim.bus.on('woundStopped', (e) => say(L.stoppedBleeding.replace('{part}', low(partName(sim, e.part)))));
  sim.bus.on('bandageDirty', (e) => say(L.bandageDirty.replace('{part}', low(e.partName)), 'warn'));
  sim.bus.on('woundHealed', (e) => say(L.healed.replace('{type}', low(e.name)).replace('{part}', low(e.partName))));
  sim.bus.on('treated', (e) => {
    say((L.treated[e.how] || '').replace('{part}', low(e.partName)));
    sim.flags.wasBleeding = (sim.player.wounds || []).some((w) => w.bleedLeft > 0 && !w.stitched && !w.strips && !w.bandage);
  });
  sim.bus.on('tore', (e) => say(L.tore.replace('{name}', low(e.name)).replace('{n}', String(e.rags))));
  sim.bus.on('illnessCured', () => say(L.betterNow));
  sim.bus.on('pastime', (e) => say(L.pastime[e.id] || ''));
  const S = sim.data.files.text.sleep;
  sim.bus.on('fellAsleep', (e) => {
    say(S.lie[e.where], e.where === 'floor' ? 'warn' : 'info');
    if (e.quiet) say(sim.data.files.text.sleep[isNight(sim) ? 'quietNight' : 'quietDay']);
  });
  sim.bus.on('woke', (e) => {
    const line = e.reason === 'need' ? S.woke.need[e.detail] || S.woke.noise : S.woke[e.reason] || '';
    say(line.replace('{hours}', duration(S, e.hours)), e.reason === 'rested' || e.reason === 'esc' ? 'info' : 'warn');
  });
}

/** "7 hours", "an hour", "40 minutes", "a minute". */
function duration(S, hours) {
  if (hours < 0.95) {
    const m = Math.round((hours * 60) / 5) * 5;
    return m < 5 ? S.oneMinute : S.minutes.replace('{n}', String(m));
  }
  const n = Math.round(hours);
  return n === 1 ? S.oneHour : S.hours.replace('{n}', String(n));
}

/** Between 8 at night and 6 in the morning. */
function isNight(sim) {
  const h = (sim.clock.minutes / 60) % 24;
  return h >= 20 || h < 6;
}

/** A body part's name. */
function partName(sim, id) {
  const p = sim.data.files.body.parts.find((x) => x.id === id);
  return p ? p.name : '';
}
