/**
 * Frame-time measurement in headless Chromium.
 * Usage: node tools/perf.mjs "<query string>" [--seconds=4] [--shot=out.png] [--dpr=1] [--keys=KeyI]
 * --keys presses keys (comma separated codes) after loading, e.g. KeyI to open the inventory.
 * Example: node tools/perf.mjs "scenario=yard&placeholders=150" --seconds=5
 * Prints frames per second and the time the renderer spent per frame (mean, median, 95th
 * percentile, worst), plus simulation step time when the game reports it. Headless Chromium draws
 * without a graphics card, so treat the numbers as relative (before/after), not as what Chrome on
 * a real computer will do.
 */
import { createRequire } from 'node:module';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const query = (args.find((a) => !a.startsWith('--')) || 'scenario=yard').replace(/^\?/, '');
const opt = (name, d) => { const a = args.find((x) => x.startsWith('--' + name + '=')); return a ? a.split('=').slice(1).join('=') : d; };
const seconds = Number(opt('seconds', '4'));
const shot = opt('shot', '');
const dpr = Number(opt('dpr', '1'));
const pressKeys = opt('keys', '').split(',').filter(Boolean);

const port = 6000 + (process.pid % 900);
const server = await startServer(port);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: dpr });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${port}/index.html?mute=1&${query}`);
await page.waitForFunction(() => window.__longdry && window.__longdry.ready, null, { timeout: 30000 });
await page.waitForTimeout(1500);
for (const k of pressKeys) { await page.keyboard.press(k); await page.waitForTimeout(200); }
const result = await page.evaluate((ms) => new Promise((resolve) => {
  const g = window.__longdry.game;
  const render = [], gaps = [], steps = [];
  let last = performance.now();
  const t0 = last;
  const tick = () => {
    const now = performance.now();
    gaps.push(now - last); last = now;
    render.push(g.renderer.stats.ms);
    if (g.stats && g.stats.stepMs !== undefined) steps.push(g.stats.stepMs);
    if (now - t0 < ms) requestAnimationFrame(tick);
    else resolve({ render, gaps, steps, drawables: g.renderer.stats.drawables, sorted: g.renderer.stats.sorted });
  };
  requestAnimationFrame(tick);
}), seconds * 1000);
if (shot) await page.screenshot({ path: shot });
await browser.close();
server.close();

const stat = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { mean: +mean.toFixed(2), p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), max: +s[s.length - 1].toFixed(2) };
};
const totalMs = result.gaps.reduce((a, b) => a + b, 0);
const out = {
  query,
  frames: result.gaps.length,
  fps: +(result.gaps.length / (totalMs / 1000)).toFixed(1),
  frameMs: stat(result.gaps),
  renderMs: stat(result.render),
  stepMs: stat(result.steps),
  drawables: result.drawables,
  drawnLastFrame: result.sorted,
  errors: errors.slice(0, 3),
};
console.log(JSON.stringify(out));
process.exit(errors.length ? 1 : 0);
