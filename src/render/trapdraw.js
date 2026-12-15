/**
 * Tripwires lying across the way: a thin wire a hand above the ground with a tin at each end. Drawn straight onto the ground
 * layer, so they sit under people and things standing there.
 */
const HW = 32, HH = 16, ZP = 32;

/**
 * Draw every tripwire in view.
 * @param {CanvasRenderingContext2D} ctx world px
 * @param {any} sim
 * @param {number[]|Float64Array} view [u0, v0, u1, v1] world px
 * @returns {void}
 */
export function drawTraps(ctx, sim, view) {
  const uv = (x, y, z) => [(x - y) * HW, (x + y) * HH - z * ZP];
  for (const t of sim.traps) {
    const a = uv(t.x - t.dx, t.y - t.dy, 0.16), b = uv(t.x + t.dx, t.y + t.dy, 0.16);
    if (a[0] < view[0] - 40 && b[0] < view[0] - 40) continue;
    if (a[0] > view[2] + 40 && b[0] > view[2] + 40) continue;
    ctx.strokeStyle = 'rgba(200, 205, 210, 0.9)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    for (const [x, y, col] of [[t.x - t.dx, t.y - t.dy, '#c9ced4'], [t.x + t.dx, t.y + t.dy, '#b9553b']]) {
      const base = uv(x, y, 0), top = uv(x, y, 0.2);
      ctx.fillStyle = col; ctx.strokeStyle = '#2b2620'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.rect(base[0] - 3.2, top[1], 6.4, base[1] - top[1]); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(base[0], top[1], 3.2, 1.6, 0, 0, Math.PI * 2); ctx.fillStyle = '#e7eaed'; ctx.fill(); ctx.stroke();
    }
  }
}
