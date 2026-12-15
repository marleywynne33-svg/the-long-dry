/**
 * The map window (Milestone 5, reference 19): M opens and closes it; the game keeps running behind it.
 * Drag to move, wheel to zoom, double-click to come back to you, right-click to add a marker or edit one.
 * Drawing is in render/mapdraw.js; markers are changed through systems/explore.js.
 */
import { el } from './dom.js';
import { MapView, shape } from '../render/mapdraw.js';
import { addMarker, editMarker, removeMarker } from '../systems/explore.js';
import { teleportPlayer } from '../systems/sim.js';
import { findFreeSpot } from '../world/collision.js';

export class MapScreen {
  /**
   * @param {any} windows WindowManager
   * @param {any} files data files
   * @param {() => any} getGame the running game
   * @param {() => boolean} [canTeleport] true while the debug panel's click-to-teleport is on (a click on the map then moves you there)
   */
  constructor(windows, files, getGame, canTeleport = () => false) {
    this.canTeleport = canTeleport;
    this.windows = windows;
    this.files = files;
    this.getGame = getGame;
    this.view = null;
    this.raf = 0;
  }

  /** Is the map open? */
  isOpen() { return this.windows.open.has('map'); }

  /** Open it, or close it if it is open. */
  toggle() { if (this.isOpen()) this.windows.close('map'); else this.open(); }

  /** Open the map on the running game. */
  open() {
    const game = this.getGame();
    if (!game || this.isOpen()) return;
    const ms = this.files.mapscreen;
    const W = Math.max(520, Math.min(1000, window.innerWidth - 380)), H = Math.max(360, Math.min(720, window.innerHeight - 130));
    const canvas = el('canvas', { class: 'map-canvas', width: W, height: H, 'aria-label': 'Map', tabindex: '-1' });
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const view = this.view = new MapView(canvas, game.sim, this.files);
    const swatch = (c) => el('span', { class: 'map-swatch', style: { background: c } });
    const legend = el('div', { class: 'map-legend' },
      el('h3', {}, 'Legend'),
      ...ms.legend.map(([key, label]) => el('div', { class: 'map-legend-row' }, swatch((ms.kinds[key] && ms.kinds[key].colour) || ms.colours[key]), el('span', {}, label))),
      el('p', { class: 'map-help' }, 'Right-click: add marker'), el('p', { class: 'map-help' }, 'Drag: move'), el('p', { class: 'map-help' }, 'Wheel: zoom'),
      el('p', { class: 'map-help' }, 'Double-click: back to you'), el('p', { class: 'map-help' }, 'M or Esc: close'));
    this.windows.show('map', 'Map', el('div', { class: 'map-body' }, canvas, legend), { gameKeys: true, onClose: () => this.stop() });
    this.wire(canvas, view, game);
    this.dirty = true; this.last = 0;
    const tick = (now) => {
      if (!this.isOpen()) return;
      if (this.dirty || now - this.last > 250) { view.draw(); this.dirty = false; this.last = now; }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** Stop redrawing (the window closed). */
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.view = null; this.windows.close('mapmarker'); }

  /** Mouse handling on the map canvas. */
  wire(canvas, view, game) {
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * (canvas.width / r.width), (e.clientY - r.top) * (canvas.height / r.height)]; };
    let drag = null;
    let moved = 0;
    canvas.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; moved = 0; drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (!drag) return; moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); view.pan(e.clientX - drag.x, e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; this.dirty = true; });
    const end = () => { drag = null; };
    canvas.addEventListener('pointerup', (e) => {
      // Debug: a click (not a drag) teleports you to that spot while the panel's teleport switch is on.
      if (drag && moved < 5 && e.button === 0 && this.canTeleport()) {
        const [x, y] = pos(e), [wx, wy] = view.toWorld(x, y), spot = findFreeSpot(game.sim.world, wx, wy, 0.3, 0, 4);
        if (spot) { teleportPlayer(game.sim, spot.x, spot.y); game.renderer.snapToPlayer(); view.centreOnPlayer(); this.dirty = true; }
      }
      end();
    });
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = pos(e); view.zoomAt(x, y, e.deltaY < 0 ? this.files.mapscreen.zoom.step : 1 / this.files.mapscreen.zoom.step); this.dirty = true; }, { passive: false });
    canvas.addEventListener('dblclick', () => { view.centreOnPlayer(); this.dirty = true; });
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const [x, y] = pos(e);
      const m = view.markerAt(x, y);
      const [wx, wy] = view.toWorld(x, y);
      this.editor(game.sim, m, wx, wy, e.clientX, e.clientY);
    });
  }

  /**
   * The small marker window: a note, a colour and a shape; Save, Delete (for an existing one) and Cancel.
   * @param {any} sim
   * @param {any|null} marker the marker being edited, or null for a new one at (wx, wy)
   */
  editor(sim, marker, wx, wy, cx, cy) {
    const cfg = this.files.mapscreen.markers;
    this.windows.close('mapmarker');
    let colour = marker ? marker.colour : cfg.colours[0], kind = marker ? marker.shape : cfg.shapes[0];
    const note = el('input', { type: 'text', maxlength: String(cfg.noteMax), value: marker ? marker.note : '', placeholder: 'A short note', 'aria-label': 'Note' });
    const colourRow = el('div', { class: 'marker-row' });
    const shapeRow = el('div', { class: 'marker-row' });
    const paint = () => {
      colourRow.replaceChildren(...cfg.colours.map((c, i) => el('button', { class: 'marker-pick' + (c === colour ? ' on' : ''), title: cfg.colourNames[i], 'aria-label': cfg.colourNames[i], style: { background: c }, onclick: () => { colour = c; paint(); } })));
      shapeRow.replaceChildren(...cfg.shapes.map((s) => {
        const cv = el('canvas', { width: 26, height: 26 });
        shape(cv.getContext('2d'), s, 13, 13, 7, colour, '#14110c');
        return el('button', { class: 'marker-pick' + (s === kind ? ' on' : ''), title: s, 'aria-label': s, onclick: () => { kind = s; paint(); } }, cv);
      }));
    };
    paint();
    const done = () => { this.windows.close('mapmarker'); this.dirty = true; };
    const save = () => {
      if (marker) editMarker(sim, marker.id, { note: note.value, colour, shape: kind });
      else if (!addMarker(sim, wx, wy, { note: note.value, colour, shape: kind })) { note.value = ''; note.placeholder = 'Too many markers'; return; }
      done();
    };
    note.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    const body = el('div', { class: 'marker-editor' }, note, colourRow, shapeRow,
      el('div', { class: 'marker-buttons' },
        el('button', { class: 'btn btn-small', onclick: save }, 'Save'),
        marker ? el('button', { class: 'btn btn-small', onclick: () => { removeMarker(sim, marker.id); done(); } }, 'Delete') : null,
        el('button', { class: 'btn btn-small btn-quiet', onclick: done }, 'Cancel')));
    this.windows.show('mapmarker', marker ? 'Edit marker' : 'New marker', body, { width: 300, at: { x: Math.min(cx, window.innerWidth - 320), y: Math.min(cy, window.innerHeight - 230) }, gameKeys: true });
    note.focus();
  }
}
