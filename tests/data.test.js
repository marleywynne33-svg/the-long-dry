import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadData, ROOT } from './helpers.js';

const data = await loadData();
const f = data.files;

test('every JSON file in data/ parses and every manifest entry exists', () => {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
  for (const file of walk(join(ROOT, 'data')).filter((p) => p.endsWith('.json'))) JSON.parse(readFileSync(file, 'utf8'));
  const m = JSON.parse(readFileSync(join(ROOT, 'data/manifest.json'), 'utf8'));
  for (const p of [...Object.values(m.files), ...m.buildings, ...m.maps]) assert.ok(existsSync(join(ROOT, p)), p);
});

test('spec numbers live in data with their starting values', () => {
  assert.deepEqual(f.render.palette, { dryGrass: '#b9a66a', redDirt: '#a4522d', bitumen: '#3d3b39', iron: '#9aa3a6', timber: '#7a5534', gumLeaf: '#6f7f5a', water: '#3f6f7a', night: '#0d1830', danger: '#d1432f', safe: '#7fa65a' });
  assert.deepEqual(f.player.speeds, { sneak: 1.2, walk: 2.2, run: 4.2 });
  assert.deepEqual(f.time.speeds, [0, 1, 5, 20]);
  assert.equal(f.time.gameMinutesPerRealSecond, 1);
  assert.deepEqual(f.time.start, { month: 1, day: 14, hour: 7, minute: 0 });
  assert.equal(f.engine.stepHz, 30);
  assert.equal(f.engine.maxCatchUpSteps, 5);
  assert.equal(f.render.zoom.min, 0.75);
  assert.equal(f.render.zoom.max, 2.5);
  assert.equal(f.render.tileW, 64);
  assert.equal(f.render.tileH, 32);
  assert.equal(f.render.fade.alpha, 0.3);
  assert.equal(f.time.climate.peakMin, 38);
  assert.equal(f.time.climate.peakMax, 44);
});

test('all ten terrain types from the spec exist', () => {
  const names = f.terrain.types.map((t) => t.id);
  for (const t of ['dirt', 'grass', 'bitumen', 'gravel', 'concrete', 'floorboards', 'carpet', 'lino', 'creekbed', 'water']) assert.ok(names.includes(t), t);
});

test('furniture recipes are well formed', () => {
  for (const [id, d] of Object.entries(f.furniture.types)) {
    assert.ok(Array.isArray(d.tiles) && d.tiles.length === 2, id);
    for (const p of d.parts) {
      if (p.box) {
        assert.equal(p.box.length, 6, id);
        assert.ok(p.box[0] < p.box[3] && p.box[1] < p.box[4] && p.box[2] < p.box[5], id + ' box min < max');
        assert.ok(p.box[3] <= d.tiles[0] + 1e-9 && p.box[4] <= d.tiles[1] + 1e-9, id + ' fits its tiles');
      } else {
        assert.equal(p.cyl.length, 5, id);
      }
      assert.match(p.c, /^#[0-9a-f]{6}$/i, id);
      for (const dc of p.decals || []) {
        assert.ok(['faceRect', 'faceLine', 'faceCircle', 'topRect', 'topEllipse', 'faceText'].includes(dc.type), id + ' decal ' + dc.type);
        if (dc.face) assert.ok(['front', 'back', 'left', 'right'].includes(dc.face), id);
      }
    }
  }
});

test('version file matches package.json and carries a date', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(f.version.version, pkg.version);
  assert.ok(!Number.isNaN(Date.parse(f.version.updated)));
});

test('control bindings never use Ctrl, F5 or other browser keys', () => {
  const all = Object.values(f.controls.bindings).flat();
  for (const k of all) assert.ok(!/Control|Meta|Alt|^F5$|^F11$|^F12$|^F3$/.test(k), k);
});

test('GitHub Pages essentials: .nojekyll and relative paths in index.html', () => {
  assert.ok(existsSync(join(ROOT, '.nojekyll')));
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.ok(!/(src|href)="\//.test(html), 'no absolute paths');
  assert.ok(!/(src|href)=["']?(https?:)?\/\//i.test(html.replace(/<!--[\s\S]*?-->/g, '')), 'no CDN or external links');
  assert.ok(/<script type="module" src="src\/main\.js">/.test(html), 'loads src/main.js as a module');
});
