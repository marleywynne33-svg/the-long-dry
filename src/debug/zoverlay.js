/**
 * Debug overlay for Milestone 2 (roughly what reference 06 shows): zombie sight cones, detection
 * meters, state names and routes, noise circles, and the player's view cone. Only reads state.
 */
import { rangeNow } from '../ai/senses.js';
import { generators } from '../systems/generator.js';
import { centreOf } from '../systems/fire.js';

const HW = 32, HH = 16, ZP = 32;
const STATE_COLOUR = {
  idle: '#9fb0a0', wander: '#9fb0a0', investigate: '#f0c060', chase: '#ff6a4a', attack: '#ff3b2b',
  bash: '#ff9a3b', feed: '#b04040', stunned: '#c0a0ff', down: '#a080ff', dead: '#606060',
};

function pt(x, y, z = 0) { return [(x - y) * HW, (x + y) * HH - z * ZP]; }

function cone(ctx, x, y, facing, halfFov, range) {
  ctx.beginPath();
  const [u0, v0] = pt(x, y);
  ctx.moveTo(u0, v0);
  for (let i = 0; i <= 16; i++) {
    const a = facing - halfFov + (2 * halfFov * i) / 16;
    const [u, v] = pt(x + Math.cos(a) * range, y + Math.sin(a) * range);
    ctx.lineTo(u, v);
  }
  ctx.closePath();
}

/**
 * Draw the zombie debug layers that are switched on.
 * @param {CanvasRenderingContext2D} ctx context in world px
 * @param {any} renderer
 * @param {{sight?:boolean, detection?:boolean, states?:boolean, paths?:boolean, noise?:boolean}} flags
 * @returns {void}
 */
export function drawZombieDebug(ctx, renderer, flags) {
  const sim = renderer.sim, zd = sim.data.files.zombies, p = sim.player;
  const zRange = rangeNow(sim, zd.sight.dayRange, zd.sight.nightRange);
  const near = (z) => Math.abs(z.x - p.x) < 30 && Math.abs(z.y - p.y) < 30;
  ctx.lineWidth = 1.2;
  if (flags.sight) {
    const ps = sim.data.files.player.sight;
    ctx.strokeStyle = 'rgba(240, 230, 190, 0.7)';
    ctx.fillStyle = 'rgba(240, 230, 190, 0.05)';
    cone(ctx, p.x, p.y, p.facing, (ps.fovDeg * Math.PI) / 360, rangeNow(sim, ps.dayRange, ps.nightRange));
    ctx.fill(); ctx.stroke();
    for (const z of sim.zombies) {
      if (!near(z) || z.state === 'dead' || z.state === 'down') continue;
      ctx.fillStyle = z.seesPlayer ? 'rgba(255, 80, 60, 0.16)' : 'rgba(255, 120, 90, 0.07)';
      ctx.strokeStyle = 'rgba(255, 110, 80, 0.55)';
      cone(ctx, z.x, z.y, z.facing, (zd.sight.fovDeg * Math.PI) / 360, zRange);
      ctx.fill(); ctx.stroke();
    }
  }
  if (flags.paths) {
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.85)';
    ctx.setLineDash([4, 3]);
    for (const z of sim.zombies) {
      if (!near(z) || !z.path) continue;
      ctx.beginPath();
      let [u, v] = pt(z.x, z.y); ctx.moveTo(u, v);
      for (let i = z.pathIndex; i < z.path.length; i++) { [u, v] = pt(z.path[i].x, z.path[i].y); ctx.lineTo(u, v); }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  if (flags.noise) {
    // A running generator's 30 m ring stays on (reference 30), with 15 m inside it.
    for (const { f } of generators(sim)) {
      if (!f.gen.on) continue;
      const c = centreOf(f), [u, v] = pt(c.x, c.y), R = sim.data.files.utilities.generator.noise;
      ctx.strokeStyle = 'rgba(255, 150, 70, 0.85)'; ctx.setLineDash([8, 5]);
      for (const k of [1, 0.5]) { ctx.beginPath(); ctx.ellipse(u, v, R * k * HW * Math.SQRT2, R * k * HH * Math.SQRT2, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.setLineDash([]);
      const label = 'generator ' + R + ' m'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(u - label.length * 3.1, v + R * HH * Math.SQRT2 - 7, label.length * 6.2, 13);
      ctx.fillStyle = '#ffd9a8'; ctx.fillText(label, u, v + R * HH * Math.SQRT2 + 3);
    }
    for (const n of sim.noises) {
      const age = sim.time - n.t, k = Math.max(0, 1 - age / 1.5);
      if (k <= 0) continue;
      const [u, v] = pt(n.x, n.y);
      ctx.strokeStyle = n.source >= 0 ? 'rgba(255, 140, 80,' + (0.8 * k) + ')' : 'rgba(255, 245, 200,' + (0.8 * k) + ')';
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.ellipse(u, v, n.radius * HW * Math.SQRT2, n.radius * HH * Math.SQRT2, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      const label = n.kind + ' ' + n.radius + ' m';
      ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillRect(u - label.length * 3.1, v + n.radius * HH * Math.SQRT2 - 7, label.length * 6.2, 13);
      ctx.fillStyle = '#fff3d0';
      ctx.fillText(label, u, v + n.radius * HH * Math.SQRT2 + 3);
    }
  }
  if (flags.detection || flags.states) {
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    for (const z of sim.zombies) {
      if (!near(z)) continue;
      const [u, v] = pt(z.x, z.y, 2.25);
      if (flags.detection && z.state !== 'dead') {
        ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(u - 16, v - 4, 32, 6);
        ctx.fillStyle = z.detection >= zd.detection.chaseAt ? '#ff5a3a' : z.detection >= zd.detection.investigateAt ? '#f0c060' : '#d8d0a0';
        ctx.fillRect(u - 15, v - 3, 30 * z.detection, 4);
      }
      if (flags.states) {
        const label = z.state + (z.searching ? ' (search)' : '') + (z.climb ? ' (climb)' : '') + (z.seenByPlayer ? '' : ' ·hidden');
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(u - label.length * 3.2, v - 18, label.length * 6.4, 13);
        ctx.fillStyle = STATE_COLOUR[z.state] || '#fff';
        ctx.fillText(label, u, v - 8);
      }
    }
  }
}
