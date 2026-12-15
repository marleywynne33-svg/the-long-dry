/**
 * Frame cost with a crowd: 150 real zombies packed round the player on Main Street (about 65 in view), then the same
 * with parts of the drawing switched off, to see what the time goes on. Headless Chromium draws without a graphics
 * card, so read the numbers as relative. Usage: node tools/crowdperf.mjs [--no-variants]
 */
import { startServer } from './serve.mjs';
import { Session, chromium } from './pt5lib.mjs';

const server = await startServer(6300 + (process.pid % 90));
const port = server.address().port;
const b = await chromium.launch();
const S = new Session(port, [], '.');
await S.open(b, 'scenario=m5_mainstreet&seed=crowd&zombies=0');
const n = await S.ev(async () => {
  const { addZombie } = await import('/src/systems/spawn.js'), { isFree } = await import('/src/world/collision.js');
  const sim = window.__longdry.game.sim, p = sim.player; let k = 0;
  for (let t = 0; t < 20000 && k < 150; t++) { const a = (t * 2.399) % (Math.PI * 2), r = 4 + ((t * 7.31) % 22), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (isFree(sim.world, x, y, 0.4)) { addZombie(sim, x, y); k++; } }
  for (const z of sim.zombies) { z.state = 'wander'; z.timer = 1; }
  sim.god = true;
  window.__f = []; let last = performance.now(); const f = (t) => { window.__f.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  return sim.zombies.length;
});
// The drawing alone, un-capped by the screen's 60 Hz: call the renderer in a loop and force the canvas to finish each frame.
const cost = async (label, setup) => {
  await S.ev(setup); await S.sleep(600);
  const r = await S.ev(() => {
    const g = window.__longdry.game, rd = g.renderer, ctx = rd.ctx;
    g.setPaused(true);
    for (let i = 0; i < 10; i++) rd.frame(1, 0.016, performance.now());
    const t = [];
    for (let k = 0; k < 40; k++) { const a = performance.now(); rd.frame(1, 0.016, a); ctx.getImageData(0, 0, 1, 1); t.push(performance.now() - a); }
    g.setPaused(false);
    t.sort((x, y) => x - y);
    return { mean: +(t.reduce((x, y) => x + y, 0) / t.length).toFixed(1), median: +t[20].toFixed(1), p90: +t[36].toFixed(1), inView: g.sim.zombies.filter((z) => z.seenByPlayer).length };
  });
  console.log(label.padEnd(30), 'ms per frame (drawing and painting):', JSON.stringify(r));
};
// The real loop, as a player sees it: frames per second over a few seconds with the crowd on the move.
const live = async (label, state) => {
  await S.ev((st) => { for (const z of window.__longdry.game.sim.zombies) { z.state = st; z.timer = 1; z.moving = st !== 'idle'; } window.__f.length = 0; }, state);
  await S.sleep(5000);
  const r = await S.ev(() => { const f = window.__f.slice(30), t = f.slice().sort((a, b) => a - b), sum = f.reduce((a, b) => a + b, 0); return { fps: +(f.length / sum * 1000).toFixed(1), p50: +t[Math.floor(t.length / 2)].toFixed(1), p95: +t[Math.floor(t.length * 0.95)].toFixed(1), worst: +t[t.length - 1].toFixed(0), inView: window.__longdry.game.sim.zombies.filter((z) => z.seenByPlayer).length }; });
  console.log(label.padEnd(30), 'real frames:', JSON.stringify(r));
};
await live('crowd wandering', 'wander');
await live('crowd chasing (god mode)', 'chase');
console.log(n, 'zombies, standing still');
await S.ev(() => { for (const z of window.__longdry.game.sim.zombies) { z.state = 'idle'; z.timer = 1e9; z.moving = false; } });
await cost('as it is', () => {});
if (!process.argv.includes('--no-variants')) {
  await cost('no zombie drawing', () => { const r = window.__longdry.game.renderer; r.__d = r.__d || new Map(); for (const d of r.zombieDrawables.values()) { if (!r.__d.has(d)) r.__d.set(d, d.draw); d.draw = () => {}; } });
  await cost('no zombie shadows either', () => { const r = window.__longdry.game.renderer; r.__sh = r.__sh || r.shadow; r.shadow = () => {}; });
  await cost('everything back', () => { const r = window.__longdry.game.renderer; r.shadow = r.__sh; for (const [d, fn] of r.__d) d.draw = fn; });
}
await b.close(); server.close();
