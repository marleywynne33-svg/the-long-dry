/**
 * Fire, smoke, the generator's lead and the rain (Milestone 6). Flames and exhaust are drawn over the sorted scene (they stand above
 * what is round them); the lead lies on the ground; rain is a screen-space layer. Nothing here uses Math.random: motion comes from
 * the clock and stateless hashes.
 */
import { hashFloat } from '../core/random.js';
import { campfires, centreOf } from '../systems/fire.js';
import { generators } from '../systems/generator.js';
import { stormDarkness } from '../systems/weather.js';

const HW = 32, HH = 16, ZP = 32;
const uv = (x, y, z) => [(x - y) * HW, (x + y) * HH - z * ZP];

/** One flame: a teardrop that sways, three layers deep. */
function flame(ctx, u, v, h, sway, colour, w) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(u - w, v);
  ctx.quadraticCurveTo(u - w * 1.1, v - h * 0.55, u + sway, v - h);
  ctx.quadraticCurveTo(u + w * 1.1, v - h * 0.5, u + w, v);
  ctx.quadraticCurveTo(u, v + w * 0.5, u - w, v);
  ctx.fill();
}

/**
 * Flames over every lit campfire and a little smoke over every running generator, in view.
 * @param {CanvasRenderingContext2D} ctx world px
 * @param {any} sim
 * @param {number[]|Float64Array} view [u0, v0, u1, v1]
 * @param {number} time seconds
 * @returns {void}
 */
export function drawFlames(ctx, sim, view, time) {
  for (const { f } of campfires(sim)) {
    if (!f.fire.lit) continue;
    const c = centreOf(f), [u, v] = uv(c.x, c.y, 0.3);
    if (u < view[0] - 30 || u > view[2] + 30 || v < view[1] - 50 || v > view[3] + 30) continue;
    const k = f.fire.fuel < 20 ? 0.5 + f.fire.fuel / 40 : 1;
    const s1 = Math.sin(time * 9.1 + f.id) , s2 = Math.sin(time * 13.7 + f.id * 2.3), flick = 0.9 + 0.1 * s2;
    ctx.fillStyle = 'rgba(255,150,60,0.22)';
    ctx.beginPath(); ctx.ellipse(u, v + 2, 15 * k, 7 * k, 0, 0, Math.PI * 2); ctx.fill();
    flame(ctx, u, v, 22 * k * flick, s1 * 2.2, '#d9541e', 6 * k);
    flame(ctx, u + 0.5, v, 16 * k * flick, s2 * 1.6, '#f3a43a', 4.2 * k);
    flame(ctx, u, v, 9 * k * flick, s1 * 1, '#ffe9a0', 2.4 * k);
  }
  for (const { f } of generators(sim)) {
    if (!f.gen.on) continue;
    const c = centreOf(f), [u0, v0] = uv(c.x + 0.3, c.y - 0.2, 0.8);
    if (u0 < view[0] - 30 || u0 > view[2] + 30 || v0 < view[1] - 80 || v0 > view[3] + 30) continue;
    for (let i = 0; i < 3; i++) {
      const ph = (time * 0.55 + i / 3 + f.id * 0.17) % 1;
      ctx.fillStyle = 'rgba(190,190,195,' + (0.28 * (1 - ph)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(u0 + ph * 5 + hashFloat(i, f.id, 3) * 3, v0 - ph * 28, 2 + ph * 5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/**
 * The lead from each connected generator to the building it feeds: a black cable that sags to the ground and rises to the wall.
 * @param {CanvasRenderingContext2D} ctx world px
 * @param {any} sim
 * @param {number[]|Float64Array} view
 * @returns {void}
 */
export function drawLeads(ctx, sim, view) {
  for (const { f } of generators(sim)) {
    if (f.gen.link < 0) continue;
    const b = sim.world.buildings[f.gen.link], c = centreOf(f);
    const bx = Math.max(b.x, Math.min(b.x + b.w, c.x)), by = Math.max(b.y, Math.min(b.y + b.h, c.y));
    const [u0, v0] = uv(c.x, c.y, 0.45), [u1, v1] = uv(bx, by, 1.4);
    if (Math.max(u0, u1) < view[0] - 20 || Math.min(u0, u1) > view[2] + 20 || Math.max(v0, v1) < view[1] - 20 || Math.min(v0, v1) > view[3] + 40) continue;
    const [um, vm] = uv((c.x + bx) / 2, (c.y + by) / 2, 0.02);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#17181a'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(u0, v0); ctx.quadraticCurveTo(um, vm + 6, u1, v1); ctx.stroke();
    ctx.strokeStyle = '#4a4d52'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(u0, v0 - 0.5); ctx.quadraticCurveTo(um, vm + 5.5, u1, v1 - 0.5); ctx.stroke();
  }
}

/**
 * The warm lights of the fires: [{x, y, r}] for the lighting layer.
 * @param {any} sim
 * @param {any} cfg data/utilities.json campfire
 * @param {number} time
 * @returns {{x:number, y:number, r:number}[]}
 */
export function fireLights(sim, cfg, time) {
  const out = [];
  for (const { f } of campfires(sim)) {
    if (!f.fire.lit) continue;
    const c = centreOf(f);
    out.push({ x: c.x, y: c.y, r: cfg.glow * (0.97 + 0.03 * Math.sin(time * 7 + f.id)) * (f.fire.fuel < 20 ? 0.6 + f.fire.fuel / 50 : 1) });
  }
  return out;
}

/**
 * A grey-blue gloom over the whole view while a storm builds and passes (before the night layer).
 * @param {CanvasRenderingContext2D} ctx identity transform
 * @param {any} sim
 * @param {number} W
 * @param {number} H
 * @returns {number} how strong the storm is, 0 to 1
 */
export function drawGloom(ctx, sim, W, H) {
  const d = stormDarkness(sim);
  if (d <= 0.005) return 0;
  ctx.fillStyle = 'rgba(30,38,52,' + d.toFixed(3) + ')';
  ctx.fillRect(0, 0, W, H);
  return d / sim.data.files.utilities.storm.darkness;
}

/**
 * Rain streaks across the screen, strength 0 to 1.
 * @param {CanvasRenderingContext2D} ctx identity transform
 * @param {number} strength
 * @param {number} time seconds
 * @param {number} W device px
 * @param {number} H
 * @param {number} dpr
 * @returns {void}
 */
export function drawRain(ctx, strength, time, W, H, dpr) {
  if (strength <= 0.02) return;
  const n = Math.round((W * H) / (dpr * dpr) / 3200 * strength);
  ctx.strokeStyle = 'rgba(200,215,235,' + (0.3 + 0.22 * strength).toFixed(3) + ')';
  ctx.lineWidth = Math.max(1, dpr * 1.1);
  ctx.beginPath();
  const len = 26 * dpr;
  for (let i = 0; i < n; i++) {
    const sp = (520 + hashFloat(i, 2, 11) * 260) * dpr;
    const y = ((time * sp + hashFloat(i, 3, 11) * (H + len)) % (H + len)) - len;
    const x = hashFloat(i, 1, 11) * (W + 120 * dpr) - 60 * dpr - y * 0.18;
    ctx.moveTo(x, y); ctx.lineTo(x - len * 0.18, y + len);
  }
  ctx.stroke();
}
