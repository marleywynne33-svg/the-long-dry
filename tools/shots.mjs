/**
 * Automated screenshots: serve the repo, open the real game in headless Chromium at 1600x900,
 * load each scenario, wait for it to settle and save shots/<scenario>.png.
 * Fails (exit code 1) if the page logs any console error or uncaught exception.
 * Usage: node tools/shots.mjs [scenario ...] [--debug] [--seed=x] [--out=dir] [--wait=ms] [--keys=KeyW:800,...]
 * The default list is every scenario in data/scenarios.json; the name "menu" shots the main menu.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadPlaywright() {
  try { return require('playwright'); } catch { /* fall through */ }
  for (const p of ['/opt/node22/lib/node_modules/playwright', '/usr/local/lib/node_modules/playwright', '/usr/lib/node_modules/playwright']) {
    try { return require(p); } catch { /* next */ }
  }
  throw new Error('Playwright is not available.');
}

const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
let names = args.filter((a) => !a.startsWith('--'));
const scenarios = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/scenarios.json'), 'utf8'));
if (!names.length) names = Object.keys(scenarios).filter((k) => !k.startsWith('_'));
const outDir = path.resolve(ROOT, flags.out || 'shots');
fs.mkdirSync(outDir, { recursive: true });

const port = 8000 + Math.floor((process.pid % 900));
const server = await startServer(port);
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: Number(flags.dpr || 1) });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('page error: ' + e.message));
page.on('dialog', (d) => d.accept());

let failed = false;
for (const name of names) {
  const before = problems.length;
  const q = new URLSearchParams(name === 'menu' ? { mute: '1' } : { scenario: name, mute: '1' });
  if (flags.debug) q.set('debug', '1');
  if (flags.seed) q.set('seed', flags.seed);
  const url = 'http://127.0.0.1:' + port + '/index.html?' + q.toString();
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => (window.__longdry && (window.__longdry.ready || window.__longdry.errors.length)), null, { timeout: 15000 });
  await page.waitForTimeout(Number(flags.wait || 900));
  for (const k of (flags.keys ? flags.keys.split(',') : [])) {
    const [code, ms] = k.split(':');
    await page.keyboard.down(code);
    await page.waitForTimeout(Number(ms || 200));
    await page.keyboard.up(code);
  }
  if (flags.keys) await page.waitForTimeout(500);
  const info = await page.evaluate(() => {
    const s = window.__longdry;
    const g = s.game;
    return { errors: s.errors, fps: g ? Math.round(g.fps) : 0, stats: g ? g.renderer.stats : null };
  });
  const file = path.join(outDir, name + (flags.suffix || '') + '.png');
  await page.screenshot({ path: file });
  const newProblems = problems.slice(before).concat(info.errors);
  if (newProblems.length) failed = true;
  console.log((newProblems.length ? 'FAIL ' : 'ok   ') + name.padEnd(10) + ' ' + path.relative(ROOT, file) + '  ' + (Date.now() - t0) + ' ms  fps ' + info.fps + '  ' + JSON.stringify(info.stats));
  for (const p of newProblems) console.log('     ' + p);
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
