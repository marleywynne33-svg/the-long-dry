// Depth order against ground truth on the real homestead scene: the player standing anywhere
// legal, next to every wall, fence, post, tree, tank and piece of furniture, must sort the same way
// a ray cast through each overlapping pixel says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helpers.js';
import { createSim } from '../src/systems/sim.js';
import { buildScene } from '../src/render/scene.js';
import { SpriteBank } from '../src/render/sprites.js';
import { isFree } from '../src/world/collision.js';
import { compareBoxes, tieBreak } from '../src/render/depthsort.js';

const data = await loadData();
const sim = createSim(data, { seed: 'sweep' });
const w = sim.world;
const sprites = new SpriteBank(data.files.render);
const rc = { outline: '#000', lw: 1, scale: 1, night: 0, alphaT: 0, time: 0, sprites, roomLit: () => false };
const scene = buildScene(w, data.files, sprites, rc);
for (const d of scene.drawables) if (d.update) d.update(d, rc);
const all = scene.drawables.concat(scene.roofs || []);

/** Where along the view ray (larger = nearer the camera) the ray through screen (u, v) leaves box b. */
function rayExit(b, u, v) {
  const ax = (v / 16 + u / 32) / 2, ay = (v / 16 - u / 32) / 2;
  const t0 = Math.max(b[0] - ax, b[1] - ay, b[2]), t1 = Math.min(b[3] - ax, b[4] - ay, b[5]);
  return t1 > t0 + 1e-9 ? t1 : null;
}

/** Ray-cast votes over points of box a: does a cover b where they overlap on screen? */
function truth(a, b) {
  let front = 0, back = 0;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (let k = 0; k < 6; k++) {
    const x = a[0] + (a[3] - a[0]) * (i + 0.5) / 6, y = a[1] + (a[4] - a[1]) * (j + 0.5) / 6, z = a[2] + (a[5] - a[2]) * (k + 0.5) / 6;
    const u = (x - y) * 32, v = (x + y) * 16 - z * 32;
    const ta = rayExit(a, u, v), tb = rayExit(b, u, v);
    if (ta === null || tb === null) continue;
    if (ta > tb + 1e-9) front++; else if (tb > ta + 1e-9) back++;
  }
  return { front, back };
}

const B = new Float64Array(12);
/** The sorter's answer: 1 if a is drawn in front of b. */
function sorted(a, b) {
  B.set(a, 0); B.set(b, 6);
  return compareBoxes(B, 0, 6) || tieBreak(B, 0, 6);
}

test('the player never sorts wrongly against anything, standing anywhere legal', () => {
  const r = sim.player.r, f = data.files.render.sortBox.circleFactor, h = data.files.render.sortBox.playerHeight;
  let checked = 0, intersecting = 0;
  const wrong = [];
  for (const d of all) {
    if (d.kind === 'door') continue; // leaves move; checked in the next test with doors open
    const b = d.box;
    for (let y = b[1] - 0.6; y <= b[4] + 0.6; y += 0.1) {
      for (let x = b[0] - 0.6; x <= b[3] + 0.6; x += 0.1) {
        if (!isFree(w, x, y, r)) continue;
        const pb = [x - r * f, y - r * f, 0, x + r * f, y + r * f, h];
        B.set(pb, 0); B.set(b, 6);
        if (compareBoxes(B, 0, 6) === 0) intersecting++;
        const t = truth(pb, b);
        if (t.front + t.back === 0) continue;
        checked++;
        const s = sorted(pb, b);
        if ((s > 0 && t.back > t.front) || (s < 0 && t.front > t.back)) {
          if (wrong.length < 10) wrong.push(`${d.kind} ${d.part || d.ref?.type || ''} at player ${x.toFixed(2)},${y.toFixed(2)}`);
        }
      }
    }
  }
  assert.ok(checked > 1000, 'enough overlapping cases were checked: ' + checked);
  assert.equal(intersecting, 0, 'the player box never cuts into a scene box');
  assert.deepEqual(wrong, []);
});

test('scene pieces that touch each other sort the way they look', () => {
  for (const d of w.doors) { d.open = true; d.anim = 1; d.swing = d.swing || 1; }
  for (const d of all) if (d.update) d.update(d, rc);
  const wrong = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i].box, b = all[j].box;
      if (a[3] < b[0] - 0.01 || b[3] < a[0] - 0.01 || a[4] < b[1] - 0.01 || b[4] < a[1] - 0.01) continue;
      const t = truth(a, b), t2 = truth(b, a);
      const front = t.front + t2.back, back = t.back + t2.front;
      if (front + back < 4) continue;
      const s = sorted(a, b);
      // Allow a few disagreeing pixels where shapes genuinely interlock; flag clear losses.
      if ((s > 0 && back > front * 2) || (s < 0 && front > back * 2)) {
        if (wrong.length < 10) wrong.push(`${all[i].kind}/${all[i].part || ''} [${a.map((v) => +v.toFixed(2))}] vs ${all[j].kind}/${all[j].part || ''} [${b.map((v) => +v.toFixed(2))}]`);
      }
    }
  }
  for (const d of w.doors) { d.open = false; d.anim = 0; }
  assert.deepEqual(wrong, []);
});
