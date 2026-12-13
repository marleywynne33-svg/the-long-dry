/**
 * Ground painting for one tile at a time: base tone, ragged blended edges and surface detail
 * (grass tufts, pebbles, floorboards, lino checks...). Used by the floor chunk cache.
 * All variation comes from stateless hashes of tile coordinates, so neighbouring chunks agree.
 */
import { hashFloat, valueNoise } from '../core/random.js';
import { shade, rgba } from './color.js';

const HW = 32, HH = 16;
const OCT = [-0.5, -0.5, 0, -0.5, 0.5, -0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, -0.5, 0.5, -0.5, 0];

/**
 * Tone colour for a tile: slow noise patches plus a little per-tile jitter.
 * @param {any} t terrain type
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @returns {string}
 */
export function tileTone(t, x, y, seed) {
  const n = valueNoise(x / 2.3, y / 2.3, seed ^ 0x7a11) * 0.75 + hashFloat(x, y, seed ^ 0x1234) * 0.25;
  const i = Math.min(t.tones.length - 1, Math.floor(n * t.tones.length * 0.999));
  return t.tones[i];
}

function P(ctx, x, y, first) {
  const u = (x - y) * HW, v = (x + y) * HH;
  if (first) ctx.moveTo(u, v); else ctx.lineTo(u, v);
}

/**
 * Add the outline of a tile to the current path: a plain diamond, or a ragged octagon pushed
 * out by `blend` metres so soft ground (dirt, creek bed) bleeds over lower layers.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} blend
 * @param {number} seed
 * @returns {void}
 */
export function tileShape(ctx, x, y, blend, seed) {
  if (blend <= 0) {
    P(ctx, x, y, true); P(ctx, x + 1, y, false); P(ctx, x + 1, y + 1, false); P(ctx, x, y + 1, false);
    ctx.closePath();
    return;
  }
  // Corners and edge midpoints, each pushed outward by a hashed amount keyed to its world position
  // so the same vertex moves the same way for every tile that shares it.
  for (let i = 0; i < 8; i++) {
    const ox = OCT[i * 2], oy = OCT[i * 2 + 1];
    const vx = x + 0.5 + ox, vy = y + 0.5 + oy;
    const k = blend * (0.35 + 0.65 * hashFloat(Math.round(vx * 2), Math.round(vy * 2), seed ^ 0x5bd1));
    const len = Math.hypot(ox, oy);
    P(ctx, vx + (ox / len) * k, vy + (oy / len) * k, i === 0);
  }
  ctx.closePath();
}

/**
 * Paint surface detail for a tile. Strokes go into the current path where possible, so callers
 * can batch: this function fills or strokes itself and leaves the path empty.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} t terrain type
 * @param {number} x
 * @param {number} y
 * @param {string} tone the tile's base colour
 * @param {number} seed
 * @returns {void}
 */
export function tileDetail(ctx, t, x, y, tone, seed) {
  const h = (i) => hashFloat(x * 7 + i, y * 13 - i, seed ^ 0x9e37);
  const dc = t.detailColor || shade(tone, -0.2);
  switch (t.detail) {
    case 'tufts': {
      ctx.strokeStyle = rgba(dc, 0.55);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      const n = 3 + Math.floor(h(0) * 3);
      for (let i = 0; i < n; i++) {
        const gx = x + 0.1 + h(i * 3 + 1) * 0.8, gy = y + 0.1 + h(i * 3 + 2) * 0.8;
        const u = (gx - gy) * HW, v = (gx + gy) * HH, s = 2.2 + h(i * 3 + 3) * 2.2;
        ctx.moveTo(u - s * 0.7, v); ctx.lineTo(u - s * 1.1, v - s);
        ctx.moveTo(u, v); ctx.lineTo(u + s * 0.1, v - s * 1.3);
        ctx.moveTo(u + s * 0.6, v); ctx.lineTo(u + s * 1.2, v - s * 0.9);
      }
      ctx.stroke();
      if (h(40) < 0.35) {
        ctx.strokeStyle = rgba(shade(tone, 0.25), 0.6);
        ctx.beginPath();
        const gx = x + 0.2 + h(41) * 0.6, gy = y + 0.2 + h(42) * 0.6;
        const u = (gx - gy) * HW, v = (gx + gy) * HH;
        ctx.moveTo(u, v); ctx.lineTo(u - 2, v - 4); ctx.moveTo(u + 2, v); ctx.lineTo(u + 3, v - 4);
        ctx.stroke();
      }
      break;
    }
    case 'pebbles': case 'gravel': case 'specks': case 'speckle': {
      const n = t.detail === 'gravel' ? 14 : t.detail === 'pebbles' ? 4 : 7;
      const r = t.detail === 'pebbles' ? 1.3 : 0.8;
      ctx.fillStyle = rgba(dc, t.detail === 'speckle' ? 0.35 : 0.6);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const gx = x + h(i * 2 + 1), gy = y + h(i * 2 + 2);
        const u = (gx - gy) * HW, v = (gx + gy) * HH;
        ctx.moveTo(u + r * 1.4, v);
        ctx.ellipse(u, v, r * 1.4 * (0.6 + h(i + 30) * 0.6), r * (0.6 + h(i + 31) * 0.6), 0, 0, Math.PI * 2);
      }
      ctx.fill();
      break;
    }
    case 'boards': {
      // Boards run along x; butt joints are staggered per board.
      ctx.strokeStyle = rgba(dc, 0.7);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let k = 0; k <= 4; k++) {
        const yy = y + k * 0.25;
        P(ctx, x, yy, true); P(ctx, x + 1, yy, false);
      }
      for (let k = 0; k < 4; k++) {
        const jx = x + ((hashFloat(Math.floor(x / 3), y * 4 + k, seed) * 3 + x) % 1);
        if (h(k + 50) < 0.5) { P(ctx, jx, y + k * 0.25, true); P(ctx, jx, y + (k + 1) * 0.25, false); }
      }
      ctx.stroke();
      break;
    }
    case 'checker': {
      ctx.fillStyle = dc;
      ctx.beginPath();
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 2; i++) {
          if ((i + j) % 2) continue;
          const ax = x + i * 0.5, ay = y + j * 0.5;
          P(ctx, ax, ay, true); P(ctx, ax + 0.5, ay, false); P(ctx, ax + 0.5, ay + 0.5, false); P(ctx, ax, ay + 0.5, false);
          ctx.closePath();
        }
      }
      ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1;
      break;
    }
    case 'smalltiles': {
      ctx.strokeStyle = dc;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let k = 0; k <= 4; k++) {
        P(ctx, x, y + k * 0.25, true); P(ctx, x + 1, y + k * 0.25, false);
        P(ctx, x + k * 0.25, y, true); P(ctx, x + k * 0.25, y + 1, false);
      }
      ctx.stroke();
      break;
    }
    case 'cracks': case 'cracked': {
      if (t.detail === 'cracks' && h(60) > 0.3) break;
      ctx.strokeStyle = rgba(dc, 0.6);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      let cx = x + h(61), cy = y + h(62);
      P(ctx, cx, cy, true);
      for (let i = 0; i < 4; i++) { cx += (h(63 + i) - 0.5) * 0.6; cy += (h(70 + i) - 0.5) * 0.6; P(ctx, cx, cy, false); }
      if (t.detail === 'cracked') { P(ctx, x + h(80), y + h(81), true); P(ctx, x + h(82), y + h(83), false); }
      ctx.stroke();
      break;
    }
    case 'ripples': {
      ctx.strokeStyle = rgba(dc, 0.7);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i < 2; i++) {
        const gx = x + h(i * 2 + 90), gy = y + h(i * 2 + 91);
        const u = (gx - gy) * HW, v = (gx + gy) * HH;
        ctx.moveTo(u - 5, v); ctx.lineTo(u + 5, v);
      }
      ctx.stroke();
      break;
    }
    default:
      break;
  }
}
