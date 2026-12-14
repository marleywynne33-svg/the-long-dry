/**
 * The torch (T; MILESTONE3.md). It works held in the off hand or clipped to the belt. While it is on,
 * the player sees 14 m into their view cone at night instead of 6, and a zombie that has the player
 * in its cone sees them from 14 m instead of 8. A full battery lasts 360 s; below 10% it flickers;
 * Batteries refill it. By day it changes nothing.
 */
import { itemDef } from '../entities/items.js';
import { rangeNow } from '../ai/senses.js';

/**
 * The torch the player could switch on (held or on the belt), or null.
 * @param {any} sim
 * @returns {any|null}
 */
export function readyTorch(sim) {
  return sim.player.inv.find((i) => (i.slot === 'off' || i.slot === 'belt') && itemDef(sim.data, i.id).charge) || null;
}

/**
 * The lit torch, or null.
 * @param {any} sim
 * @returns {any|null}
 */
export function litTorch(sim) {
  const t = readyTorch(sim);
  return t && t.lit && t.charge > 0 && !sim.player.dead ? t : null;
}

/**
 * How far the player sees into their view cone now (day, dusk, night; the torch at night).
 * @param {any} sim
 * @returns {number}
 */
export function playerSightRange(sim) {
  const s = sim.data.files.player.sight;
  const r = rangeNow(sim, s.dayRange, s.nightRange);
  // Tiredness shortens how far you see (player.mods.view).
  const view = sim.player.mods ? sim.player.mods.view : 1;
  return (litTorch(sim) ? Math.max(r, sim.data.files.gear.torch.viewRange) : r) * view;
}

/**
 * How far zombies see the player along their cones now: the torch gives you away from further.
 * @param {any} sim
 * @returns {number}
 */
export function zombieSightRange(sim) {
  const s = sim.data.files.zombies.sight;
  const r = rangeNow(sim, s.dayRange, s.nightRange);
  return litTorch(sim) ? Math.max(r, sim.data.files.gear.torch.seenRange) : r;
}

/**
 * Switch the torch on or off (T). Says why not if it cannot.
 * @param {any} sim
 * @returns {boolean} true if it changed
 */
export function toggleTorch(sim) {
  const t = readyTorch(sim), W = sim.data.files.text.inventory.why;
  if (!t) {
    const any = sim.player.inv.find((i) => itemDef(sim.data, i.id).charge);
    sim.bus.emit('message', { text: any ? W.holdTorch : W.noTorch, tone: 'info' });
    return false;
  }
  if (!t.lit && !(t.charge > 0)) { sim.bus.emit('message', { text: W.flat, tone: 'info' }); return false; }
  t.lit = !t.lit;
  sim.bus.emit('torchToggled', { on: t.lit, x: sim.player.x, y: sim.player.y });
  return true;
}

/**
 * Run the battery down while the torch is on; it goes out when flat.
 * @param {any} sim
 * @param {number} dt
 * @returns {void}
 */
export function stepTorch(sim, dt) {
  for (const t of sim.player.inv) {
    if (!t.lit) continue;
    if (t.slot !== 'off' && t.slot !== 'belt') { t.lit = false; continue; }
    t.charge = Math.max(0, t.charge - dt);
    if (t.charge <= 0) {
      t.lit = false;
      sim.bus.emit('torchToggled', { on: false, x: sim.player.x, y: sim.player.y });
      sim.bus.emit('message', { text: sim.data.files.text.inventory.torchDied, tone: 'warn' });
    }
  }
}

/**
 * How bright the torch is this moment, 0..1: steady, or flickering when the battery is low.
 * @param {any} sim
 * @param {number} time seconds (for the flicker)
 * @returns {number}
 */
export function torchBrightness(sim, time) {
  const t = litTorch(sim);
  if (!t) return 0;
  const frac = t.charge / itemDef(sim.data, t.id).charge;
  if (frac >= sim.data.files.gear.torch.flickerBelow) return 1;
  // A failing torch: mostly dim, with drops close to nothing now and then.
  const a = Math.sin(time * 23.1) + Math.sin(time * 7.7 + 1.3) + Math.sin(time * 41.3 + 0.4);
  return a < -1.2 ? 0.15 : 0.55 + 0.15 * Math.sin(time * 13);
}
