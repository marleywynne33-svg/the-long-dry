/**
 * Milestone 6 play-throughs in headless Chromium, driven with real keys and clicks. They are added phase by phase:
 *   3 read a book, stop, save, reload, finish (and the skills window);
 * Each saves shots/play6_<n>_<name>.png and prints pass or FAIL with the evidence.
 * Usage: node tools/playthrough6.mjs [numbers...]     (exit code 1 if any fail)
 */
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { Session, chromium } from './pt5lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.slice(2).map(Number).filter(Boolean);
const want = (n) => !only.length || only.includes(n);
const port = 6700 + (process.pid % 200);
const server = await startServer(port);
const browser = await chromium.launch();
const results = [];
const S = new Session(port, results, ROOT);
S.shot = async (name) => S.page.screenshot({ path: `${ROOT}/shots/play6_${name}.png` });
const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), 'pt6-' + name + '-'));
const persistent = (dir) => chromium.launchPersistentContext(dir, { viewport: { width: 1600, height: 900 } });
const sim = (fn, arg) => S.ev(fn, arg);
const pause = () => S.ev(() => window.__longdry.game.setPaused(true));
const unpause = () => S.ev(() => window.__longdry.game.setPaused(false));
const invRow = (text) => S.page.locator('.window[data-id="inv-you"] .inv-row', { hasText: text }).first();
const until = async (fn, ms, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await S.ev(fn, arg)) return true; await S.sleep(100); } return false; };
const progress = () => S.ev(() => { const it = window.__longdry.game.sim.player.inv.find((i) => /^book_/.test(i.id)); return it ? { read: it.read || 0, id: it.id, uid: it.uid } : null; });

// 3. Read a book, stop, save, reload, finish.
if (want(3)) {
  const dir = tmp('read');
  let ctx = await persistent(dir);
  await S.open(ctx, 'seed=play6-read');
  await S.newGameFromMenu({ slot: 1, permadeath: false });
  // A Carpentry Book One in your pack (the one in the hardware store is a long walk away), in daylight, nobody about.
  await sim(async () => { const { makeItem } = await import('/src/entities/items.js'); const g = window.__longdry.game, s = g.sim; s.player.inv.push(makeItem(s, 'book_carpentry_1')); s.clock.minutes = 9 * 60; });
  await S.page.keyboard.press('KeyI'); await S.sleep(400);
  await invRow('Carpentry, Book One').click({ button: 'right' }); await S.sleep(200);
  const readItem = S.page.locator('.ctx-item', { hasText: 'Read' }).first();
  const offered = await readItem.count();
  await readItem.click(); await S.sleep(400);
  const panel = await S.page.locator('.window[data-id="book"]').count();
  await S.shot('3_book_panel');
  await S.page.locator('.window[data-id="book"] button', { hasText: /^Read$/ }).click();
  await S.ev(() => { window.__longdry.game.sim.clock.speedIndex = 3; });
  await until(() => (window.__longdry.game.sim.player.inv.find((i) => /^book_/.test(i.id)) || {}).read > 0.3, 20000);
  await S.shot('3_reading');
  await S.page.locator('.window[data-id="book"] button', { hasText: 'Put it down' }).click(); await S.sleep(300);
  await S.ev(() => { window.__longdry.game.sim.clock.speedIndex = 1; });
  const half = await progress();
  const queueEmpty = await S.ev(() => window.__longdry.game.sim.player.queue.length === 0);
  await pause();
  await S.page.keyboard.press('F6'); await S.sleep(1200);
  await ctx.close();
  ctx = await persistent(dir);
  await S.open(ctx, 'seed=elsewhere');
  await S.page.click('[data-menu="continue"]'); await S.sleep(2000);
  const back = await progress();
  await S.page.keyboard.press('KeyI'); await S.sleep(300);
  await invRow('Carpentry, Book One').click({ button: 'right' }); await S.sleep(200);
  const resumeLabel = await S.page.locator('.ctx-item', { hasText: 'Keep reading' }).first().textContent().catch(() => '');
  await S.page.locator('.ctx-item', { hasText: 'Keep reading' }).first().click(); await S.sleep(400);
  await unpause();
  await S.ev(() => { window.__longdry.game.sim.clock.speedIndex = 3; });
  await S.page.locator('.window[data-id="book"] button', { hasText: 'Keep reading' }).click();
  const finished = await until(() => (window.__longdry.game.sim.player.inv.find((i) => /^book_/.test(i.id)) || {}).read >= 1, 40000);
  await S.sleep(300);
  await S.ev(() => { window.__longdry.game.sim.clock.speedIndex = 1; });
  await S.page.keyboard.press('Escape');
  await S.page.keyboard.press('KeyK'); await S.sleep(500);
  const boost = await S.ev(() => window.__longdry.game.sim.skills.boost.carpentry);
  const skillsText = await S.page.locator('.window[data-id="skills"]').innerText().catch(() => '');
  await S.shot('3_skills_window');
  S.record(3, 'read a book, stop, save, reload, finish', offered === 1 && panel === 1 && half && half.read > 0.3 && half.read < 0.9 && queueEmpty && back && Math.abs(back.read - half.read) < 1e-6 && /Keep reading \(\d+ of 60/.test(resumeLabel) && finished && boost === 2 && /Book bonus: Carpentry/.test(skillsText),
    `Read offered: ${offered === 1}; panel opened: ${panel === 1}; stopped at ${(half ? half.read * 60 : 0).toFixed(0)} of 60 min; after saving and reopening the browser it was still ${(back ? back.read * 60 : 0).toFixed(0)}; menu said "${resumeLabel.trim()}"; finished: ${finished}; Carpentry boosted to level ${boost}; skills window shows the book bonus: ${/Book bonus: Carpentry/.test(skillsText)}`);
  await ctx.close();
}

await browser.close(); server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} play-throughs passed`);
process.exit(failed ? 1 : 0);
