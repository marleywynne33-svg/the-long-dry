/**
 * Milestone 6 performance: 150 zombies against a barricaded house (the yard scenario's farmhouse, every window and door planked, you inside).
 * Reports the cost of a simulation step (mean, 95th percentile, worst), how many path searches the zombies ask for each second, and the
 * real frame rate and slowest frames as a player would see them, with the crowd bashing. Headless Chromium draws without a graphics card,
 * so frame numbers are relative. Usage: node tools/siegeperf.mjs
 */
import { startServer } from './serve.mjs';
import { Session, chromium } from './pt5lib.mjs';

const server = await startServer(6200 + (process.pid % 90));
const b = await chromium.launch();
const S = new Session(server.address().port, [], '.');
await S.open(b, 'scenario=yard&seed=siege&zombies=0');
const n = await S.ev(async () => {
  const { addZombie } = await import('/src/systems/spawn.js'), { isFree } = await import('/src/world/collision.js');
  const sim = window.__longdry.game.sim, p = sim.player, w = sim.world;
  // Every way in has two planks (or is a built wall of the same strength).
  window.__barred = [];
  for (const q of [...w.doors, ...w.windows]) if (q.x > 54 && q.x < 72 && q.y > 50 && q.y < 65) window.__barred.push(q), q.bar = { face: q.side === 'N' ? 'S' : 'E', pieces: [{ k: 'plank', hp: 92, max: 92, slot: 0 }, { k: 'plank', hp: 92, max: 92, slot: 1 }], tarp: false, fallen: 0 };
  p.x = p.prevX = 59; p.y = p.prevY = 57; sim.god = true;
  let k = 0;
  for (let t = 0; t < 40000 && k < 150; t++) {
    const a = (t * 2.399) % (Math.PI * 2), r = 9 + ((t * 7.31) % 30), x = 63 + Math.cos(a) * r, y = 58 + Math.sin(a) * r;
    if (Math.abs(x - 63) < 9 && Math.abs(y - 58) < 9) continue;
    if (isFree(sim.world, x, y, 0.4)) { const z = addZombie(sim, x, y); z.state = 'chase'; z.detection = 1; z.lastSeen = { x: p.x, y: p.y, t: 0 }; k++; }
  }
  window.__f = []; let last = 0; const f = (t) => { if (last) window.__f.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  return k;
});
console.log(n, 'zombies set on a house with 2 planks on every window and door');
for (const [label, seconds] of [['first 20 s', 20], ['next 40 s', 40], ['next 60 s', 60]]) {
  await S.ev(() => { window.__f.length = 0; });
  await S.sleep(seconds * 1000 / 5);
  const r = await S.ev((secs) => {
    const sim = window.__longdry.game.sim;
    const f = window.__f.slice(30), t = f.slice().sort((a, b) => a - b), sum = f.reduce((a, c) => a + c, 0);
    const st = {}; for (const z of sim.zombies) st[z.state] = (st[z.state] || 0) + 1;
    // Only the openings this script planked (the house's); a barrier counts as down when it is broken, with its planks gone.
    const pieces = window.__barred.reduce((m, q) => m + (q.bar ? q.bar.pieces.length : 0), 0);
    const down = window.__barred.filter((q) => q.broken).map((q) => (q.side === 'N' || q.side === 'W' ? '' : '') + (q.type || (q.name ? 'door' : 'window')) + '@' + q.x + ',' + q.y);
    const broken = down.length;
    const elsewhere = [...sim.world.doors, ...sim.world.windows].filter((q) => q.broken && !window.__barred.includes(q)).length;
    return { fps: +(f.length / sum * 1000).toFixed(1), p50: +t[Math.floor(t.length / 2)].toFixed(1), p95: +t[Math.floor(t.length * 0.95)].toFixed(1), worst: +t[t.length - 1].toFixed(0), states: st, planksLeft: pieces, ofBarriers: window.__barred.length, broken, down, brokenElsewhere: elsewhere, inside: sim.zombies.filter((z) => z.x > 56 && z.x < 70 && z.y > 52 && z.y < 63).length };
  }, seconds);
  console.log(label.padEnd(12), JSON.stringify(r));
}
// The simulation alone, step by step, with the game held: cost per step and path searches per second of game time.
const sim = await S.ev(() => {
  const g = window.__longdry.game, s = g.sim; g.setPaused(true);
  const { searchesPerStep } = s.data.files.zombies.path;
  return { budget: searchesPerStep };
});
const steps = await S.ev(async () => {
  const { stepSim, emptyInput } = await import('/src/systems/sim.js');
  const g = window.__longdry.game, s = g.sim, input = emptyInput(), t = [], searches = [];
  for (let i = 0; i < 900; i++) {
    const a = performance.now(); stepSim(s, input, 1 / 30); t.push(performance.now() - a);
    searches.push(s.data.files.zombies.path.searchesPerStep - s.pathBudget);
  }
  g.setPaused(false);
  t.sort((x, y) => x - y);
  const sum = searches.reduce((x, y) => x + y, 0);
  return { stepMsMean: +(t.reduce((x, y) => x + y, 0) / t.length).toFixed(2), stepMsP95: +t[Math.floor(t.length * 0.95)].toFixed(2), stepMsWorst: +t[t.length - 1].toFixed(2), searchesPerGameSecond: +(sum / (900 / 30)).toFixed(1), worstSearchesInAStep: Math.max(...searches) };
});
console.log('budget', sim.budget, 'per step;', JSON.stringify(steps));
console.log('console errors:', S.page.errors.length ? S.page.errors : 'none');
await b.close(); server.close();
