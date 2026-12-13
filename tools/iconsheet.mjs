// Screenshot every item icon (tools/iconsheet.html) to shots/icons.png. Fails on console errors.
// Usage: node tools/iconsheet.mjs [--big] [--scale=2]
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
const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? '1']; }));
const port = 8090 + Math.floor(Math.random() * 400);
const server = await startServer(port);
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: Number(flags.scale || 1) });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://localhost:${port}/tools/iconsheet.html${flags.big ? '?big=1' : ''}`);
await page.waitForFunction(() => document.title.endsWith('ready'), null, { timeout: 15000 });
const out = path.join(ROOT, 'shots', flags.big ? 'icons_big.png' : 'icons.png');
await page.screenshot({ path: out });
await browser.close();
server.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('ok', out);
