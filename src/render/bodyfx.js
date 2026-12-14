/**
 * What the body shows on screen (MILESTONE4.md, reference 15): drops of blood left on the ground
 * behind you while a wound bleeds (more often the harder it bleeds), and the view dimming as you
 * lose blood (and the dark wash while you sleep). Reads the simulation only; the drops are placed with a stateless hash, not the RNG.
 */
import { bleedRate } from '../systems/wounds.js';
import { hashFloat } from '../core/random.js';

const HW = 32, HH = 16, LIMIT = 80;

/**
 * Leave a drop of blood under the player now and then while bleeding.
 * @param {any} fx renderer effects state
 * @param {any} sim
 * @returns {void}
 */
export function dripBlood(fx, sim) {
  const p = sim.player;
  if (p.dead || !p.wounds || !p.wounds.length) return;
  let rate = 0;
  for (const w of p.wounds) rate += bleedRate(sim, w);
  if (rate <= 0) return;
  // About one drop every 6/rate simulation seconds: a torn arm (10 an hour) drips twice in a second or so.
  const every = Math.max(0.35, 6 / rate);
  if (sim.time - (fx.lastDrip ?? -1e9) < every) return;
  fx.lastDrip = sim.time;
  const j = fx.dripCount = (fx.dripCount || 0) + 1;
  const d = { x: p.x + (hashFloat(j, 1, 29) - 0.5) * 0.35, y: p.y + (hashFloat(j, 2, 29) - 0.5) * 0.35, r: 0.025 + hashFloat(j, 3, 29) * 0.03 };
  if (!fx.drips) fx.drips = [];
  if (fx.drips.length < LIMIT) fx.drips.push(d); else fx.drips[j % LIMIT] = d;
}

/**
 * Draw the drops flat on the ground (context in world px).
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} fx
 * @returns {void}
 */
export function drawDrips(ctx, fx) {
  if (!fx.drips || !fx.drips.length) return;
  ctx.fillStyle = 'rgba(120, 18, 14, 0.8)';
  ctx.beginPath();
  for (const d of fx.drips) {
    const u = (d.x - d.y) * HW, v = (d.x + d.y) * HH;
    ctx.moveTo(u + d.r * HW * 2, v);
    ctx.ellipse(u, v, d.r * HW * 2, d.r * HH * 2, 0, 0, Math.PI * 2);
  }
  ctx.fill();
}

/**
 * Dim the whole view: a dark blue wash while you sleep (reference 16), and darker as blood runs
 * low (player.mods.dim, 0 above half blood).
 * @param {CanvasRenderingContext2D} ctx screen space
 * @param {any} sim
 * @param {number} W
 * @param {number} H
 * @returns {void}
 */
export function drawBodyDim(ctx, sim, W, H) {
  const p = sim.player, m = p.mods;
  if (p.dead) return;
  if (p.sleep) {
    ctx.fillStyle = 'rgba(12, 18, 38, 0.45)';
    ctx.fillRect(0, 0, W, H);
  }
  if (!m || !(m.dim > 0.005)) return;
  ctx.fillStyle = 'rgba(8, 6, 6, ' + Math.min(0.6, m.dim).toFixed(3) + ')';
  ctx.fillRect(0, 0, W, H);
}
