import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { isoU, isoV, groundAt, boxRect } from '../src/render/iso.js';
import { createCamera, zoomBy, updateCamera, worldToScreen, screenToGround, snapCamera } from '../src/render/camera.js';
import { sanitiseSettings, defaultSettings, loadSettings, saveSettings } from '../src/save/settings.js';
import { fadeTarget, playerPlace, boxInFront, outlineHits } from '../src/render/fade.js';
import { shade, rgba, mix } from '../src/render/color.js';
import { buildWorld } from '../src/world/mapbuild.js';
import { createRng } from '../src/core/random.js';

test('projection: ground point round-trips through screen space', () => {
  for (const [x, y] of [[0, 0], [12.25, 3.5], [60.5, 50.7], [-3, 9]]) {
    const g = groundAt(isoU(x, y), isoV(x, y, 0));
    assert.ok(Math.abs(g.x - x) < 1e-9 && Math.abs(g.y - y) < 1e-9);
  }
  // East (x) goes down-right, south (y) goes down-left, up (z) goes up the screen.
  assert.ok(isoU(1, 0) > 0 && isoV(1, 0, 0) > 0);
  assert.ok(isoU(0, 1) < 0 && isoV(0, 1, 0) > 0);
  assert.ok(isoV(0, 0, 1) < 0);
});

test('projection: box rectangle holds every corner of the box', () => {
  const r = [0, 0, 0, 0];
  boxRect(2, 3, 0, 4, 5, 2, r);
  for (const x of [2, 4]) for (const y of [3, 5]) for (const z of [0, 2]) {
    const u = isoU(x, y), v = isoV(x, y, z);
    assert.ok(u >= r[0] - 1e-9 && u <= r[2] + 1e-9 && v >= r[1] - 1e-9 && v <= r[3] + 1e-9);
  }
});

test('camera: zoom stays in range and screen/ground round-trips at any zoom and pixel ratio', async () => {
  const data = await loadData();
  const cam = createCamera(data.files.render, 40, 40);
  for (let i = 0; i < 40; i++) zoomBy(cam, 1.5);
  assert.equal(cam.targetZoom, data.files.render.zoom.max);
  for (let i = 0; i < 40; i++) zoomBy(cam, 0.5);
  assert.equal(cam.targetZoom, data.files.render.zoom.min);
  for (const [zoom, dpr] of [[0.75, 1], [1.25, 2], [2.5, 1.5]]) {
    snapCamera(cam, 61.3, 55.8, zoom);
    updateCamera(cam, 61.3, 55.8, 1 / 60, 1600, 900, dpr);
    const centre = worldToScreen(cam, 61.3, 55.8, 0);
    assert.ok(Math.abs(centre.sx - 800) <= 1 && Math.abs(centre.sy - 450) <= 1, 'followed point sits mid-screen');
    const g = screenToGround(cam, 333, 777);
    const s = worldToScreen(cam, g.x, g.y, 0);
    assert.ok(Math.abs(s.sx - 333) < 1e-6 && Math.abs(s.sy - 777) < 1e-6);
  }
});

test('camera: following eases in and settles exactly on the target', async () => {
  const data = await loadData();
  const cam = createCamera(data.files.render, 10, 10);
  updateCamera(cam, 20, 10, 1 / 60, 800, 600, 1);
  assert.ok(cam.x > 10 && cam.x < 20);
  for (let i = 0; i < 600; i++) updateCamera(cam, 20, 10, 1 / 60, 800, 600, 1);
  assert.equal(cam.x, 20);
});

test('settings: broken or hostile values fall back to defaults', () => {
  const d = defaultSettings();
  assert.deepEqual(sanitiseSettings(null), d);
  assert.deepEqual(sanitiseSettings('nonsense'), d);
  const s = sanitiseSettings({ volume: { master: 7, ambience: -1, effects: 'loud', extra: 3 }, muted: 'yes', uiScale: 99,
    maxPixelRatio: NaN, windows: { settings: { x: -50, y: 1e9 }, junk: 4 } });
  assert.equal(s.volume.master, 1);
  assert.equal(s.volume.ambience, 0);
  assert.equal(s.volume.effects, d.volume.effects);
  assert.equal(s.volume.extra, undefined);
  assert.equal(s.muted, d.muted);
  assert.equal(s.uiScale, 1.5);
  assert.equal(s.maxPixelRatio, d.maxPixelRatio);
  assert.deepEqual(s.windows.settings, { x: 0, y: 10000 });
  assert.equal(s.windows.junk, undefined);
});

test('settings: save and load through storage, and survive a storage that throws', () => {
  const mem = new Map();
  const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const s = defaultSettings();
  s.volume.master = 0.4;
  s.muted = true;
  assert.equal(saveSettings(s, store), true);
  assert.equal(loadSettings(store).volume.master, 0.4);
  assert.equal(loadSettings(store).muted, true);
  const angry = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(loadSettings(angry), defaultSettings());
  assert.equal(saveSettings(s, angry), false);
  mem.set([...mem.keys()][0], '{not json');
  assert.deepEqual(loadSettings(store), defaultSettings());
});

test('fade: roofs vanish inside, front walls go see-through, far walls stay solid', async () => {
  const data = await loadData();
  const w = buildWorld(data, 'homestead', 7, createRng('w'));
  const cfg = data.files.render.fade;
  // Find a spot inside the house and one in the open yard.
  let inside = null, outside = null;
  for (let y = 1; y < w.height - 1 && !(inside && outside); y++) {
    for (let x = 1; x < w.width - 1; x++) {
      const p = playerPlace(w, x + 0.5, y + 0.5);
      if (!inside && p.inside >= 0) inside = { x: x + 0.5, y: y + 0.5, p };
      if (!outside && p.inside < 0 && p.room < 0) outside = { x: x + 0.5, y: y + 0.5, p };
    }
  }
  assert.ok(inside && outside, 'map has inside and outside spots');
  const far = [-1e3, -1e3, -1e3, -1e3 + 1, -1e3 + 1, -1e3 + 1];
  const roof = { kind: 'roof', building: inside.p.inside, occluder: true, rect: [0, 0, 0, 0], box: far };
  assert.equal(fadeTarget(roof, inside.p, inside.x, inside.y, far, [1, 1, 2, 2], cfg), 0);
  assert.equal(fadeTarget(roof, outside.p, outside.x, outside.y, far, [1, 1, 2, 2], cfg), 1);
  const front = { kind: 'wall', building: inside.p.inside, side: 'N', c: inside.y + 1, x: Math.floor(inside.x), exterior: true };
  const back = { ...front, c: inside.y - 1 };
  assert.equal(fadeTarget(front, inside.p, inside.x, inside.y, far, [0, 0, 0, 0], cfg), cfg.alpha);
  assert.equal(fadeTarget(back, inside.p, inside.x, inside.y, far, [0, 0, 0, 0], cfg), 1);
  // A tall thing in front of the player that overlaps them on screen fades; one behind does not.
  // Screen rectangles in world px (u = (x - y) 32, v = (x + y) 16 - z 32) that match the boxes.
  const player = [10, 10, 0, 11, 11, 1.8], prect = [-12, 270, 12, 350];
  const ahead = { kind: 'prop', occluder: true, rect: [-32, 288, 32, 416], box: [12, 12, 0, 13, 13, 3] };
  const behind = { ...ahead, rect: [-32, 128, 32, 256], box: [7, 7, 0, 8, 8, 3] };
  assert.ok(boxInFront(ahead.box, player) && !boxInFront(behind.box, player));
  assert.equal(fadeTarget(ahead, outside.p, 10.5, 10.5, player, prect, cfg), cfg.alpha);
  assert.equal(fadeTarget(behind, outside.p, 10.5, 10.5, player, prect, cfg), 1);
  assert.equal(fadeTarget(ahead, outside.p, 10.5, 10.5, player, [500, 500, 600, 600], cfg), 1, 'no screen overlap, no fade');
  // A long building lying across the screen: its bounding rectangle covers the player, its outline does not (Milestone 6B, Phase A).
  const longBox = [12, 30, 0, 60, 40, 4];
  const longRect = [(12 - 40) * 32, (12 + 30) * 16 - 4 * 32, (60 - 30) * 32, (60 + 40) * 16];
  const pr2 = [880, 580, 920, 650];
  assert.ok(longRect[0] < pr2[0] && longRect[2] > pr2[2] && longRect[1] < pr2[1] && longRect[3] > pr2[3], 'the rectangle covers the player');
  assert.equal(outlineHits(longBox, pr2), false, 'the outline does not');
  assert.equal(fadeTarget({ kind: 'roof', occluder: true, building: -9, rect: longRect, box: longBox }, outside.p, 50, 10, [50, 10, 0, 50.5, 10.5, 1.8], pr2, cfg), 1, 'so the roof stays');
  assert.equal(outlineHits(longBox, [27, 1062, 37, 1072]), true, 'a spot over its middle is covered');
});

test('colours: shading and alpha strings are well formed and cached', () => {
  assert.match(shade('#9aa3a6', -0.2), /^#[0-9a-f]{6}$/);
  assert.equal(shade('#808080', 0), '#808080');
  assert.equal(mix('#000000', '#ffffff', 0.5).length, 7);
  assert.match(rgba('#0d1830', 0.5), /^rgba\(13,\s?24,\s?48,\s?0\.5\d*\)$/);
  assert.equal(rgba('#0d1830', 0.3), rgba('#0d1830', 0.3 + 1e-9), 'near-equal alphas share one string');
});

test('ground cache frees the chunks unseen for longest, never the ones on screen', async () => {
  const { FloorCache } = await import('../src/render/floor.js');
  const data = await loadData();
  const w = buildWorld(data, 'homestead', 7, createRng('w'));
  const f = new FloorCache(w, data.files.render, data.files.terrain);
  f.frame = 10;
  const fake = (used) => ({ canvas: null, bi: 0, scale: 1, pixels: 1e6, used });
  f.chunks[0] = fake(3); f.chunks[1] = fake(10); f.chunks[2] = fake(7); f.chunks[3] = fake(10);
  f.pixels = 4e6;
  f.evict(2.5e6);
  assert.equal(f.chunks[0], null, 'oldest goes first');
  assert.equal(f.chunks[2], null, 'then the next oldest');
  assert.ok(f.chunks[1] && f.chunks[3], 'chunks drawn this frame stay');
  f.evict(0);
  assert.ok(f.chunks[1] && f.chunks[3], 'even over budget, nothing on screen is dropped');
  assert.equal(f.stats().chunks, 2);
});
