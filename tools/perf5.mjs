/**
 * Milestone 5 speed and memory checks in headless Chromium (software drawing, so numbers are relative):
 *   frames  - 150 real zombies about you on Main Street: frame times over 10 s
 *   hitch   - the worst frame while crossing chunk lines on foot and while saving
 *   load    - how long a new game and a load take to be ready
 *   memory  - the player goes round the map for N minutes (--minutes=10): JS heap, sprite and ground caches over time
 * Usage: node tools/perf5.mjs [frames] [hitch] [load] [memory] [--minutes=10]
 */
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { startServer } from './serve.mjs';
import { Session, chromium } from './pt5lib.mjs';

const args = process.argv.slice(2);
const which = args.filter((a) => !a.startsWith('--'));
const want = (n) => !which.length || which.includes(n);
const minutes = Number((args.find((a) => a.startsWith('--minutes=')) || '--minutes=10').split('=')[1]);
const port = 6950 + (process.pid % 40);
const server = await startServer(port);
const browser = await chromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const S = new Session(port, [], '.');
const FRAME_PROBE = `window.__frames = []; (() => { let last = performance.now(); const f = (t) => { window.__frames.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); })();`;
const stats = (a) => { const s = [...a].sort((x, y) => x - y); const q = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))]; return { frames: s.length, fps: +(1000 / (s.reduce((t, v) => t + v, 0) / s.length)).toFixed(1), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), p99: +q(0.99).toFixed(1), worst: +s[s.length - 1].toFixed(1) }; };
const frames = async (ms) => { await S.ev(() => { window.__frames.length = 0; }); await S.sleep(ms); return stats(await S.ev(() => window.__frames.slice())); };

if (want('frames')) {
  await S.open(browser, 'scenario=m5_mainstreet&seed=perf5&zombies=0');
  await S.ev(FRAME_PROBE);
  // 150 real zombies in the streets round you, wandering.
  const n = await S.ev(async () => {
    const { addZombie } = await import('/src/systems/spawn.js'), { isFree } = await import('/src/world/collision.js');
    const sim = window.__longdry.game.sim, p = sim.player; let k = 0;
    for (let t = 0; t < 20000 && k < 150; t++) { const a = (t * 2.399) % (Math.PI * 2), r = 4 + ((t * 7.31) % 22), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (isFree(sim.world, x, y, 0.4) && !sim.world.levels[0].room[Math.floor(y) * sim.world.width + Math.floor(x)] + 1) { addZombie(sim, x, y); k++; } }
    for (const z of sim.zombies) { z.state = 'wander'; z.timer = 1; }
    sim.god = true;
    return sim.zombies.length;
  });
  await S.sleep(1500);
  console.log('frames: ' + n + ' zombies about, on screen ' + (await S.ev(() => window.__longdry.game.sim.zombies.filter((z) => z.seenByPlayer).length)), JSON.stringify(await frames(10000)));
}

if (want('hitch')) {
  await S.open(browser, 'scenario=m5_mainstreet&seed=perf5');
  await S.ev(FRAME_PROBE);
  await S.sleep(1500);
  // Walk 200 m along Main Street (crossing six chunk lines, zombies waking and sleeping) by moving the player a little each frame.
  await S.ev(() => { const sim = window.__longdry.game.sim, p = sim.player; sim.god = true; p.x = p.prevX = 30; p.y = p.prevY = 124.5; window.__walk = { x: 30 }; const f = () => { const w = window.__walk; if (!w) return; w.x += 0.1; p.x = p.prevX = w.x; if (w.x < 290) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await S.sleep(500);
  const walk = await frames(Number(26000));
  const woke = await S.ev(() => window.__longdry.game.sim.zombies.filter((z) => !z.dormant).length);
  console.log('hitch while crossing chunks on foot (260 m, ' + woke + ' zombies simulated in full at the end):', JSON.stringify(walk));
  // And while saving: F6 ten times.
  await S.ev(() => { window.__walk = null; });
  await S.ev(() => { window.__frames.length = 0; });
  const t = [];
  for (let i = 0; i < 10; i++) { const a = await S.ev(() => performance.now()); await S.ev(async () => { await window.__longdry.autosaver.save('manual', true); }); t.push(Math.round((await S.ev(() => performance.now())) - a)); await S.sleep(400); }
  console.log('hitch while saving (10 saves; each took ms):', t.join(' '), JSON.stringify(stats(await S.ev(() => window.__frames.slice()))));
}

if (want('load')) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'perf5-')), { viewport: { width: 1600, height: 900 } });
  await S.open(ctx, 'seed=perf5');
  const t0 = Date.now();
  await S.page.click('[data-menu="new"]'); await S.sleep(300);
  const a = await S.ev(() => performance.now());
  await S.page.click('.ng-go .btn');
  await S.page.waitForFunction(() => window.__longdry.screen === 'game');
  const newMs = Math.round((await S.ev(() => performance.now())) - a);
  await S.sleep(1500); await S.page.keyboard.press('F6'); await S.sleep(800);
  await S.open(ctx, 'seed=perf5');
  const b = await S.ev(() => performance.now());
  await S.page.click('[data-menu="continue"]');
  await S.page.waitForFunction(() => window.__longdry.screen === 'game');
  const loadMs = Math.round((await S.ev(() => performance.now())) - b);
  console.log('load: a new game was ready in ' + newMs + ' ms, a load in ' + loadMs + ' ms (the brief wants under 3000)');
  await ctx.close();
}

if (want('memory')) {
  await S.open(browser, 'scenario=m5_mainstreet&seed=perf5&zombies=250');
  await S.ev(FRAME_PROBE);
  // A lap of the map: Main Street east, Station Road north, the railway road west, down the west side, back through Kurrajong Street.
  const lap = [[30, 124.5], [300, 124.5], [200, 124.5], [200, 48], [100, 78], [100, 172.5], [180, 172.5], [200, 240], [130, 275], [64, 188], [64, 130]];
  await S.ev(([lap]) => {
    const sim = window.__longdry.game.sim, p = sim.player; sim.god = true; window.__lap = { i: 0, d: 0, laps: 0 };
    const f = () => {
      const L = window.__lap; if (!L) return;
      const [x0, y0] = lap[L.i], [x1, y1] = lap[(L.i + 1) % lap.length], len = Math.max(1e-6, Math.hypot(x1 - x0, y1 - y0));
      L.d += 0.1; if (L.d >= len) { L.d = 0; L.i = (L.i + 1) % lap.length; if (L.i === 0) L.laps++; }
      const t = Math.min(1, L.d / len); p.x = p.prevX = x0 + (x1 - x0) * t; p.y = p.prevY = y0 + (y1 - y0) * t;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }, [lap]);
  const rows = [];
  const t0 = Date.now();
  while (Date.now() - t0 < minutes * 60000) {
    await S.sleep(30000);
    const r = await S.ev(() => { if (window.gc) window.gc(); const g = window.__longdry.game, r = g.renderer, sb = r.sprites.stats(), sim = g.sim; return { heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), spriteIds: sb.ids, spriteMpx: sb.megapixels, floorMP: +r.floor.stats().megapixels.toFixed(1), zombies: sim.zombies.length, dormant: sim.zombies.filter((z) => z.dormant).length, laps: window.__lap.laps, x: Math.round(sim.player.x), y: Math.round(sim.player.y), noises: sim.noises.length, log: sim.log.length }; });
    rows.push(r);
    console.log(((Date.now() - t0) / 60000).toFixed(1) + ' min', JSON.stringify(r));
  }
  const fr = stats(await S.ev(() => window.__frames.slice(-3000)));
  const h = rows.map((r) => r.heapMB);
  console.log('memory: heap ' + h[0] + ' MB at the first reading, ' + Math.max(...h) + ' MB at most, ' + h[h.length - 1] + ' MB at the end; last 3000 frames', JSON.stringify(fr));
}
await browser.close(); server.close();
