/**
 * Pictures for the Milestone 5 references: Main Street (18), the map screen (19) and the main menu with its
 * slot list (20), at 1600 x 900, saved as shots/m5_<name>.png; then each is put beside its reference in
 * shots/compare_<name>.png. Usage: node tools/m5shots.mjs
 */
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { Session, chromium } from './pt5lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 6700 + (process.pid % 200);
const server = await startServer(port);
const browser = await chromium.launch();
const results = [];
const S = new Session(port, results, ROOT);
const out = (n) => path.join(ROOT, 'shots', `m5_${n}.png`);

// 18: Main Street.
await S.open(browser, 'scenario=m5_mainstreet&seed=m5shots&zombies=0');
await S.sleep(1200);
await S.page.screenshot({ path: out('main_street') });

// 19: the map, partly explored, with three markers like the reference.
await S.open(browser, 'scenario=m5_mainstreet&seed=m5shots&zombies=0');
await S.ev(async () => {
  const sim = window.__longdry.game.sim, p = sim.player, m = await import('/src/systems/explore.js');
  for (const [x, y] of [[176, 124], [160, 124], [150, 135], [165, 150], [190, 124], [210, 105], [225, 124], [100, 124], [80, 124], [64, 150], [64, 190], [100, 188], [130, 200], [131, 240], [131, 271], [63, 252]]) { p.x = p.prevX = x; p.y = p.prevY = y; sim.tick = Math.ceil(sim.tick / 5) * 5; m.stepExplore(sim); sim.tick += 5; }
  p.x = p.prevX = 63.5; p.y = p.prevY = 252.5;
  m.addMarker(sim, 130, 140, { note: 'Tools here', colour: '#e2b93b', shape: 'circle' });
  m.addMarker(sim, 162, 138, { note: 'Too many of them', colour: '#c0392b', shape: 'circle' });
  m.addMarker(sim, 188, 136, { note: 'Chemist', colour: '#6f9a4a', shape: 'circle' });
});
await S.page.keyboard.press('KeyM'); await S.sleep(900);
await S.ev(() => { const v = window.__longdry.mapScreen.view; v.s = 2.0; v.cx = 110; v.cy = 180; });
await S.sleep(500);
await S.page.screenshot({ path: out('map') });

// 20: the main menu with the Load game list.
const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'm5shots-')), { viewport: { width: 1600, height: 900 } });
await S.open(ctx, 'seed=m5shots');
await S.newGameFromMenu({ slot: 1, permadeath: true });
await S.ev(async () => {
  const g = window.__longdry.game, sim = g.sim, p = sim.player, m = await import('/src/systems/explore.js');
  p.x = p.prevX = 163.5; p.y = p.prevY = 137.5; sim.clock.minutes += 5 * 1440 + 6 * 60 + 40; sim.stats.kills = 31;
  p.health = 80; p.condition = 80;
});
await S.page.keyboard.press('F6'); await S.sleep(900);
await S.page.keyboard.press('Escape'); await S.sleep(300);
await S.page.click('[data-menu="savequit"]'); await S.sleep(1500);
await S.newGameFromMenu({ slot: 2, permadeath: false });
await S.ev(() => { const sim = window.__longdry.game.sim; sim.clock.minutes += 1440 + 25; sim.stats.kills = 4; });
await S.page.keyboard.press('F6'); await S.sleep(900);
await S.page.keyboard.press('Escape'); await S.sleep(300);
await S.page.click('[data-menu="savequit"]'); await S.sleep(1500);
await S.page.click('[data-menu="load"]'); await S.sleep(600);
await S.page.screenshot({ path: out('menu') });
await ctx.close();

await browser.close(); server.close();
const pairs = [['main_street', '18_main_street'], ['map', '19_map_screen'], ['menu', '20_menu_and_saves']];
for (const [n, ref] of pairs) {
  execFileSync('node', [path.join(ROOT, 'tools/compare.mjs'), out(n), path.join(ROOT, 'reference', ref + '.png'), path.join(ROOT, 'shots', `compare_${n}.png`), 'game', 'reference']);
  console.log('shots/compare_' + n + '.png');
}
