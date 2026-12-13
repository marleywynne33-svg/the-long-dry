/**
 * Put two screenshots side by side (each scaled to half width) with labels, for comparing
 * the game against a reference image.
 * Usage: node tools/compare.mjs <left.png> <right.png> <out.png> [leftLabel] [rightLabel]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const [a, b, out, la = path.basename(process.argv[2] || ''), lb = path.basename(process.argv[3] || '')] = process.argv.slice(2);
if (!a || !b || !out) {
  console.error('Usage: node tools/compare.mjs <left.png> <right.png> <out.png> [leftLabel] [rightLabel]');
  process.exit(2);
}
const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const esc = (t) => t.replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' }[c]));
const { chromium } = require('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 486 } });
await page.setContent(`<body style="margin:0;background:#111;color:#eee;font:15px sans-serif;display:flex">
  <figure style="margin:0;width:800px"><img src="${uri(a)}" style="width:800px;height:450px;display:block"><figcaption style="padding:8px">${esc(la)}</figcaption></figure>
  <figure style="margin:0;width:800px"><img src="${uri(b)}" style="width:800px;height:450px;display:block"><figcaption style="padding:8px">${esc(lb)}</figcaption></figure></body>`);
await page.waitForTimeout(100);
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
await page.screenshot({ path: out });
await browser.close();
console.log('Wrote ' + out);
