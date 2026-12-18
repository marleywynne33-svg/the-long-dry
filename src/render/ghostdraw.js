/**
 * The ghost shown while you place a structure (Milestone 6): a translucent version of it at the spot the mouse points to, green when it can
 * go there and red when it cannot. A wall or fence is a slab along its edge; anything else is its footprint and a box of about its height.
 */
const HW = 32, HH = 16, ZP = 32;
const HEIGHTS = { fence: 1.2, wall: 2.4, door: 2.1, crate: 0.7, bed: 0.55, collector: 1.0, campfire: 0.25 };

function P(ctx, x, y, z, first) {
  const u = (x - y) * HW, v = (x + y) * HH - z * ZP;
  if (first) ctx.moveTo(u, v); else ctx.lineTo(u, v);
}

/**
 * Draw the ghost.
 * @param {CanvasRenderingContext2D} ctx world px, camera transform applied
 * @param {{id:string, kind:string, spot:any, size:number[], ok:boolean}} g
 * @returns {void}
 */
export function drawGhost(ctx, g) {
  const col = g.ok ? '90, 210, 100' : '225, 80, 65', h = HEIGHTS[g.id] || 1;
  const s = g.spot;
  let x0, y0, x1, y1, t = 0.05;
  if (g.kind === 'edge' || g.kind === 'door') {
    if (s.side === 'N') { x0 = s.x; x1 = s.x + 1; y0 = s.y - t; y1 = s.y + t; } else { x0 = s.x - t; x1 = s.x + t; y0 = s.y; y1 = s.y + 1; }
  } else { x0 = s.x + 0.04; y0 = s.y + 0.04; x1 = s.x + g.size[0] - 0.04; y1 = s.y + g.size[1] - 0.04; }
  ctx.save();
  ctx.lineJoin = 'round';
  // The ground it covers.
  ctx.fillStyle = `rgba(${col}, 0.28)`;
  ctx.beginPath(); P(ctx, x0, y0, 0, true); P(ctx, x1, y0, 0, false); P(ctx, x1, y1, 0, false); P(ctx, x0, y1, 0, false); ctx.closePath(); ctx.fill();
  // Its two faces toward the camera and its top.
  ctx.fillStyle = `rgba(${col}, 0.38)`;
  ctx.beginPath(); P(ctx, x0, y1, 0, true); P(ctx, x1, y1, 0, false); P(ctx, x1, y1, h, false); P(ctx, x0, y1, h, false); ctx.closePath(); ctx.fill();
  ctx.fillStyle = `rgba(${col}, 0.3)`;
  ctx.beginPath(); P(ctx, x1, y0, 0, true); P(ctx, x1, y1, 0, false); P(ctx, x1, y1, h, false); P(ctx, x1, y0, h, false); ctx.closePath(); ctx.fill();
  ctx.fillStyle = `rgba(${col}, 0.5)`;
  ctx.beginPath(); P(ctx, x0, y0, h, true); P(ctx, x1, y0, h, false); P(ctx, x1, y1, h, false); P(ctx, x0, y1, h, false); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = `rgba(${col}, 0.95)`; ctx.lineWidth = 1.6;
  ctx.beginPath(); P(ctx, x0, y0, h, true); P(ctx, x1, y0, h, false); P(ctx, x1, y1, h, false); P(ctx, x0, y1, h, false); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); P(ctx, x0, y0, 0, true); P(ctx, x1, y0, 0, false); P(ctx, x1, y1, 0, false); P(ctx, x0, y1, 0, false); ctx.closePath(); ctx.stroke();
  ctx.restore();
}
