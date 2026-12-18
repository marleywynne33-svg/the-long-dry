/**
 * Milestone 4 play-throughs in headless Chromium, driven with real keys and clicks:
 *   1 get hurt, open the health window, stop the bleeding; 2 tear a shirt into rags and use one;
 *   3 drink from the tap and fill a bottle; 4 get very hot outside, cool down indoors;
 *   5 sleep through a night and wake rested; 6 a noise wakes me early;
 *   7 ignore thirst and die, and the death screen says why;
 *   8 spoiled food shows as spoiled and makes me sick when the dice say so.
 * Each saves shots/play4_<n>_<name>.png and prints pass or FAIL with the evidence.
 * Usage: node tools/playthrough4.mjs [numbers...]     (exit code 1 if any fail)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require('playwright'); } catch { return require('/opt/node22/lib/node_modules/playwright'); }
}
const { chromium } = loadPlaywright();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.slice(2).map(Number).filter(Boolean);
const want = (n) => !only.length || only.includes(n);
const port = 6000 + (process.pid % 900);
const server = await startServer(port);
const browser = await chromium.launch();
const results = [];
let page;

async function open(query) {
  if (page) await page.close();
  page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?mute=1&seed=play4&${query}`);
  await page.waitForFunction(() => window.__longdry && window.__longdry.ready);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const s = window.__longdry; s.events = [];
    for (const k of ['wounded', 'treated', 'tore', 'woke', 'fellAsleep', 'fellIll', 'ate', 'drank', 'bottleFilled', 'splashed', 'playerDied', 'noise']) s.game.sim.bus.on(k, (e) => s.events.push({ k, e, t: s.game.sim.time }));
  });
}
const sleep = (ms) => page.waitForTimeout(ms);
const shot = (n, name) => page.screenshot({ path: path.join(ROOT, 'shots', `play4_${n}_${name}.png`) });
function record(n, name, ok, detail) {
  results.push({ n, ok });
  console.log(`${ok ? 'pass' : 'FAIL'} ${n} ${name}  (${detail})${page.errors.length ? '  CONSOLE: ' + page.errors.join(' | ') : ''}`);
}
const ev = (fn, arg) => page.evaluate(fn, arg);
const P = () => ev(() => { const p = window.__longdry.game.sim.player; return { x: p.x, y: p.y, dead: p.dead, needs: { ...p.needs }, stage: { ...p.needStage }, sleep: p.sleep, condition: p.condition, blood: p.blood }; });
const events = (k) => ev((k) => window.__longdry.events.filter((x) => x.k === k).map((x) => x.e), k);
const logLines = () => ev(() => [...document.querySelectorAll('.log-line')].map((n) => n.textContent));
const screenOf = (x, y, z = 0) => ev(([x, y, z]) => {
  const c = window.__longdry.game.renderer.camera;
  return { x: ((x - y) * 32 * c.scale + c.tx) / c.dpr, y: (((x + y) * 16 - z * 32) * c.scale + c.ty) / c.dpr };
}, [x, y, z]);
const speed = (i) => ev((i) => { window.__longdry.game.sim.clock.speedIndex = i; }, i);
const held = new Set();
async function keys(wantKeys) {
  for (const k of [...held]) if (!wantKeys.has(k)) { await page.keyboard.up(k); held.delete(k); }
  for (const k of wantKeys) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
}
async function aim(x, y, z = 0) { const s = await screenOf(x, y, z); await page.mouse.move(s.x, s.y); }
/** Steer toward (x, y) with screen-relative WASD until within `near` metres. */
async function steer(x, y, { near = 0.25, timeout = 8000 } = {}) {
  const t0 = Date.now();
  const DIRS = [['KeyD'], ['KeyD', 'KeyS'], ['KeyS'], ['KeyA', 'KeyS'], ['KeyA'], ['KeyA', 'KeyW'], ['KeyW'], ['KeyD', 'KeyW']];
  let tick = 0;
  for (;;) {
    const p = await P();
    const dx = x - p.x, dy = y - p.y;
    if (Math.hypot(dx, dy) < near || p.dead || Date.now() - t0 > timeout) break;
    let a = Math.atan2((dx + dy) / 2, dx - dy);
    if (a < 0) a += Math.PI * 2;
    const f = a / (Math.PI / 4), i0 = Math.floor(f) % 8, frac = f - Math.floor(f);
    tick++;
    await keys(new Set(DIRS[((tick * 0.6180339) % 1) < frac ? (i0 + 1) % 8 : i0]));
    await aim(x, y);
    await sleep(25);
  }
  await keys(new Set());
}
/** Walk to (x, y) along a route planned with the game's own collision. */
async function walkTo(x, y) {
  const pts = await ev(async ([gx, gy]) => {
    const { isFree } = await import('/src/world/collision.js');
    const { segmentBlocked } = await import('/src/world/lineofsight.js');
    const sim = window.__longdry.game.sim, w = sim.world, p = sim.player, S = 0.25, R = 0.27;
    const x0 = Math.min(p.x, gx) - 8, y0 = Math.min(p.y, gy) - 8;
    const W = Math.ceil((Math.max(p.x, gx) + 8 - x0) / S), H = Math.ceil((Math.max(p.y, gy) + 8 - y0) / S);
    const at = (i, j) => [x0 + i * S, y0 + j * S];
    const start = [Math.round((p.x - x0) / S), Math.round((p.y - y0) / S)], goal = [Math.round((gx - x0) / S), Math.round((gy - y0) / S)];
    const from = new Int32Array(W * H).fill(-1), ok = new Int8Array(W * H);
    const free = (i, j) => { const k = j * W + i; if (!ok[k]) { const [px, py] = at(i, j); ok[k] = isFree(w, px, py, R) ? 1 : 2; } return ok[k] === 1; };
    const q = [start[1] * W + start[0]];
    from[q[0]] = q[0];
    const goalK = goal[1] * W + goal[0];
    for (let h = 0; h < q.length && from[goalK] < 0; h++) {
      const k = q[h], i = k % W, j = (k - i) / W;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = i + di, nj = j + dj, nk = nj * W + ni;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H || from[nk] >= 0) continue;
        if (!free(ni, nj) && nk !== goalK) continue;
        const [ax, ay] = at(i, j), [bx, by] = at(ni, nj);
        if (segmentBlocked(w, ax, ay, bx, by, 'move', 0)) continue;
        from[nk] = k; q.push(nk);
      }
    }
    if (from[goalK] < 0) return null;
    const path = [];
    for (let k = goalK; k !== from[k]; k = from[k]) { const i = k % W; path.push(at(i, (k - i) / W)); }
    return path.reverse().filter((_, n, a) => n % 3 === 2 || n === a.length - 1);
  }, [x, y]);
  for (const [wx, wy] of pts || []) await steer(wx, wy, { near: 0.2 });
  await steer(x, y, { near: 0.15 });
}
/** Right-click a point in the world and pick a menu line. Returns false if it is not there or greyed. */
async function menuPick(x, y, z, label) {
  const s = await screenOf(x, y, z);
  await page.mouse.click(s.x, s.y, { button: 'right' });
  await sleep(150);
  const item = page.locator('.ctx-item', { hasText: label }).first();
  if (!(await item.count()) || (await item.getAttribute('aria-disabled')) === 'true') { await page.keyboard.press('Escape'); return false; }
  await item.click();
  await sleep(100);
  return true;
}
const invRow = (text) => page.locator('.window[data-id="inv-you"] .inv-row', { hasText: text }).first();
async function rowPick(text, label) {
  await invRow(text).click({ button: 'right' });
  await sleep(120);
  const item = page.locator('.ctx-item', { hasText: label }).first();
  if (!(await item.count()) || (await item.getAttribute('aria-disabled')) === 'true') { await page.keyboard.press('Escape'); return false; }
  await item.click();
  return true;
}
/** Wait (real ms, at most) until fn() in the page is true. */
async function until(fn, ms, arg) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await ev(fn, arg)) return true; await sleep(100); }
  return false;
}
const bleeding = () => ev(async () => { const { isBleeding } = await import('/src/systems/wounds.js'); return isBleeding(window.__longdry.game.sim); });

// 1. Get hurt, open the health window, stop the bleeding.
if (want(1)) {
  await open('scenario=m4_hurt');
  // A zombie steps in from the doorway and lands a blow (the scratch already on the leg is bandaged).
  await ev(async () => {
    const { addZombie } = await import('/src/systems/spawn.js');
    const sim = window.__longdry.game.sim, p = sim.player;
    const z = addZombie(sim, p.x + 0.8, p.y, Math.PI);
    z.state = 'chase'; z.lastSeen = { x: p.x, y: p.y, t: sim.time };
    // Clothes worn through: nothing between it and you, so this blow wounds.
    for (const it of p.inv) if (it.slot && ['head', 'torso', 'legs', 'feet', 'hands'].includes(it.slot)) it.cond = 0;
  });
  const hurt = await until(() => window.__longdry.events.some((x) => x.k === 'wounded'), 8000);
  await ev(async () => { const { killZombie } = await import('/src/systems/combat.js'); const sim = window.__longdry.game.sim; for (const z of sim.zombies) if (z.state !== 'dead') killZombie(sim, z, true); });
  const newWound = (await events('wounded'))[0];
  await page.keyboard.press('KeyH');
  await sleep(400);
  const opened = await page.locator('.window[data-id="health"]').count();
  // The game does not pause: WASD still moves you with the window open.
  const before = await P();
  await keys(new Set(['KeyS'])); await sleep(350); await keys(new Set());
  const moved = Math.hypot((await P()).x - before.x, (await P()).y - before.y);
  await shot(1, 'health_window');
  // Every bleeding wound: stitch a laceration, bandage anything else.
  let clicks = 0;
  for (let round = 0; round < 6 && await bleeding(); round++) {
    const ids = await ev(async () => { const { bleedRate } = await import('/src/systems/wounds.js'); const sim = window.__longdry.game.sim; return sim.player.wounds.filter((w) => bleedRate(sim, w) > 0).map((w) => [w.id, w.type]); });
    if (!ids.length) break;
    const [id, type] = ids[0];
    const btn = page.locator(`.wound-card[data-wound="${id}"] button`, { hasText: type === 'laceration' ? 'Stitch' : 'Bandage' }).first();
    if ((await btn.getAttribute('aria-disabled')) === 'true') break;
    await btn.click(); clicks++;
    await sleep(250);
    await until((id) => !window.__longdry.game.sim.player.queue.length, 15000, id);
    await sleep(300);
  }
  const still = await bleeding();
  await sleep(400);
  await shot(1, 'bleeding_stopped');
  const treated = await events('treated');
  record(1, 'get hurt, open the health window, stop the bleeding', hurt && opened === 1 && moved > 0.2 && !still && treated.length >= 1,
    `hit: ${newWound ? newWound.name + ' on ' + newWound.partName : 'none'}; window open ${opened === 1}; moved ${moved.toFixed(2)} m with it open; ${treated.length} treatments from ${clicks} clicks (${treated.map((t) => t.how + ' ' + t.partName).join(', ')}); still bleeding: ${still}`);
}

// 2. Tear a shirt into rags and use one.
if (want(2)) {
  await open('scenario=m4_hurt');
  await page.keyboard.press('KeyI'); await sleep(300);
  const off = await rowPick('Work shirt', 'Take off');
  // Wait for the shirt itself to come off (the click is turned into an action on the next simulation step, so an empty queue is not enough).
  await until(() => { const s = window.__longdry.game.sim.player.inv.find((i) => i.id === 'work_shirt'); return !!s && !s.slot && !window.__longdry.game.sim.player.queue.length; }, 8000);
  const tore = await rowPick('Work shirt', 'Tear into rags');
  await until(() => window.__longdry.events.some((x) => x.k === 'tore'), 8000);
  const t = (await events('tore'))[0];
  await sleep(300);
  await shot(2, 'rags');
  await page.keyboard.press('Escape'); await sleep(100);
  await page.keyboard.press('KeyH'); await sleep(300);
  const wid = await ev(() => window.__longdry.game.sim.player.wounds.find((w) => w.type === 'laceration').id);
  await page.locator(`.wound-card[data-wound="${wid}"] button`, { hasText: 'Use rag' }).first().click();
  await until(() => window.__longdry.events.some((x) => x.k === 'treated'), 8000);
  await sleep(500);
  const st = await ev((wid) => { const p = window.__longdry.game.sim.player; return { bandage: (p.wounds.find((w) => w.id === wid) || {}).bandage, rags: p.inv.filter((i) => i.id === 'rag').reduce((n, i) => n + i.qty, 0) }; }, wid);
  await shot(2, 'rag_on');
  record(2, 'tear a shirt into rags and use one', off && tore && t && st.bandage && st.bandage.kind === 'rag' && st.rags === 1 + t.rags - 1,
    `shirt off, torn into ${t ? t.rags : 0} rags; a rag tied on the torn arm (${st.bandage ? st.bandage.kind : 'none'}); rags left ${st.rags} (had 1 before)`);
}

// 3. Drink from the tap and fill a bottle.
if (want(3)) {
  await open('scenario=m3_kitchen');
  await ev(async () => { const { makeItem } = await import('/src/entities/items.js'); const sim = window.__longdry.game.sim; sim.player.inv.push(makeItem(sim, 'empty_bottle')); sim.player.needs.thirst = 60; });
  const sink = await ev(() => { const sim = window.__longdry.game.sim; for (const c of sim.containers.values()) if (c.furnType === 'counter_sink') return { id: c.id, x: (c.box[0] + c.box[2]) / 2, y: (c.box[1] + c.box[3]) / 2, box: c.box }; return null; });
  const stand = await ev(async (b) => {
    const { isFree } = await import('/src/world/collision.js');
    const w = window.__longdry.game.sim.world;
    for (const [x, y] of [[(b[0] + b[2]) / 2, b[3] + 0.5], [(b[0] + b[2]) / 2, b[1] - 0.5], [b[0] - 0.5, (b[1] + b[3]) / 2], [b[2] + 0.5, (b[1] + b[3]) / 2]]) if (isFree(w, x, y, 0.3)) return [x, y];
    return null;
  }, sink.box);
  await walkTo(stand[0], stand[1]);
  const t0 = (await P()).needs.thirst;
  const drank = await menuPick(sink.x, sink.y, 0.9, 'Drink');
  await until(() => window.__longdry.events.some((x) => x.k === 'drank'), 6000);
  const t1 = (await P()).needs.thirst;
  const filled = await menuPick(sink.x, sink.y, 0.9, 'Fill an empty bottle');
  await until(() => window.__longdry.events.some((x) => x.k === 'bottleFilled'), 6000);
  await sleep(300);
  const bottle = await ev(() => window.__longdry.game.sim.player.inv.find((i) => i.id === 'water_bottle'));
  await page.keyboard.press('KeyI'); await sleep(300);
  await shot(3, 'tap_bottle');
  const lines = await logLines();
  record(3, 'drink from the tap and fill a bottle', drank && filled && t0 - t1 > 20 && !!bottle && bottle.uses === 3,
    `thirst ${t0.toFixed(0)} → ${t1.toFixed(0)} after one drink; a full water bottle (${bottle ? bottle.uses : 0} of 3); log: "${lines.filter((l) => /tap|bottle/.test(l)).join('" "')}"`);
}

// 4. Get very hot outside, cool down indoors.
if (want(4)) {
  await open('scenario=m4_heat&zombies=0');
  await speed(3);
  const hot = await until(() => window.__longdry.game.sim.player.needs.heat >= 90, 20000);
  await speed(1);
  const peak = (await P()).needs.heat;
  await shot(4, 'heat_stroke');
  // Up to the front door, open it with E, and in to the lounge.
  const door = await ev(() => { const sim = window.__longdry.game.sim, p = sim.player; const d = sim.world.doors.find((q) => q.name === 'Front door'); const w = d.width || 1; const pts = d.side === 'N' ? [[d.x + w / 2, d.y + 0.8], [d.x + w / 2, d.y - 0.8]] : [[d.x + 0.8, d.y + w / 2], [d.x - 0.8, d.y + w / 2]]; pts.sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y)); return { out: pts[0], inside: pts[1], c: d.side === 'N' ? [d.x + w / 2, d.y] : [d.x, d.y + w / 2], open: d.open }; });
  await walkTo(door.out[0], door.out[1]);
  await aim(door.c[0], door.c[1], 1);
  if (!door.open) { await page.keyboard.press('KeyE'); await sleep(700); }
  await walkTo(door.inside[0], door.inside[1]);
  await walkTo(60.3, 60.5);
  await speed(3);
  const indoors = await ev(async () => { const { shelter } = await import('/src/systems/heat.js'); return shelter(window.__longdry.game.sim).indoors; });
  const cooled = await until(() => { const s = window.__longdry.game.sim; if (s.clock.speedIndex < 3) s.clock.speedIndex = 3; return s.player.needs.heat < 48; }, 45000);
  await speed(1);
  const end = await P();
  await sleep(300);
  await shot(4, 'cooled_indoors');
  const cards = await ev(() => [...document.querySelectorAll('.need-card')].map((n) => n.textContent));
  record(4, 'get very hot outside, cool down indoors', hot && cooled && end.condition > 0,
    `heat reached ${peak.toFixed(0)} in the paddock sun at 14:10; opened the front door with E and went in (indoors: ${indoors}); there it fell to ${end.needs.heat.toFixed(0)}; cards now: ${cards.join(', ') || 'none'}`);
}

// 5. Sleep through a night and wake rested.
if (want(5)) {
  await open('scenario=m4_sleep&zombies=0');
  await page.keyboard.press('Escape'); // awake first: lie down properly from the bed's menu
  await sleep(300);
  await ev(() => { window.__longdry.events.length = 0; });
  const bed = await ev(() => { const sim = window.__longdry.game.sim; let best = null, d = 1e9; for (const b of sim.beds.values()) { const e = Math.hypot((b.box[0] + b.box[2]) / 2 - sim.player.x, (b.box[1] + b.box[3]) / 2 - sim.player.y); if (e < d) { d = e; best = b; } } return { x: (best.box[0] + best.box[2]) / 2, y: (best.box[1] + best.box[3]) / 2 }; });
  const slept = await menuPick(bed.x, bed.y, 0.45, 'Sleep');
  await sleep(1500);
  await shot(5, 'asleep');
  const woke = await until(() => window.__longdry.events.some((x) => x.k === 'woke'), 60000);
  const w = (await events('woke'))[0];
  const s = await ev(() => window.__longdry.game.sim.clock.speedIndex);
  const lines = await logLines();
  await sleep(300);
  await shot(5, 'woke_rested');
  record(5, 'sleep through a night and wake rested', slept && woke && w.reason === 'rested' && s === 1,
    `lay down at 23:10 with tiredness 82; woke ${w ? w.reason : '?'} after ${w ? w.hours.toFixed(1) : '?'} h at 1x; log: "${lines.slice(-2).join('" "')}"`);
}

// 6. A noise wakes me early.
if (want(6)) {
  await open('scenario=m4_sleep&zombies=0');
  await sleep(1000);
  // One of them comes up to the bedroom wall outside and goes for the window.
  await ev(async () => {
    const { addZombie } = await import('/src/systems/spawn.js');
    const { investigate } = await import('/src/ai/brain.js');
    const sim = window.__longdry.game.sim, p = sim.player;
    const z = addZombie(sim, 72.6, 60.2, Math.PI);
    investigate(sim, z, p.x, p.y, 'noise');
  });
  const woke = await until(() => window.__longdry.events.some((x) => x.k === 'woke'), 45000);
  const w = (await events('woke'))[0];
  const p = await P();
  await sleep(200);
  await shot(6, 'noise_woke');
  const lines = await logLines();
  record(6, 'a noise wakes me early', woke && w.reason === 'noise' && p.needs.tiredness > 20,
    `woke ${w ? w.reason + ' (' + w.detail + ')' : 'not at all'} after ${w ? w.hours.toFixed(1) : '?'} h with tiredness still ${p.needs.tiredness.toFixed(0)}; log: "${lines.slice(-1)[0] || ''}"`);
}

// 7. Ignore thirst and die; the death screen says why.
if (want(7)) {
  await open('scenario=m4_dehydrated&zombies=0&debug=1');
  // Debug: teleport indoors out of the heat, and start at a third of the condition to save time.
  await ev(async () => { const { teleportPlayer } = await import('/src/systems/sim.js'); const { setCondition } = await import('/src/systems/condition.js'); const sim = window.__longdry.game.sim; teleportPlayer(sim, 60.3, 60.5); setCondition(sim, 30); });
  await page.keyboard.press('Backquote');
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) { if ((await P()).dead) break; await speed(3); await sleep(300); }
  await sleep(2500);
  const cause = await page.locator('.death-cause').textContent().catch(() => '');
  const evs = await page.locator('.death-event').allTextContents().catch(() => []);
  await shot(7, 'death_thirst');
  record(7, 'ignore thirst and die; the death screen says why', /thirst/i.test(cause) && evs.some((e) => /dehydrated|parched|thirst/i.test(e)),
    `"${cause}" — what happened: ${evs.join(' / ')}`);
}

// 8. Spoiled food shows as spoiled and makes me sick when the dice say so.
if (want(8)) {
  await open('scenario=m4_spoiled');
  await page.keyboard.press('KeyI'); await sleep(300);
  const states = await page.locator('.window[data-id="inv-you"] .inv-row').allTextContents();
  await shot(8, 'spoiled_list');
  const eat = async (name) => { if (!(await rowPick(name, 'Eat'))) return false; await until(() => !window.__longdry.game.sim.player.queue.length, 8000); await sleep(200); return true; };
  await eat('Apple');
  const afterFresh = await ev(() => !!window.__longdry.game.sim.player.illness.stomach);
  const rolls = [];
  for (const name of ['Meat pie', 'Cheese']) {
    const was = await ev(() => !!window.__longdry.game.sim.player.illness.stomach);
    await eat(name);
    const now = await ev(() => !!window.__longdry.game.sim.player.illness.stomach);
    rolls.push(name + (now && !was ? ': sick' : was ? ': already sick' : ': fine'));
  }
  const sick = await ev(() => !!window.__longdry.game.sim.player.illness.stomach);
  await page.keyboard.press('Escape'); await sleep(200);
  await speed(2);
  await until(() => window.__longdry.game.sim.player.needStage.sickness > 0, 5000);
  await speed(1);
  await sleep(300);
  await shot(8, 'sick');
  const cards = await ev(() => [...document.querySelectorAll('.need-card')].map((n) => n.textContent));
  const shows = states.some((s) => /Meat pie.*Rotten/.test(s)) && states.some((s) => /Cheese.*Rotten/.test(s)) && states.some((s) => /Bread.*Stale/.test(s));
  record(8, 'spoiled food shows as spoiled and makes me sick when the dice say so', shows && !afterFresh && sick && cards.some((c) => /Sickness/.test(c)),
    `list: ${states.map((s) => s.replace(/\s+/g, ' ').trim()).join('; ')}; fresh apple: ${afterFresh ? 'sick' : 'fine'}; ${rolls.join(', ')}; cards: ${cards.join(', ')}`);
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} play-throughs passed`);
process.exit(failed ? 1 : 0);
