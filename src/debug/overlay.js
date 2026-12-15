/**
 * Debug overlay drawn over the game in world px: tile grid, chunk borders, rooms, collision shapes (walls, frames,
 * door leaves, furniture, props, the player), depth-sort boxes and draw order, door states.
 * Only reads state.
 */
import { FEATURE, edgeIndexN, edgeIndexW } from '../world/world.js';
import { SHAPE_RECT } from '../world/colliders.js';
import { drawZombieDebug } from './zoverlay.js';
import { drawLootLabels } from './itemtools.js';
import { activeWindow } from '../ai/lod.js';

const HW = 32, HH = 16, ZP = 32;

function P(ctx, x, y, z, first) {
  const u = (x - y) * HW, v = (x + y) * HH - z * ZP;
  if (first) ctx.moveTo(u, v); else ctx.lineTo(u, v);
}

function rect(ctx, x0, y0, x1, y1) {
  P(ctx, x0, y0, 0, true); P(ctx, x1, y0, 0); P(ctx, x1, y1, 0); P(ctx, x0, y1, 0);
  ctx.closePath();
}

/**
 * Make an overlay function for the renderer.
 * @param {any} flags live toggles: grid, chunks, rooms, collision, boxes, order, doors, and the zombie
 *   layers sight, detection, states, paths, noise (src/debug/zoverlay.js)
 * @returns {(ctx: CanvasRenderingContext2D, renderer: any, info: any) => void}
 */
export function makeOverlay(flags) {
  return (ctx, renderer, info) => {
    const sim = renderer.sim, w = sim.world, L = w.levels[0];
    const px = info.px, py = info.py, R = 12;
    const x0 = Math.max(0, Math.floor(px - R)), x1 = Math.min(w.width, Math.ceil(px + R));
    const y0 = Math.max(0, Math.floor(py - R)), y1 = Math.min(w.height, Math.ceil(py + R));
    ctx.lineWidth = 1 / Math.max(0.5, renderer.camera.zoom);
    if (flags.grid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      for (let y = y0; y <= y1; y++) { P(ctx, x0, y, 0, true); P(ctx, x1, y, 0); }
      for (let x = x0; x <= x1; x++) { P(ctx, x, y0, 0, true); P(ctx, x, y1, 0); }
      ctx.stroke();
    }
    if (flags.chunks) {
      const C = renderer.cfg.chunkTiles;
      ctx.strokeStyle = 'rgba(255,160,40,0.8)';
      ctx.beginPath();
      for (let y = Math.ceil(y0 / C) * C; y <= y1; y += C) { P(ctx, x0, y, 0, true); P(ctx, x1, y, 0); }
      for (let x = Math.ceil(x0 / C) * C; x <= x1; x += C) { P(ctx, x, y0, 0, true); P(ctx, x, y1, 0); }
      ctx.stroke();
    }
    if (flags.chunks) {
      // The world's 32 m chunks, and the 5 x 5 round you that are simulated in full (green); zombies outside are dormant.
      const S = w.chunkSize, [wx0, wy0, wx1, wy1] = activeWindow(sim), cx0 = Math.max(0, wx0), cy0 = Math.max(0, wy0), cx1 = Math.min(w.width, wx1), cy1 = Math.min(w.height, wy1);
      ctx.fillStyle = 'rgba(80,220,120,0.07)';
      ctx.beginPath(); rect(ctx, cx0, cy0, cx1, cy1); ctx.fill();
      ctx.strokeStyle = 'rgba(80,220,120,0.95)'; ctx.lineWidth = 3 / Math.max(0.5, renderer.camera.zoom);
      ctx.beginPath(); rect(ctx, cx0, cy0, cx1, cy1); ctx.stroke();
      ctx.strokeStyle = 'rgba(90,200,255,0.9)'; ctx.lineWidth = 1.5 / Math.max(0.5, renderer.camera.zoom);
      ctx.beginPath();
      for (let y = Math.max(0, Math.ceil((py - 40) / S)) * S; y <= Math.min(w.height, py + 40); y += S) { P(ctx, Math.max(0, px - 40), y, 0, true); P(ctx, Math.min(w.width, px + 40), y, 0); }
      for (let x = Math.max(0, Math.ceil((px - 40) / S)) * S; x <= Math.min(w.width, px + 40); x += S) { P(ctx, x, Math.max(0, py - 40), 0, true); P(ctx, x, Math.min(w.height, py + 40), 0); }
      ctx.stroke();
      ctx.lineWidth = 1 / Math.max(0.5, renderer.camera.zoom);
    }
    if (flags.rooms) {
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      for (const r of w.rooms) {
        for (const [rx, ry, rw, rh] of r.rects) {
          const cx = rx + rw / 2, cy = ry + rh / 2;
          if (cx < x0 - 4 || cx > x1 + 4 || cy < y0 - 4 || cy > y1 + 4) continue;
          ctx.strokeStyle = 'rgba(120,220,255,0.7)';
          ctx.beginPath(); rect(ctx, rx + 0.05, ry + 0.05, rx + rw - 0.05, ry + rh - 0.05); ctx.stroke();
          const u = (cx - cy) * HW, v = (cx + cy) * HH;
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          const label = r.name + (r.lit ? ' (power)' : '');
          ctx.fillRect(u - label.length * 3.2, v - 10, label.length * 6.4, 14);
          ctx.fillStyle = '#bfefff';
          ctx.fillText(label, u, v);
        }
      }
    }
    if (flags.collision) {
      ctx.strokeStyle = 'rgba(255,60,60,0.9)';
      ctx.fillStyle = 'rgba(255,60,60,0.18)';
      ctx.beginPath();
      const f = w.edgeConfig.frame;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          for (const side of ['N', 'W']) {
            if ((side === 'N' && (x >= w.width)) || (side === 'W' && y >= w.height)) continue;
            const i = side === 'N' ? edgeIndexN(w, x, y) : edgeIndexW(w, x, y);
            const type = side === 'N' ? L.edgeN[i] : L.edgeW[i];
            if (!type || !w.wallTypes[type].blocksMove) continue;
            const feat = side === 'N' ? L.featN[i] : L.featW[i];
            const t = w.wallTypes[type].thickness / 2;
            const doorIdx = side === 'N' ? L.doorN[i] : L.doorW[i];
            const door = doorIdx ? w.doors[doorIdx - 1] : null;
            const full = feat === FEATURE.none || feat === FEATURE.window || (door && !door.open);
            const seg = (a, b) => (side === 'N' ? rect(ctx, a, y - t, b, y + t) : rect(ctx, x - t, a, x + t, b));
            const a0 = side === 'N' ? x : y;
            if (full) seg(a0 - t, a0 + 1 + t);
            else { seg(a0 - t, a0 + f); seg(a0 + 1 - f, a0 + 1 + t); }
            if (door && door.open && door.leafRect) { const r = door.leafRect; rect(ctx, r[0], r[1], r[2], r[3]); }
          }
        }
      }
      const ix = w.colliders;
      for (let i = 0; i < ix.count; i++) {
        const d = ix.data;
        if (ix.kind[i] === SHAPE_RECT) {
          if (d[i * 4 + 2] < x0 || d[i * 4] > x1 || d[i * 4 + 3] < y0 || d[i * 4 + 1] > y1) continue;
          rect(ctx, d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]);
        } else {
          const cx = d[i * 4], cy = d[i * 4 + 1], r = d[i * 4 + 2];
          if (cx < x0 - 2 || cx > x1 + 2 || cy < y0 - 2 || cy > y1 + 2) continue;
          for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2; P(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0, k === 0); }
          ctx.closePath();
        }
      }
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#4dff7a';
      ctx.beginPath();
      for (let k = 0; k <= 20; k++) { const a = (k / 20) * Math.PI * 2; P(ctx, px + Math.cos(a) * sim.player.r, py + Math.sin(a) * sim.player.r, 0, k === 0); }
      ctx.stroke();
    }
    if (flags.boxes || flags.order) {
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      for (let k = 0; k < info.order.length; k++) {
        const d = info.vis[info.order[k]], b = d.box;
        if (flags.boxes) {
          ctx.strokeStyle = d.kind === 'player' ? '#4dff7a' : d.kind === 'wall' ? 'rgba(80,180,255,0.7)' : 'rgba(255,220,80,0.7)';
          ctx.beginPath();
          rect(ctx, b[0], b[1], b[3], b[4]);
          P(ctx, b[3], b[4], 0, true); P(ctx, b[3], b[4], b[5]);
          P(ctx, b[0], b[1], b[5], true); P(ctx, b[3], b[1], b[5]); P(ctx, b[3], b[4], b[5]); P(ctx, b[0], b[4], b[5]); ctx.closePath();
          ctx.stroke();
        }
        if (flags.order) {
          const cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2;
          ctx.fillStyle = '#fff';
          ctx.fillText(String(k), (cx - cy) * HW, (cx + cy) * HH - b[5] * ZP);
        }
      }
    }
    if (flags.doors) {
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      for (const d of w.doors) {
        const cx = d.side === 'N' ? d.x + 0.5 : d.x, cy = d.side === 'N' ? d.y : d.y + 0.5;
        if (Math.abs(cx - px) > R || Math.abs(cy - py) > R) continue;
        const label = (d.broken ? 'broken' : (d.open ? 'open' : 'shut') + ' ' + d.hp) + (sim.focus && sim.focus.door === d ? ' ◆' : '');
        const u = (cx - cy) * HW, v = (cx + cy) * HH - 2.4 * ZP;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(u - 26, v - 9, 52, 12);
        ctx.fillStyle = d.open ? '#8fe08f' : '#ffb070';
        ctx.fillText(label, u, v);
      }
    }
    drawZombieDebug(ctx, renderer, flags);
    if (flags.loot) drawLootLabels(ctx, sim, px, py, renderer.camera.zoom);
  };
}
