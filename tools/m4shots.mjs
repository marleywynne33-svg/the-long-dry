/**
 * Milestone 4 visual check: the same situations as reference 14 (the health window: a bleeding
 * laceration and a bandaged scratch), 15 (hurt out in the afternoon heat, bleeding, with the need
 * cards and the log) and 16 (asleep at night), at 1600x900, then side by side with the references
 * in shots/compare_*.png.
 * Usage: node tools/m4shots.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require('playwright'); } catch { return require('/opt/node22/lib/node_modules/playwright'); }
}
const { chromium } = loadPlaywright();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 6800 + (process.pid % 90);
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
const out = (f) => path.join(ROOT, 'shots', f);

// 14: the health window over a bleeding laceration and a bandaged scratch.
await open('scenario=m4_hurt');
await page.keyboard.press('KeyH');
await page.waitForTimeout(500);
await page.screenshot({ path: out('m4_ref14.png') });

// 15: out in the paddock at 14:10, very thirsty and overheating; one of them tears your arm.
await open('scenario=m4_heat&zombies=0');
await page.evaluate(async () => {
  const { addWound } = await import('/src/systems/wounds.js');
  const { addZombie } = await import('/src/systems/spawn.js');
  const sim = window.__longdry.game.sim, p = sim.player;
  addWound(sim, 'leftArm', 'laceration', { cause: 'zombies' });
  sim.player.needs.stress = 55;
  for (const [dx, dy] of [[-9, 3], [-6, 8], [4, 9], [-12, -2]]) { const z = addZombie(sim, p.x + dx, p.y + dy, 0); z.state = 'idle'; z.timer = 99; }
});
await page.keyboard.down('KeyD'); await page.waitForTimeout(1200); await page.keyboard.up('KeyD');
await page.waitForTimeout(400);
await page.screenshot({ path: out('m4_ref15.png') });

// 16: asleep in the main bedroom at night (up first, then lie down from the bed's menu, so the log shows it).
await open('scenario=m4_sleep');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
const bed = await page.evaluate(() => { const sim = window.__longdry.game.sim; let best = null, d = 1e9; for (const b of sim.beds.values()) { const e = Math.hypot((b.box[0] + b.box[2]) / 2 - sim.player.x, (b.box[1] + b.box[3]) / 2 - sim.player.y); if (e < d) { d = e; best = b; } } return [(best.box[0] + best.box[2]) / 2, (best.box[1] + best.box[3]) / 2]; });
const at = await page.evaluate(([x, y]) => { const c = window.__longdry.game.renderer.camera; return { x: ((x - y) * 32 * c.scale + c.tx) / c.dpr, y: (((x + y) * 16 - 0.45 * 32) * c.scale + c.ty) / c.dpr }; }, bed);
await page.mouse.click(at.x, at.y, { button: 'right' });
await page.waitForTimeout(200);
await page.locator('.ctx-item', { hasText: 'Sleep' }).first().click();
await page.mouse.move(1500, 120);
await page.waitForTimeout(2500);
await page.screenshot({ path: out('m4_ref16.png') });

await browser.close();
server.close();
for (const [mine, ref] of [['m4_ref14', '14_health_window'], ['m4_ref15', '15_hurt_in_game'], ['m4_ref16', '16_sleeping']]) {
  execFileSync('node', [path.join(ROOT, 'tools/compare.mjs'), out(mine + '.png'), path.join(ROOT, 'reference', ref + '.png'), out('compare_' + ref + '.png')], { stdio: 'inherit' });
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('console clean');
