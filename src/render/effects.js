/**
 * Ground effects and screen effects drawn round the depth-sorted pass:
 *   - the ground outside the player's view, dimmed a little (walls cast view shadows);
 *   - weapons lying on the ground, small blood marks where blows landed;
 *   - a red ring under a zombie winding up an attack; faint ripples where unseen zombies made a sound;
 *   - the darkened screen edge at low health, and the fade to black after death.
 */
import { playerSightRange } from '../systems/torch.js';
import { IconBank, iconVariant } from './icons.js';
import { itemDef } from '../entities/items.js';
import { firstCrossing } from '../world/lineofsight.js';
import { hashFloat } from '../core/random.js';
import { rgba } from './color.js';

const HW = 32, HH = 16, ZP = 32;

/**
 * Remember a blow for its impact lines (a white burst at the point of contact for a moment).
 * @param {any} fx
 * @param {any} e hit event
 * @param {number} now renderer time
 * @returns {void}
 */
export function addImpact(fx, e, now) {
  if (e.kind === 'shove') return;
  fx.impacts.push({ x: e.x - (e.dx || 0) * 0.2, y: e.y - (e.dy || 0) * 0.2, t: now, head: e.head });
  if (fx.impacts.length > 12) fx.impacts.shift();
}

/**
 * The pale arc of a swing in front of the player while it strikes, and white lines where blows land.
 * @param {CanvasRenderingContext2D} ctx context in world px
 * @param {any} fx
 * @param {any} sim
 * @param {number} now renderer time
 * @param {{x:number, y:number, facing:number}} pv the player's view
 * @returns {void}
 */
export function drawStrikes(ctx, fx, sim, now, pv) {
  const a = sim.player.action;
  if (a && a.kind !== 'stomp' && a.t >= a.windup && a.t < a.windup + a.active + a.recover * 0.35) {
    const at = sim.data.files.combat.attacks[a.kind], half = (at.arc * Math.PI) / 360;
    const k = 1 - Math.min(1, (a.t - a.windup) / (a.active + a.recover * 0.35));
    ctx.fillStyle = rgba('#f3dfb4', 0.32 * k);
    ctx.beginPath();
    const z = 0.95, r0 = 0.35, r1 = at.reach;
    for (let i = 0; i <= 12; i++) {
      const ang = pv.facing - half + (2 * half * i) / 12;
      const x = pv.x + Math.cos(ang) * r1, y = pv.y + Math.sin(ang) * r1;
      if (i === 0) ctx.moveTo((x - y) * HW, (x + y) * HH - z * ZP); else ctx.lineTo((x - y) * HW, (x + y) * HH - z * ZP);
    }
    for (let i = 12; i >= 0; i--) {
      const ang = pv.facing - half + (2 * half * i) / 12;
      const x = pv.x + Math.cos(ang) * r0, y = pv.y + Math.sin(ang) * r0;
      ctx.lineTo((x - y) * HW, (x + y) * HH - z * ZP);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.lineCap = 'round';
  for (const m of fx.impacts) {
    const age = now - m.t;
    if (age > 0.16) continue;
    const k = age / 0.16, u = (m.x - m.y) * HW, v = (m.x + m.y) * HH - 1.25 * ZP;
    ctx.strokeStyle = rgba('#fff8e0', 0.95 * (1 - k));
    ctx.lineWidth = m.head ? 2.6 : 2;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.3;
      const r0 = 5 + 6 * k, r1 = r0 + (m.head ? 11 : 8);
      ctx.moveTo(u + Math.cos(ang) * r0, v + Math.sin(ang) * r0);
      ctx.lineTo(u + Math.cos(ang) * r1, v + Math.sin(ang) * r1);
    }
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

/**
 * Remember where blows land, for blood marks (oldest dropped past the limit).
 * @param {any} fx effects state
 * @param {any} e hit event
 * @param {number} limit
 * @returns {void}
 */
export function addBloodMark(fx, e, limit) {
  if (e.kind === 'shove') return;
  const n = fx.marks.length;
  const j = fx.count++;
  const r = (0.07 + hashFloat(j, 3, 11) * 0.09) * (e.head ? 1.4 : 1);
  const m = { x: e.x + (e.dx || 0) * 0.35 + (hashFloat(j, 1, 11) - 0.5) * 0.3, y: e.y + (e.dy || 0) * 0.35 + (hashFloat(j, 2, 11) - 0.5) * 0.3, r, rot: hashFloat(j, 4, 11) * 3 };
  if (n < limit) fx.marks.push(m); else fx.marks[j % limit] = m;
}

/**
 * Draw blood marks and loose weapons flat on the ground (context in world px).
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} fx
 * @param {any} sim
 * @param {any} rc
 * @returns {void}
 */
export function drawGround(ctx, fx, sim, rc) {
  ctx.fillStyle = 'rgba(110, 24, 20, 0.55)';
  for (const m of fx.marks) {
    const u = (m.x - m.y) * HW, v = (m.x + m.y) * HH;
    ctx.beginPath();
    ctx.ellipse(u, v, m.r * HW * 1.4, m.r * HH * 1.4, m.rot * 0.2, 0, Math.PI * 2);
    ctx.ellipse(u + m.r * 20, v + 2, m.r * HW * 0.6, m.r * HH * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const W = sim.data.files.combat.weapons;
  for (const c of sim.floor.values()) {
    // Things upstairs are drawn with the upper floor (render/floordraw.js upperItemDrawables).
    if (c.z) continue;
    for (const it of c.items) {
      const w = it.type ? W[it.type] : null;
      if (w) drawWeaponOnGround(ctx, it, w, rc);
      else drawItemOnGround(ctx, sim, it, rc);
      if (sim.focus && sim.focus.item === it) {
        ctx.strokeStyle = 'rgba(255, 236, 170, 0.8)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse((it.x - it.y) * HW, (it.x + it.y) * HH, 22, 11, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
}

/**
 * A weapon lying flat: an outlined stick with its grip.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} it
 * @param {any} w weapon data
 * @param {any} rc
 * @returns {void}
 */
export function drawWeaponOnGround(ctx, it, w, rc) {
  const dx = Math.cos(it.rot) * w.length / 2, dy = Math.sin(it.rot) * w.length / 2;
  const ax = it.x - dx, ay = it.y - dy, bx = it.x + dx, by = it.y + dy;
  const au = (ax - ay) * HW, av = (ax + ay) * HH - 0.04 * ZP, bu = (bx - by) * HW, bv = (bx + by) * HH - 0.04 * ZP;
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? w.colour : rc.outline;
    ctx.lineWidth = (it.type === 'bat' ? 5 : 3.6) + (pass ? 0 : rc.lw * 2);
    ctx.beginPath(); ctx.moveTo(au, av); ctx.lineTo(bu, bv); ctx.stroke();
  }
  ctx.strokeStyle = w.grip; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(au, av); ctx.lineTo(au + (bu - au) * 0.3, av + (bv - av) * 0.3); ctx.stroke();
  if (w.head) {
    ctx.fillStyle = w.head.colour; ctx.strokeStyle = rc.outline; ctx.lineWidth = rc.lw;
    ctx.beginPath(); ctx.ellipse(bu, bv, 4.5, 3, Math.atan2(bv - av, bu - au), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

let groundIcons = null;
/**
 * Anything else lying on the ground: its icon, lying back a little, with a soft shadow.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} sim
 * @param {any} it
 * @param {any} rc
 * @returns {void}
 */
export function drawItemOnGround(ctx, sim, it, rc) {
  if (!groundIcons) groundIcons = new IconBank(sim.data.files.render.spriteOverrides);
  const u = (it.x - it.y) * HW, v = (it.x + it.y) * HH;
  const d = itemDef(sim.data, it.id), size = d.weight >= 3 ? 30 : d.weight >= 1 ? 25 : 20;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(u, v + 1, size * 0.42, size * 0.18, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(u, v); ctx.transform(1, 0, -0.25, 0.62, 0, 0);
  ctx.drawImage(groundIcons.canvas(it.id, 64, iconVariant(d, it)), -size / 2, -size * 0.92, size, size);
  ctx.restore();
  void rc;
}

/**
 * Red rings under zombies winding up an attack, and ripples where unseen ones made a sound.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} sim
 * @param {Map<number, any>} drawables zombie drawables by id
 * @returns {void}
 */
export function drawWarnings(ctx, sim, drawables) {
  const zd = sim.data.files.zombies;
  ctx.lineWidth = 2.4;
  for (const z of sim.zombies) {
    if (z.state !== 'attack' || z.attackPhase !== 'windup') continue;
    const d = drawables.get(z.id);
    if (!d || d.vis < 0.05) continue;
    const k = Math.min(1, z.attackT / zd.attack.windup);
    const u = (d.view.x - d.view.y) * HW, v = (d.view.x + d.view.y) * HH;
    ctx.strokeStyle = rgba('#d1432f', (0.45 + 0.5 * k) * d.vis);
    ctx.beginPath(); ctx.ellipse(u, v, 19 + 4 * (1 - k), 9.5 + 2 * (1 - k), 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.lineWidth = 1.2;
  for (const r of sim.ripples) {
    const age = sim.time - r.t;
    if (age > 1.2) continue;
    const k = age / 1.2;
    const u = (r.x - r.y) * HW, v = (r.x + r.y) * HH;
    ctx.strokeStyle = rgba('#efe6cf', 0.35 * (1 - k));
    ctx.beginPath(); ctx.ellipse(u, v, 12 + 40 * k, 6 + 20 * k, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

/**
 * Dim the ground outside the player's view: a cone toward the mouse, cut short by walls and closed
 * doors (and the tank and tree trunks), plus 2 m all round.
 * @param {CanvasRenderingContext2D} ctx context in world px
 * @param {any} sim
 * @param {number} px interpolated player position
 * @param {number} py
 * @param {number} facing
 * @param {Float64Array|number[]} view [u0,v0,u1,v1] world px on screen
 * @param {number} [h] your height in metres (upstairs the view is a storey up)
 * @returns {void}
 */
export function dimOutsideView(ctx, sim, px, py, facing, view, h = 0) {
  const s = sim.data.files.player.sight;
  if (sim.player.dead || s.dimAlpha <= 0) return;
  const range = playerSightRange(sim);
  const half = (s.fovDeg * Math.PI) / 360, n = s.rays, w = sim.world, B = w.sightBlockers;
  // Milestone 6B: the view is worked out on your floor and drawn at its height.
  const lv = sim.player.z || 0, HP = h * 32;
  ctx.beginPath();
  ctx.rect(view[0], view[1], view[2] - view[0], view[3] - view[1]);
  // The view polygon: rays across the cone, each stopped at the first thing blocking sight.
  for (let i = 0; i <= n; i++) {
    const a = facing - half + (2 * half * i) / n;
    const ex = px + Math.cos(a) * range, ey = py + Math.sin(a) * range;
    let k = firstCrossing(w, px, py, ex, ey, 'sight', lv);
    if (B && !lv) k = Math.min(k, rayCircles(px, py, ex - px, ey - py, B));
    const d = Math.max(k * range, s.aroundRange);
    const x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
    if (i === 0) ctx.moveTo((x - y) * HW, (x + y) * HH - HP); else ctx.lineTo((x - y) * HW, (x + y) * HH - HP);
  }
  // Round the back through the 2 m awareness circle.
  for (let i = 1; i < 24; i++) {
    const a = facing + half + ((Math.PI * 2 - 2 * half) * i) / 24;
    const x = px + Math.cos(a) * s.aroundRange, y = py + Math.sin(a) * s.aroundRange;
    ctx.lineTo((x - y) * HW, (x + y) * HH - HP);
  }
  ctx.closePath();
  ctx.fillStyle = rgba('#000000', s.dimAlpha);
  ctx.fill('evenodd');
}

function rayCircles(x0, y0, dx, dy, B) {
  let best = 1;
  const a = dx * dx + dy * dy;
  for (let i = 0; i < B.length; i += 3) {
    const fx = x0 - B[i], fy = y0 - B[i + 1], r = B[i + 2];
    const b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t > 0 && t < best) best = t;
  }
  return best;
}

/**
 * Screen-space overlays: the darkened edge at low health and the fade after death.
 * @param {CanvasRenderingContext2D} ctx context in device px (identity transform)
 * @param {any} fx effects state (caches the gradient)
 * @param {number} W canvas width
 * @param {number} H canvas height
 * @param {number} low 0..1 how strongly to darken the edge
 * @param {number} fade 0..1 black over everything
 * @returns {void}
 */
export function drawScreenOverlays(ctx, fx, W, H, low, fade) {
  if (low > 0.01) {
    if (!fx.vignette || fx.vw !== W || fx.vh !== H) {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.62);
      g.addColorStop(0, 'rgba(40, 6, 4, 0)');
      g.addColorStop(1, 'rgba(40, 6, 4, 0.75)');
      fx.vignette = g; fx.vw = W; fx.vh = H;
    }
    ctx.globalAlpha = low;
    ctx.fillStyle = fx.vignette;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  if (fade > 0.001) {
    // Not quite to black: the world stays faintly visible behind the death screen.
    ctx.fillStyle = rgba('#000000', Math.min(1, fade) * fx.fadeMax);
    ctx.fillRect(0, 0, W, H);
  }
}
