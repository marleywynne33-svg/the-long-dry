/**
 * Drawing for throwing and the torch (reference 12): the dashed arc and landing ring while G is held,
 * with a dashed ring for how far the landing will be heard; lures in flight; and the shape of the
 * torch beam (cut short by walls) for the night layer.
 */
import { HALF_W as HW, HALF_H as HH, Z_PX as ZP } from './iso.js';
import { throwLanding, lureItem, projectileAt } from '../systems/throw.js';
import { itemDef } from '../entities/items.js';
import { firstCrossing } from '../world/lineofsight.js';
import { iconVariant } from './icons.js';

const SQ2 = Math.SQRT2;
const toU = (x, y) => (x - y) * HW;
const toV = (x, y, z) => (x + y) * HH - z * ZP;

/**
 * The aim while G is held: arc from the hand to where it will land, the landing ring, and a dashed
 * ring as far as the landing will be heard.
 * @param {CanvasRenderingContext2D} ctx world px
 * @param {any} sim
 * @param {{x:number, y:number}} aim ground point under the mouse
 * @param {number} px interpolated player
 * @param {number} py
 * @param {number} scale device px per world px (keeps lines thin when zoomed in)
 * @returns {void}
 */
export function drawThrowAim(ctx, sim, aim, px, py, scale) {
  const it = lureItem(sim);
  if (!it || sim.player.dead) return;
  const land = throwLanding(sim, aim.x, aim.y);
  const kind = itemDef(sim.data, it.id).throw;
  const K = sim.data.files.gear.throw.kinds[kind];
  const lw = 1.6 / Math.max(0.6, scale) * 1.4;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([6, 6]);
  // Arc: from the hand (about 1.4 m up) over to the landing spot.
  const arc = sim.data.files.gear.throw.arcHeight * land.dist;
  ctx.strokeStyle = 'rgba(244, 236, 214, 0.9)';
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const k = i / 24, x = px + (land.x - px) * k, y = py + (land.y - py) * k, z = 1.4 * (1 - k) + 4 * arc * k * (1 - k);
    if (i === 0) ctx.moveTo(toU(x, y), toV(x, y, z)); else ctx.lineTo(toU(x, y), toV(x, y, z));
  }
  ctx.stroke();
  // How far it will be heard.
  const r = K.noise;
  ctx.strokeStyle = 'rgba(244, 236, 214, 0.5)';
  ctx.beginPath(); ctx.ellipse(toU(land.x, land.y), toV(land.x, land.y, 0), r * HW * SQ2, r * HH * SQ2, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // Where it lands.
  ctx.strokeStyle = land.blocked ? 'rgba(240, 160, 120, 0.95)' : 'rgba(250, 244, 226, 0.95)';
  ctx.lineWidth = lw * 1.4;
  ctx.beginPath(); ctx.ellipse(toU(land.x, land.y), toV(land.x, land.y, 0), 0.55 * HW * SQ2, 0.55 * HH * SQ2, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

/**
 * Lures in the air, tumbling along their arcs.
 * @param {CanvasRenderingContext2D} ctx world px
 * @param {any} sim
 * @param {any} icons IconBank
 * @param {number} scale device px per world px
 * @returns {void}
 */
export function drawProjectiles(ctx, sim, icons, scale) {
  for (const pr of sim.projectiles || []) {
    const at = projectileAt(pr);
    const u = toU(at.x, at.y), v = toV(at.x, at.y, at.z);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(toU(at.x, at.y), toV(at.x, at.y, 0), 6, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(u, v);
    ctx.rotate(pr.t * 14);
    const s = 20;
    icons.draw(ctx, pr.item.id, -s / 2, -s / 2, s, s * scale, iconVariant(itemDef(sim.data, pr.item.id), pr.item));
    ctx.restore();
  }
}

/**
 * The torch beam on the ground: the view cone out to the torch's range, each ray stopped by the
 * first wall or closed door, with a brighter middle. Points are world px.
 * @param {any} sim
 * @param {number} px
 * @param {number} py
 * @param {number} facing
 * @param {number} [h] your height in metres (on the upper floor the beam lies on that floor)
 * @returns {{cone:number[], beam:number[]}}
 */
export function torchShape(sim, px, py, facing, h = 0) {
  const s = sim.data.files.player.sight, T = sim.data.files.gear.torch;
  const range = T.viewRange, w = sim.world, lv = sim.player.z || 0;
  const ray = (half, n) => {
    const pts = [toU(px, py), toV(px, py, h)];
    for (let i = 0; i <= n; i++) {
      const a = facing - half + (2 * half * i) / n;
      const ex = px + Math.cos(a) * range, ey = py + Math.sin(a) * range;
      const k = firstCrossing(w, px, py, ex, ey, 'sight', lv);
      const d = Math.max(0.5, k * range);
      const x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
      pts.push(toU(x, y), toV(x, y, h));
    }
    return pts;
  };
  return { cone: ray((s.fovDeg * Math.PI) / 360, 40), beam: ray((T.beamDeg * Math.PI) / 360, 28) };
}
