/**
 * Milestone 3 play-throughs in headless Chromium, driven with real keys, clicks and drags:
 *   1 search the whole house, 2 put on the backpack, fill it and feel the weight limit,
 *   3 a zombie hit interrupts a search and nothing is lost, 4 what you leave in a cupboard is still
 *   there when you come back, 5 open a tin, eat it and keep the empty can, 6 throw a bottle and draw
 *   a zombie away without being found, 7 the torch shows you further and gets you seen from further,
 *   8 using the inventory never swings your weapon.
 * Each saves shots/play3_<n>_<name>.png and prints pass or FAIL with the evidence.
 * Usage: node tools/playthrough3.mjs [numbers...]     (exit code 1 if any fail)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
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
  await page.goto(`http://127.0.0.1:${port}/index.html?mute=1&seed=play3&${query}`);
  await page.waitForFunction(() => window.__longdry && window.__longdry.ready);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const s = window.__longdry; s.swings = 0;
    s.game.sim.bus.on('attackStart', () => { s.swings++; });
  });
}
const sleep = (ms) => page.waitForTimeout(ms);
/**
 * Wait until a test in the page is true (or the time runs out), so a slow machine only makes a pass slower, never fail:
 * the game runs in real time and a busy browser draws fewer frames, so game time can run behind the clock.
 */
async function until(fn, arg, ms = 6000, every = 60) {
  const t0 = Date.now();
  for (;;) {
    const v = await page.evaluate(fn, arg);
    if (v || Date.now() - t0 > ms) return v;
    await page.waitForTimeout(every);
  }
}
/** Wait until the player's hands are free: nothing queued, no bar filling. */
const idle = (ms = 8000) => until(() => { const p = window.__longdry.game.sim.player; return !p.queue.length && !p.action; }, null, ms);
const shot = (n, name) => page.screenshot({ path: path.join(ROOT, 'shots', `play3_${n}_${name}.png`) });
function record(n, name, ok, detail) {
  results.push({ n, ok });
  console.log(`${ok ? 'pass' : 'FAIL'} ${n} ${name}  (${detail})${page.errors.length ? '  CONSOLE: ' + page.errors.join(' | ') : ''}`);
}
const ev = (fn, arg) => page.evaluate(fn, arg);
const P = () => ev(() => { const p = window.__longdry.game.sim.player; return { x: p.x, y: p.y, facing: p.facing, mode: p.mode, health: p.health, dead: p.dead, speed: p.speed }; });
const inv = () => ev(() => window.__longdry.game.sim.player.inv.map((i) => ({ id: i.id, qty: i.qty, slot: i.slot || null, uid: i.uid, open: !!i.open })));
const screenOf = (x, y, z = 0) => ev(([x, y, z]) => {
  const c = window.__longdry.game.renderer.camera;
  return { x: ((x - y) * 32 * c.scale + c.tx) / c.dpr, y: (((x + y) * 16 - z * 32) * c.scale + c.ty) / c.dpr };
}, [x, y, z]);
const held = new Set();
async function keys(wantKeys) {
  for (const k of [...held]) if (!wantKeys.has(k)) { await page.keyboard.up(k); held.delete(k); }
  for (const k of wantKeys) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
}
async function aim(x, y, z = 0) { const s = await screenOf(x, y, z); await page.mouse.move(s.x, s.y); }

/**
 * Steer toward (x, y) with screen-relative WASD until within `near` metres. The keys give eight
 * directions, so each tick picks between the two either side of the way to go, in proportion, to
 * hold any heading; if the player stops making progress it sidesteps for a moment.
 */
async function steer(x, y, { near = 0.25, timeout = 8000, run = false } = {}) {
  const t0 = Date.now();
  const DIRS = [['KeyD'], ['KeyD', 'KeyS'], ['KeyS'], ['KeyA', 'KeyS'], ['KeyA'], ['KeyA', 'KeyW'], ['KeyW'], ['KeyD', 'KeyW']];
  let lastP = null, lastT = Date.now(), side = 0, tick = 0;
  for (;;) {
    const p = await P();
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    if (d < near || p.dead || Date.now() - t0 > timeout) break;
    if (!lastP || Math.hypot(p.x - lastP.x, p.y - lastP.y) > 0.08) { lastP = p; lastT = Date.now(); }
    else if (Date.now() - lastT > 500) { side = side ? -side : 1; lastT = Date.now(); }
    // Screen heading (x right, y down): world east is down-right, south is down-left.
    const sx = dx - dy, sy = (dx + dy) / 2;
    let a = Math.atan2(sy, sx) + (Date.now() - lastT < 250 && side ? side * 1.2 : 0);
    if (a < 0) a += Math.PI * 2;
    const f = a / (Math.PI / 4), i0 = Math.floor(f) % 8, frac = f - Math.floor(f);
    tick++;
    const pickHigh = ((tick * 0.6180339) % 1) < frac;
    const k = new Set(DIRS[pickHigh ? (i0 + 1) % 8 : i0]);
    if (run) k.add('ShiftLeft');
    await keys(k);
    await aim(x, y);
    await sleep(25);
  }
  await keys(new Set());
}
/**
 * Walk to (x, y). The route is planned in the page on a 0.25 m grid with the player's own size and
 * the game's own collision (the zombies' tile routes treat a tile with any furniture in it as solid,
 * which seals off corners a person can walk into), then followed with the keys.
 */
async function walkTo(x, y, opts = {}) {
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
  for (const [wx, wy] of pts || []) await steer(wx, wy, { near: 0.2, ...opts });
  await steer(x, y, { near: opts.near ?? 0.15 });
}
/** A spot to stand in front of a container: open floor, in reach, nearest the player's side. */
const standFor = (id) => ev(async (id) => {
  const { isFree } = await import('/src/world/collision.js');
  const { segmentBlocked } = await import('/src/world/lineofsight.js');
  const sim = window.__longdry.game.sim, c = sim.containers.get(id), [x0, y0, x1, y1] = c.box;
  const cand = [];
  for (const d of [0.45, 0.6, 0.8, 1.0]) {
    for (const t of [0.5, 0.25, 0.75, 0.05, 0.95, 1.15, -0.15]) {
      cand.push([x0 + (x1 - x0) * t, y1 + d], [x0 + (x1 - x0) * t, y0 - d], [x0 - d, y0 + (y1 - y0) * t], [x1 + d, y0 + (y1 - y0) * t]);
    }
  }
  for (const [x, y] of cand) {
    if (!isFree(sim.world, x, y, 0.28)) continue;
    const nx = Math.max(x0, Math.min(x1, x)), ny = Math.max(y0, Math.min(y1, y));
    if (Math.hypot(nx - x, ny - y) > 1.3) continue;
    if (segmentBlocked(sim.world, x, y, nx + Math.sign(c.x - nx) * 0.05, ny + Math.sign(c.y - ny) * 0.05, 'sound', 0)) continue;
    return [x, y, c.x, c.y, Math.min(1.6, (c.ref && c.ref.height) || 1) * 0.6];
  }
  return null;
}, id);
/** Walk up to a container, point at it and press E; wait for the search (or the panel). */
async function searchIt(id) {
  const s = await standFor(id);
  if (!s) return false;
  await walkTo(s[0], s[1]);
  await aim(s[2], s[3], s[4]);
  await sleep(160);
  if (process.env.DEBUG3) console.log('  ', id, 'stand', s.slice(0, 2).map((v) => v.toFixed(2)).join(','), 'at', Object.values(await P()).slice(0, 2).map((v) => v.toFixed(2)).join(','), 'focus', await ev(() => { const f = window.__longdry.game.sim.focus; return f ? (f.id || (f.door && f.door.name) || f.kind) : null; }), 'target', await ev(() => JSON.stringify(window.__longdry.game.useTarget)));
  await page.keyboard.press('KeyE');
  // The search takes 1.5 s of game time: wait for it to finish rather than a fixed time.
  await until((id) => window.__longdry.game.sim.containers.get(id).searched, id, 4500);
  await idle(3000);
  // Once searched, its panel opens beside yours: wait for it to be drawn.
  await until(() => !!document.querySelector('.window[data-id="inv-box"] .inv-boxsec:not([hidden])'), null, 1500);
  return ev((id) => window.__longdry.game.sim.containers.get(id).searched, id);
}
const closeWindows = async () => { for (let i = 0; i < 3; i++) { if (!(await page.locator('.window').count())) break; await page.keyboard.press('Escape'); await sleep(60); } };
const row = (win, text) => page.locator(`.window[data-id="${win}"] .inv-row`, { hasText: text }).first();
const logLines = () => ev(() => [...document.querySelectorAll('.log-line')].map((n) => n.textContent));

// 1. Search the whole house: walk to every cupboard, drawer, shelf, wardrobe and the fridge, point, E.
if (want(1)) {
  await open('scenario=m3_loot');
  await ev(async () => { const { setAllDoors } = await import('/src/systems/sim.js'); setAllDoors(window.__longdry.game.sim, true); });
  const ids = await ev(() => [...window.__longdry.game.sim.containers.values()].filter((c) => c.roomId && c.roomId.startsWith('house:')).map((c) => c.id));
  const order = await ev((ids) => { const sim = window.__longdry.game.sim; return ids.sort((a, b) => { const A = sim.containers.get(a), B = sim.containers.get(b); return (A.y - B.y) || (A.x - B.x); }); }, ids);
  let found = 0;
  // Walk up to each, point and press E; if the walk fell short, step back up and try once more.
  for (const id of order) { if (!(await searchIt(id))) await searchIt(id); await closeWindows(); }
  const st = await ev((ids) => { const sim = window.__longdry.game.sim; return { searched: ids.filter((id) => sim.containers.get(id).searched).length, items: ids.reduce((n, id) => n + sim.containers.get(id).items.length, 0) }; }, order);
  found = st.items;
  await page.keyboard.press('KeyI'); await sleep(200);
  await shot(1, 'search_house');
  await page.keyboard.press('KeyI');
  const missed = await ev((ids) => ids.filter((id) => !window.__longdry.game.sim.containers.get(id).searched).map((id) => window.__longdry.game.sim.containers.get(id).name + ' ' + id), order);
  record(1, 'search the whole house', st.searched === order.length, `${st.searched} of ${order.length} containers in the house searched by walking up and pressing E; ${found} stacks found${missed.length ? '; missed: ' + missed.join(', ') : ''}`);
}

// 2. Put on the backpack, fill it and feel the weight limit.
if (want(2)) {
  await open('scenario=m3_loot&debug=1');
  await page.keyboard.press('Backquote');
  await ev(async () => { const { setAllDoors } = await import('/src/systems/sim.js'); setAllDoors(window.__longdry.game.sim, true); });
  const wardrobe = await ev(() => [...window.__longdry.game.sim.containers.values()].find((c) => c.roomLocal === 'bedroom2' && c.kind === 'wardrobe').id);
  await searchIt(wardrobe);
  await row('inv-box', 'Backpack').dblclick();
  await until(() => window.__longdry.game.sim.player.inv.some((i) => i.id === 'backpack'), null, 5000);
  await idle();
  await row('inv-you', 'Backpack').click({ button: 'right' });
  await sleep(150);
  await page.locator('.ctx-item', { hasText: 'Put on' }).click();
  await until(() => window.__longdry.game.sim.player.inv.some((i) => i.id === 'backpack' && i.slot), null, 5000);
  await idle();
  const limit = await ev(async () => (await import('/src/systems/inventory.js')).carryLimit(window.__longdry.game.sim));
  const data0 = await ev(() => window.__longdry.game.sim.data.files.player.speeds);
  // Fill it from the shed's worth of heavy things the debug panel puts at your feet.
  await page.keyboard.press('Backquote');
  for (const [id, n] of [['sheet_metal', 2], ['plank', 4], ['jerry_water', 1]]) {
    await page.selectOption('.debug-panel select[aria-label="Item to spawn"]', id).catch(async () => { await page.focus('.debug-panel select[aria-label="Item to spawn"]'); await page.selectOption('.debug-panel select[aria-label="Item to spawn"]', id); });
    await page.fill('.debug-panel input[aria-label="How many"]', String(n));
    await page.locator('.debug-panel button', { hasText: 'Spawn' }).click();
  }
  // Give the keyboard back to the game (the number box had it), hide the panel, open the inventory.
  await ev(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Backquote');
  // Close the wardrobe's panel so the right-hand side shows the floor, then take everything there.
  await closeWindows();
  await page.keyboard.press('KeyI'); await sleep(200);
  await page.locator('.window[data-id="inv-box"] button', { hasText: 'Take all' }).click();
  await sleep(300);
  await idle(40000);
  const load = await ev(async () => { const m = await import('/src/systems/inventory.js'); const L = m.loadInfo(window.__longdry.game.sim); return { kg: L.kg, limit: L.limit, index: L.index, word: L.word, run: L.run }; });
  const words = await page.locator('.inv-load-text').innerText();
  await shot(2, 'backpack_weight');
  await closeWindows();
  // Try to run down the hall: past 125% you cannot, and you are slower.
  await walkTo(63, 55.6);
  const t0 = Date.now(), p0 = await P();
  const modes = new Set();
  await page.keyboard.down('ShiftLeft');
  for (let i = 0; i < 12; i++) { await steer(63, 61.5, { near: 0.3, timeout: 300, run: true }); modes.add((await P()).mode); }
  await page.keyboard.up('ShiftLeft');
  const p1 = await P(), secs = (Date.now() - t0) / 1000;
  p1.speed = Math.hypot(p1.x - p0.x, p1.y - p0.y) / secs;
  p1.mode = [...modes].join('/');
  const walk = data0.walk, slow = walk * 0.75;
  record(2, 'put on the backpack, fill it and feel the weight limit', limit === 18 && load.index >= 2 && !modes.has('run') && p1.speed < walk * 0.9,
    `backpack on: limit ${limit} kg; filled to ${load.kg.toFixed(1)} of ${load.limit} kg, HUD says "${words}"; holding Shift down the hall you only ${p1.mode} at ${p1.speed.toFixed(2)} m/s (walking unladen is ${walk} m/s; x0.75 is ${slow.toFixed(2)})`);
}

// 3. A zombie hit interrupts a search and nothing is lost.
if (want(3)) {
  await open('scenario=m3_interrupt');
  const fridge = await ev(() => [...window.__longdry.game.sim.containers.values()].find((c) => c.kind === 'fridge').id);
  const count = () => ev((id) => { const sim = window.__longdry.game.sim, c = sim.containers.get(id); return { box: c.items.length, searched: c.searched, mine: sim.player.inv.map((i) => i.uid + ':' + i.qty).join(','), hp: sim.player.health, q: sim.player.queue.length }; }, fridge);
  const before = await count();
  const f = await ev((id) => { const c = window.__longdry.game.sim.containers.get(id); return [c.x, c.y]; }, fridge);
  await aim(f[0], f[1], 1); await sleep(100);
  await page.keyboard.press('KeyE');
  // The zombie behind you strikes before the 1.5 s search is done.
  let during = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 3000) {
    const s = await count();
    if (s.hp < before.hp) { during = s; break; }
    await sleep(30);
  }
  await sleep(100);
  const after = await count();
  const lines = await logLines();
  await shot(3, 'interrupted');
  // Deal with it, then search again: the same fridge, decided only now.
  await ev(async () => { const { killZombie } = await import('/src/systems/combat.js'); const s = window.__longdry.game.sim; killZombie(s, s.zombies[0], true); });
  await aim(f[0], f[1], 1); await sleep(100);
  await page.keyboard.press('KeyE');
  // The search takes 1.5 s of game time and starts a little after the key press: wait for it (up to 4 s) instead of a fixed 1.8 s that is only just enough.
  for (let k = 0; k < 40 && !(await count()).searched; k++) await sleep(100);
  const done = await count();
  record(3, 'a zombie hit interrupts a search and nothing is lost', !!during && !after.searched && after.q === 0 && after.mine === before.mine && after.box === 0 && done.searched && done.box > 0 && lines.some((l) => l.includes('stops what you were doing')),
    `hit during the search (health ${before.hp} -> ${after.hp}); the search stopped and changed nothing: fridge still unsearched, what you carry unchanged; log: "${lines.filter((l) => l.includes('stop')).pop() || ''}"; searched again afterwards: ${done.box} things inside`);
}

// 4. What I left in a cupboard is still there when I come back.
if (want(4)) {
  await open('scenario=m3_loot');
  await ev(async () => { const { setAllDoors } = await import('/src/systems/sim.js'); setAllDoors(window.__longdry.game.sim, true); });
  const pantry = await ev(() => [...window.__longdry.game.sim.containers.values()].find((c) => c.furnType === 'pantry').id);
  await searchIt(pantry);
  // Take the first thing, leave the rest, and put the cricket bat in.
  const firstRow = page.locator('.window[data-id="inv-box"] .inv-section .inv-row').first();
  await firstRow.dblclick(); await sleep(200); await idle();
  const batRow = row('inv-you', 'Cricket bat');
  const target = await page.locator('.window[data-id="inv-box"] .inv-section .inv-list[data-drop^="f:"]').boundingBox();
  const b = await batRow.boundingBox();
  await page.mouse.move(b.x + 60, b.y + 12); await page.mouse.down();
  await page.mouse.move(b.x + 160, b.y + 40, { steps: 6 }); await page.mouse.move(target.x + 120, target.y + 30, { steps: 8 }); await page.mouse.up();
  await until((id) => window.__longdry.game.sim.containers.get(id).items.some((i) => i.id === 'cricket_bat'), pantry, 5000);
  await idle();
  const left = await ev((id) => window.__longdry.game.sim.containers.get(id).items.map((i) => i.uid + ':' + i.id + ':' + i.qty).sort().join(','), pantry);
  // Walk away to the far bedroom, then come back.
  const panelGone = { at: null };
  await walkTo(67.5, 61.6);
  panelGone.at = await page.locator('.window[data-id="inv-box"] .inv-boxsec:not([hidden])').count();
  await closeWindows();
  await sleep(500);
  await searchIt(pantry);
  const back = await ev((id) => window.__longdry.game.sim.containers.get(id).items.map((i) => i.uid + ':' + i.id + ':' + i.qty).sort().join(','), pantry);
  const shown = await page.locator('.window[data-id="inv-box"] .inv-section .inv-row').count();
  await shot(4, 'still_there');
  record(4, 'what I left in a cupboard is still there when I return', left === back && left.includes('cricket_bat') && shown > 0 && panelGone.at === 0,
    `left: ${left}; on return: ${back === left ? 'exactly the same' : back}; panel closed when out of reach: ${panelGone.at === 0}; reopened instantly with ${shown} rows`);
}

// 5. Open a tin, eat it and be left with an empty can.
if (want(5)) {
  await open('scenario=m3_kitchen');
  const kitchen = await ev(() => [...window.__longdry.game.sim.containers.values()].filter((c) => c.roomLocal === 'kitchen').map((c) => c.id));
  // Search the kitchen until a tin and an opener are found, taking them.
  let haveTin = false, haveOpener = false;
  for (const id of kitchen) {
    if (haveTin && haveOpener) break;
    await searchIt(id);
    for (const name of ['Can opener', 'Tinned beans', 'Tinned fruit', 'Tinned soup', 'Tinned corned beef']) {
      const r = row('inv-box', name);
      if (await r.count()) {
        await r.dblclick(); await sleep(150); await idle();
        if (name === 'Can opener') haveOpener = true; else haveTin = true;
      }
    }
    await closeWindows();
  }
  await page.keyboard.press('KeyI'); await sleep(200);
  const tin = page.locator('.window[data-id="inv-you"] .inv-row', { hasText: 'Tinned' }).first();
  const tinName = (await tin.locator('.inv-name').innerText()).replace(/\s+×\d+$/, '');
  await tin.click({ button: 'right' }); await sleep(150);
  await page.locator('.ctx-item', { hasText: 'Open and eat' }).click();
  // Opening takes 4 s of game time and eating 4 more: wait for each to happen.
  const opened = !!(await until(() => window.__longdry.game.sim.player.inv.some((i) => i.open) || window.__longdry.game.sim.player.inv.some((i) => i.id === 'empty_can'), null, 9000));
  await until(() => window.__longdry.game.sim.player.inv.some((i) => i.id === 'empty_can'), null, 12000);
  await idle();
  const after = await inv();
  const lines = await logLines();
  await shot(5, 'empty_can');
  record(5, 'open a tin, eat it and be left with an empty can', haveTin && haveOpener && opened && after.some((i) => i.id === 'empty_can'),
    `found a tin and the opener: ${haveTin && haveOpener}; ${tinName} opened after 4 s: ${opened}; now carrying: ${after.filter((i) => !i.slot).map((i) => i.id).join(', ')}; log: "${lines.slice(-1)[0]}"`);
}

// 6. Throw a bottle and draw a zombie away without being found.
if (want(6)) {
  await open('scenario=m3_lure_throw');
  const z0 = await ev(() => { const z = window.__longdry.game.sim.zombies[0]; return { x: z.x, y: z.y }; });
  // Aim well to the east, past the zombie, and let go.
  await aim(70.5, 68.5);
  await page.keyboard.down('KeyG'); await sleep(450);
  await shot(6, 'aim');
  await page.keyboard.up('KeyG');
  let worst = 0, moved = 0, state = '';
  for (let i = 0; i < 40; i++) {
    const z = await ev(() => { const z = window.__longdry.game.sim.zombies[0]; return { x: z.x, y: z.y, d: z.detection, s: z.state }; });
    worst = Math.max(worst, z.d); moved = Math.hypot(z.x - z0.x, z.y - z0.y); state = z.s;
    await sleep(100);
  }
  // While it is busy over there, slip out the front gate: up to it, point at it, E, and through.
  await walkTo(63.5, 73.25, { near: 0.25 });
  await aim(63.5, 74, 0.6); await sleep(150);
  await page.keyboard.press('KeyE');
  await until(() => window.__longdry.game.sim.world.doors.some((d) => d.kind === 'gate' && d.open && Math.hypot(d.x + 0.5 - 63.5, d.y - 74) < 2), null, 3000);
  await sleep(250);
  await walkTo(63.5, 76.5, { near: 0.4 });
  for (let i = 0; i < 10; i++) { const z = await ev(() => window.__longdry.game.sim.zombies[0].detection); worst = Math.max(worst, z); await sleep(100); }
  const p = await P();
  const z = await ev(() => { const z = window.__longdry.game.sim.zombies[0]; return { s: z.state, x: z.x, y: z.y }; });
  await shot(6, 'lured');
  record(6, 'throw a bottle and draw a zombie away without being found', moved > 2 && worst < 1 && z.s !== 'chase' && p.y > 75,
    `it went ${moved.toFixed(1)} m toward the smash (${state}); you got out the gate to y=${p.y.toFixed(1)}; its meter peaked at ${worst.toFixed(2)}, now ${z.s}`);
}

// 7. The torch lets me see further, and gets me noticed from further.
if (want(7)) {
  await open('scenario=m3_night_torch');
  await aim(66.5, 40.0); await sleep(900);
  const dark = await ev(() => { const z = window.__longdry.game.sim.zombies[0]; return { seen: z.seenByPlayer, det: z.detection, s: z.state }; });
  await shot(7, 'torch_off');
  await page.keyboard.press('KeyT');
  let lit = null;
  for (let i = 0; i < 25; i++) { lit = await ev(() => { const z = window.__longdry.game.sim.zombies[0]; return { seen: z.seenByPlayer, det: z.detection, s: z.state }; }); if (lit.det > 0.5) break; await sleep(100); }
  const dist = await ev(() => { const s = window.__longdry.game.sim, z = s.zombies[0]; return Math.hypot(z.x - s.player.x, z.y - s.player.y); });
  await shot(7, 'torch_on');
  record(7, 'the torch lets me see further, and gets me noticed from further', !dark.seen && dark.det === 0 && lit.seen && lit.det > 0.3,
    `${dist.toFixed(1)} m away at night: torch off, you cannot see it (${dark.seen}) and it has not noticed you (${dark.det.toFixed(2)}); torch on, you see it (${lit.seen}) and its meter climbs to ${lit.det.toFixed(2)} (${lit.s})`);
}

// 8. Using the inventory never swings my weapon by accident.
if (want(8)) {
  await open('scenario=m3_loot');
  await ev(async () => { const { setAllDoors } = await import('/src/systems/sim.js'); setAllDoors(window.__longdry.game.sim, true); });
  const fridge = await ev(() => [...window.__longdry.game.sim.containers.values()].find((c) => c.kind === 'fridge').id);
  await searchIt(fridge);
  let clicks = 0;
  const youRows = page.locator('.window[data-id="inv-you"] .inv-row');
  const boxRows = page.locator('.window[data-id="inv-box"] .inv-row');
  await boxRows.first().click(); clicks++;
  await boxRows.first().dblclick(); clicks += 2; await sleep(200); await idle();
  await youRows.first().click(); clicks++;
  // Sort round its three orders, and the filter right round its ten (back to all).
  for (const t of ['Sort', 'Sort', 'Sort', ...Array(10).fill('Filter')]) { await page.locator('.window[data-id="inv-you"] button', { hasText: t }).first().click(); clicks++; }
  await page.locator('.window[data-id="inv-box"] .win-bar').click(); clicks++;
  await page.locator('.window[data-id="inv-you"] .inv-pane').click({ position: { x: 200, y: 380 } }); clicks++;
  const r = await youRows.first().boundingBox();
  await page.mouse.move(r.x + 50, r.y + 10); await page.mouse.down(); await page.mouse.move(r.x + 500, r.y + 30, { steps: 10 }); await page.mouse.up(); clicks++;
  await sleep(200); await idle();
  await youRows.first().click({ button: 'right' }); await sleep(100);
  await page.mouse.click(800, 120); clicks++; // dismissing the menu over the game
  await boxRows.first().click({ button: 'right' }); await sleep(100);
  await page.locator('.ctx-item', { hasText: 'Inspect' }).click(); clicks++;
  await sleep(200);
  const during = await ev(() => window.__longdry.swings);
  await shot(8, 'no_swings');
  await closeWindows();
  await page.mouse.click(800, 600); await sleep(300);
  const after = await ev(() => window.__longdry.swings);
  record(8, 'using the inventory never swings my weapon by accident', during === 0 && after === 1,
    `${clicks} clicks, drags and menu picks in and around the windows: ${during} swings; one click on the game afterwards: ${after - during} swing`);
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} play-throughs passed`);
process.exit(failed ? 1 : 0);
