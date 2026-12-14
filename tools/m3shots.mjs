/**
 * Milestone 3 visual check: the same situations as reference 09 (overloaded, inventory open with a
 * container), 10 (searching, with a right-click menu) and 12 (night: aiming a throw with the torch
 * on), at 1600x900, then side by side with the reference images in shots/compare_*.png.
 * Usage: node tools/m3shots.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 6900 + (process.pid % 90);
const server = await startServer(port);
const browser = await chromium.launch();
const errors = [];
let page;
async function open(q) {
  if (page) await page.close();
  page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?mute=1&seed=look&${q}`);
  await page.waitForFunction(() => window.__longdry && window.__longdry.ready);
  await page.waitForTimeout(400);
}
const screenOf = (x, y, z = 0) => page.evaluate(([x, y, z]) => { const c = window.__longdry.game.renderer.camera; return { x: ((x - y) * 32 * c.scale + c.tx) / c.dpr, y: (((x + y) * 16 - z * 32) * c.scale + c.ty) / c.dpr }; }, [x, y, z]);
const out = (n) => path.join(ROOT, 'shots', n);

// 09: carrying too much, a wheelie bin open beside you, a tooltip.
await open('scenario=m3_overloaded');
await page.evaluate(async () => {
  const { teleportPlayer } = await import('/src/systems/sim.js');
  const s = window.__longdry.game.sim; teleportPlayer(s, 71.8, 64.75); s.player.facing = -Math.PI / 2;
  window.__longdry.game.renderer.snapToPlayer();
});
await page.waitForTimeout(300);
let b = await screenOf(71.4, 63.6, 0.7);
await page.mouse.move(b.x, b.y); await page.waitForTimeout(200);
await page.keyboard.press('KeyE'); await page.waitForTimeout(1900);
const r = page.locator('.window[data-id="inv-box"] .inv-row').first();
if (await r.count()) { const bb = await r.boundingBox(); await page.mouse.move(bb.x + 90, bb.y + 12); }
await page.waitForTimeout(250);
await page.screenshot({ path: out('m3_ref09.png') });

// 10: searching the fridge, the right-click menu open on it.
await open('scenario=m3_interrupt');
await page.evaluate(async () => { const s = window.__longdry.game.sim; s.zombies[0].x = 63.2; s.zombies[0].y = 61; s.zombies[0].state = 'idle'; s.zombies[0].detection = 0; });
const f = await page.evaluate(() => { const c = [...window.__longdry.game.sim.containers.values()].find((c) => c.kind === 'fridge'); return [c.x, c.y]; });
b = await screenOf(f[0], f[1], 1);
await page.mouse.move(b.x, b.y); await page.waitForTimeout(150);
await page.keyboard.press('KeyE'); await page.waitForTimeout(500);
b = await screenOf(f[0], f[1], 1);
await page.mouse.click(b.x, b.y, { button: 'right' });
await page.waitForTimeout(250);
await page.screenshot({ path: out('m3_ref10.png') });

// 12: night, torch on, holding G to aim a bottle past a zombie.
await open('scenario=m3_lure_throw');
await page.keyboard.press('KeyT');
b = await screenOf(66.5, 69.5);
await page.mouse.move(b.x, b.y);
await page.keyboard.down('KeyG'); await page.waitForTimeout(500);
await page.screenshot({ path: out('m3_ref12.png') });
await page.keyboard.up('KeyG');

await browser.close();
server.close();
for (const [mine, ref] of [['m3_ref09', '09_loot_and_weight'], ['m3_ref10', '10_context_menu_and_action'], ['m3_ref12', '12_throw_and_torch']]) {
  execFileSync('node', [path.join(ROOT, 'tools/compare.mjs'), out(mine + '.png'), path.join(ROOT, 'reference', ref + '.png'), out('compare_' + ref + '.png')], { stdio: 'inherit' });
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('console clean');
