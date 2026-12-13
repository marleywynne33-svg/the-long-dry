/**
 * Camera: follows a world point smoothly, zooms smoothly between limits, and converts
 * between world metres, world px (iso u/v) and screen pixels. Reads state only.
 */
import { isoU, isoV, groundAt } from './iso.js';

/**
 * @typedef {Object} Camera
 * @property {number} x       focus, world metres
 * @property {number} y
 * @property {number} zoom
 * @property {number} targetZoom
 * @property {number} viewW   CSS pixels
 * @property {number} viewH
 * @property {number} dpr     device pixel ratio
 * @property {number} scale   device pixels per world px (zoom * dpr)
 * @property {number} tx      device pixel translation of world px origin
 * @property {number} ty
 * @property {any} cfg
 */

/**
 * @param {any} renderCfg data/render.json
 * @param {number} x
 * @param {number} y
 * @returns {Camera}
 */
export function createCamera(renderCfg, x, y) {
  const z = renderCfg.zoom.default;
  return { x, y, zoom: z, targetZoom: z, viewW: 1, viewH: 1, dpr: 1, scale: z, tx: 0, ty: 0, cfg: renderCfg };
}

/**
 * Clamp a zoom value to the limits in data.
 * @param {Camera} cam
 * @param {number} z
 * @returns {number}
 */
export function clampZoom(cam, z) {
  return Math.max(cam.cfg.zoom.min, Math.min(cam.cfg.zoom.max, z));
}

/**
 * Multiply the target zoom (wheel or keys).
 * @param {Camera} cam
 * @param {number} factor
 * @returns {void}
 */
export function zoomBy(cam, factor) {
  cam.targetZoom = clampZoom(cam, cam.targetZoom * factor);
}

/**
 * Jump straight to a focus point and zoom (scenario loads, teleports).
 * @param {Camera} cam
 * @param {number} x
 * @param {number} y
 * @param {number} [zoom]
 * @returns {void}
 */
export function snapCamera(cam, x, y, zoom) {
  cam.x = x; cam.y = y;
  if (zoom) { cam.zoom = cam.targetZoom = clampZoom(cam, zoom); }
}

/**
 * Ease toward the followed point and the target zoom, then recompute the screen transform.
 * Frame-rate independent exponential smoothing.
 * @param {Camera} cam
 * @param {number} fx follow x
 * @param {number} fy follow y
 * @param {number} dt real seconds
 * @param {number} viewW CSS px
 * @param {number} viewH CSS px
 * @param {number} dpr
 * @returns {void}
 */
export function updateCamera(cam, fx, fy, dt, viewW, viewH, dpr) {
  const k = 1 - Math.exp(-cam.cfg.camera.followSharpness * dt);
  cam.x += (fx - cam.x) * k;
  cam.y += (fy - cam.y) * k;
  if (Math.abs(fx - cam.x) < 1e-4) cam.x = fx;
  if (Math.abs(fy - cam.y) < 1e-4) cam.y = fy;
  const kz = 1 - Math.exp(-cam.cfg.zoom.smoothing * dt);
  cam.zoom += (cam.targetZoom - cam.zoom) * kz;
  if (Math.abs(cam.targetZoom - cam.zoom) < 1e-4) cam.zoom = cam.targetZoom;
  cam.viewW = viewW; cam.viewH = viewH; cam.dpr = dpr;
  cam.scale = cam.zoom * dpr;
  cam.tx = Math.round(viewW * dpr / 2 - isoU(cam.x, cam.y) * cam.scale);
  cam.ty = Math.round(viewH * dpr / 2 - isoV(cam.x, cam.y, 0) * cam.scale);
}

/**
 * World px rectangle currently on screen, grown by a margin in world px. Writes [u0,v0,u1,v1].
 * @param {Camera} cam
 * @param {number} margin
 * @param {number[]|Float64Array} out
 * @returns {void}
 */
export function viewRect(cam, margin, out) {
  out[0] = -cam.tx / cam.scale - margin;
  out[1] = -cam.ty / cam.scale - margin;
  out[2] = (cam.viewW * cam.dpr - cam.tx) / cam.scale + margin;
  out[3] = (cam.viewH * cam.dpr - cam.ty) / cam.scale + margin;
}

/**
 * Screen position (CSS px) of a world point.
 * @param {Camera} cam
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {{sx:number, sy:number}}
 */
export function worldToScreen(cam, x, y, z) {
  return {
    sx: (isoU(x, y) * cam.scale + cam.tx) / cam.dpr,
    sy: (isoV(x, y, z) * cam.scale + cam.ty) / cam.dpr,
  };
}

/**
 * Ground point (z = 0) under a screen position in CSS px.
 * @param {Camera} cam
 * @param {number} sx
 * @param {number} sy
 * @returns {{x:number, y:number}}
 */
export function screenToGround(cam, sx, sy) {
  return groundAt((sx * cam.dpr - cam.tx) / cam.scale, (sy * cam.dpr - cam.ty) / cam.scale);
}
