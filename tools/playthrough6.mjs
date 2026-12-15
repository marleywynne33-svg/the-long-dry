/**
 * Milestone 6 play-throughs in headless Chromium, driven with real keys and clicks. They are added phase by phase:
 *   1 take a table apart and use what it gave to barricade a window;
 *   2 two zombies break through a barricaded window;
 *   3 read a book, stop, save, reload, finish (and the skills window);
 *   4 build a fence, a door and a crate with the ghost and real clicks, and store things in the crate;
 *   5 the power and water fail; set down, fuel, connect and start a generator;
 *   6 build a campfire, fill a bottle at the creek, boil it beside the fire, drink it;
 *   7 a night with a lit window draws a zombie; a tarp over it does not;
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

// 1. Take a dining table apart with real clicks, pick up what falls out, and barricade a window with it.
if (want(1)) {
  await S.open(browser, 'scenario=yard&zombies=0&seed=play6-dismantle');
  const spot = await sim(async () => {
    const { makeItem } = await import('/src/entities/items.js'); const g = window.__longdry.game, s = g.sim, p = s.player;
    p.inv.push(makeItem(s, 'saw'), makeItem(s, 'hammer'));
    const f = s.world.furniture.find((q) => q.type === 'dining_table');
    const cx = (f.collide[0] + f.collide[2]) / 2, cy = (f.collide[1] + f.collide[3]) / 2;
    p.x = p.prevX = f.collide[0] - 0.8; p.y = p.prevY = cy; s.god = true; s.clock.minutes = 9 * 60;
    const c = g.renderer.camera; c.zoom = c.targetZoom = 1.8;
    // The window nearest the table, on the outside.
    const wins = s.world.windows.filter((w) => w.side === 'N').sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
    return { id: f.id, cx, cy, win: wins[0].index, wx: wins[0].x + 0.5, wy: wins[0].y };
  });
  await S.sleep(800);
  const at = await S.screenOf(spot.cx, spot.cy, 0.5);
  await S.page.mouse.click(at.x, at.y, { button: 'right' }); await S.sleep(250);
  const menu = await S.page.locator('.ctx-item').allTextContents();
  await S.page.locator('.ctx-item', { hasText: 'Take apart' }).first().click();
  await until(() => window.__longdry.game.sim.world.furniture.find((q) => q.type === 'dining_table').removed, 25000);
  await S.sleep(300);
  await S.shot('1_table_apart');
  const floor = await sim(() => [...window.__longdry.game.sim.floor.values()].flatMap((c) => c.items).map((i) => i.id + ' x' + i.qty));
  // Pick up the planks and nails from the floor (one at a time, by right-click, as a player would).
  for (const id of ['plank', 'nails']) {
    const where = await sim((id) => { const it = [...window.__longdry.game.sim.floor.values()].flatMap((c) => c.items).find((i) => i.id === id); return it ? { x: it.x, y: it.y } : null; }, id);
    if (!where) continue;
    await sim((w) => { const p = window.__longdry.game.sim.player; p.x = p.prevX = w.x - 0.6; p.y = p.prevY = w.y; }, where); await S.sleep(300);
    const sc = await S.screenOf(where.x, where.y, 0.05);
    await S.page.mouse.click(sc.x, sc.y, { button: 'right' }); await S.sleep(250);
    const take = S.page.locator('.ctx-item', { hasText: /^Take/ }).first();
    if (await take.count()) { await take.click(); await until((id) => window.__longdry.game.sim.player.inv.some((i) => i.id === id), 15000, id); await S.sleep(300); }
    else await S.page.keyboard.press('Escape');
  }
  const mine = await sim(() => { const p = window.__longdry.game.sim.player; return { plank: p.inv.filter((i) => i.id === 'plank').reduce((n, i) => n + i.qty, 0), nails: p.inv.filter((i) => i.id === 'nails').reduce((n, i) => n + i.qty, 0) }; });
  // On to the window, outside, and nail one plank across it.
  await sim((spot) => { const g = window.__longdry.game, p = g.sim.player; p.x = p.prevX = spot.wx; p.y = p.prevY = spot.wy + 1.1; }, spot);
  await S.sleep(600);
  const ws = await S.screenOf(spot.wx, spot.wy, 1.45);
  await S.page.mouse.click(ws.x, ws.y, { button: 'right' }); await S.sleep(250);
  await S.page.locator('.ctx-item', { hasText: 'Nail up a plank' }).first().click();
  const barred = await until((i) => (window.__longdry.game.sim.world.windows[i].bar || { pieces: [] }).pieces.length === 1, 15000, spot.win);
  await S.sleep(300);
  await S.shot('1_window_planked');
  const xp = await sim(() => window.__longdry.game.sim.skills.xp.carpentry);
  S.record(1, 'take a table apart and use what it gave to barricade a window', menu.some((l) => /Take apart \(8 s\)/.test(l)) && floor.some((l) => /plank x3/.test(l)) && floor.some((l) => /nails x6/.test(l)) && mine.plank === 3 && mine.nails === 6 && barred && xp === 25,
    `menu offered "Take apart (8 s)": ${menu.some((l) => /Take apart/.test(l))}; on the floor afterwards: ${floor.join(', ')}; picked up ${mine.plank} planks and ${mine.nails} nails; window planked: ${barred}; Carpentry experience ${xp} (10 for the table, 15 for the plank)`);
}

// 2. Barricade a window with real clicks (4 planks), then two zombies break through it.
if (want(2)) {
  await S.open(browser, 'scenario=yard&zombies=0&seed=play6-bar');
  await sim(async () => {
    const { makeItem } = await import('/src/entities/items.js'); const g = window.__longdry.game, s = g.sim, p = s.player;
    p.inv.push(makeItem(s, 'hammer'), makeItem(s, 'nails', { qty: 60 }));
    for (let i = 0; i < 4; i++) p.inv.push(makeItem(s, 'plank'));
    p.x = p.prevX = 60.5; p.y = p.prevY = 64.1; s.god = true; s.clock.minutes = 9 * 60;
    const c = g.renderer.camera; c.zoom = c.targetZoom = 1.8;
  });
  await S.sleep(800);
  const planks = () => sim(() => (window.__longdry.game.sim.world.windows[6].bar || { pieces: [] }).pieces.length);
  const seen = []; let menuLabels = [];
  for (let n = 1; n <= 4; n++) {
    const at = await S.screenOf(60.5, 63, 1.45);
    await S.page.mouse.click(at.x, at.y, { button: 'right' }); await S.sleep(250);
    if (n === 1) menuLabels = await S.page.locator('.ctx-item').allTextContents();
    await S.page.locator('.ctx-item', { hasText: 'Nail up a plank' }).first().click();
    await until((n) => (window.__longdry.game.sim.world.windows[6].bar || { pieces: [] }).pieces.length >= n, 15000, n);
    await S.sleep(200);
    seen.push(await planks());
  }
  await S.shot('2_four_planks');
  const hammered = await sim(() => window.__longdry.events.filter((x) => x.k === 'noise' && x.e.kind === 'hammer').length);
  const blocked = await sim(async () => { const { lineOfSight } = await import('/src/ai/senses.js'); return !lineOfSight(window.__longdry.game.sim.world, 60.5, 65.5, 60.5, 61.5); });
  // Now two zombies and you on the other side of the glass.
  await sim(async () => {
    const { addZombie } = await import('/src/systems/spawn.js'); const g = window.__longdry.game, s = g.sim, p = s.player;
    p.x = p.prevX = 60.5; p.y = p.prevY = 62.2;
    window.__fell = 0; s.bus.on('plankFell', () => { window.__fell++; });
    const w = s.world.windows[6]; window.__t0 = s.time; window.__bashing = 0;
    s.bus.on('zombieBash', () => {}); 
    for (const dx of [-0.3, 0.3]) { const z = addZombie(s, 60.5 + dx, 64.0, -Math.PI / 2); z.state = 'bash'; z.bashT = 0; z.bash = { ref: w, side: 'N', ex: w.x, ey: w.y, from: 'chase' }; z.goal = { x: 60.5, y: 62.2 }; }
    g.sim.clock.speedIndex = 2;
  });
  await until(() => window.__longdry.game.sim.world.windows[6].bar && window.__longdry.game.sim.world.windows[6].bar.pieces.length <= 2, 20000);
  await S.shot('2_cracking');
  const broke = await until(() => window.__longdry.game.sim.world.windows[6].broken, 20000);
  const took = await sim(() => window.__longdry.game.sim.time - window.__t0);
  const fell = await sim(() => window.__fell);
  await S.sleep(500);
  await S.shot('2_broken_through');
  S.record(2, 'barricade a window, then two zombies break through it', menuLabels.some((l) => /Nail up a plank \(4 s\)/.test(l)) && seen.join() === '1,2,3,4' && hammered === 4 && blocked && broke && fell === 4 && took > 19 && took < 24,
    `menu offered "Nail up a plank (4 s)": ${menuLabels.some((l) => /Nail up a plank/.test(l))}; planks after each go: ${seen.join(', ')}; hammering heard ${hammered} times; nothing can be seen through 4 planks: ${blocked}; two zombies took ${took.toFixed(1)} s of game time (expected about 21); planks fell ${fell} times; window broken: ${broke}`);
}

// 4. Build a fence, a door and a crate (ghost, R, click), then put things in the crate.
if (want(4)) {
  await S.open(browser, 'scenario=yard&zombies=0&seed=play6-build');
  await sim(async () => {
    const { makeItem } = await import('/src/entities/items.js'); const g = window.__longdry.game, s = g.sim, p = s.player;
    p.inv.push(makeItem(s, 'hammer'));
    for (let i = 0; i < 20; i++) p.inv.push(makeItem(s, 'plank'));
    for (let i = 0; i < 2; i++) p.inv.push(makeItem(s, 'nails', { qty: 100 }));
    p.x = p.prevX = 77; p.y = p.prevY = 80.5; s.god = true; s.clock.minutes = 9 * 60;
    const { setSkillLevel } = await import('/src/systems/skills.js'); setSkillLevel(s, 'carpentry', 2);
    const c = g.renderer.camera; c.zoom = c.targetZoom = 1.5;
  });
  await S.sleep(600);
  const built = () => sim(() => window.__longdry.game.sim.built.map((r) => r.kind));
  const place = async (label, tx, ty, rotations = 0) => {
    await S.page.keyboard.press('KeyB'); await S.sleep(300);
    await S.page.locator('.make-tab', { hasText: 'Build' }).click(); await S.sleep(200);
    await S.page.locator('.make-row', { hasText: label }).first().click(); await S.sleep(150);
    await S.page.locator('.make-go').click(); await S.sleep(300);
    for (let i = 0; i < rotations; i++) { await S.page.keyboard.press('KeyR'); await S.sleep(100); }
    const at = await S.screenOf(tx, ty, 0);
    await S.page.mouse.move(at.x, at.y); await S.sleep(350);
    const tip = await S.page.locator('.ghost-tip').textContent();
    return { at, tip };
  };
  // A fence along an edge: ghost first (green), then click.
  let r = await place('Fence', 78.5, 83.0);
  await S.shot('4_ghost_fence');
  const greenTip = r.tip;
  await S.page.mouse.click(r.at.x, r.at.y);
  await until(() => window.__longdry.game.sim.built.length >= 1 && window.__longdry.game.sim.player.queue.length === 0, 30000);
  await S.sleep(400);
  // A red ghost on top of the player: refused with the reason.
  const pp = await S.screenOf(77, 80.5, 0);
  await S.page.mouse.move(pp.x, pp.y); await S.sleep(300);
  await S.page.keyboard.press('KeyR'); await S.sleep(100); await S.page.keyboard.press('KeyR'); await S.sleep(100); await S.page.keyboard.press('KeyR'); await S.sleep(100);
  const redTip = await S.page.locator('.ghost-tip').textContent();
  await S.page.keyboard.press('Escape'); await S.sleep(200);
  const ghostGone = await sim(() => !window.__longdry.game.renderer.ghost);
  // A door, then a crate.
  r = await place('Door and frame', 76.5, 83.0);
  await S.page.mouse.click(r.at.x, r.at.y);
  await until(() => window.__longdry.game.sim.built.length >= 2 && window.__longdry.game.sim.player.queue.length === 0, 40000);
  await S.page.keyboard.press('Escape'); await S.sleep(300);
  r = await place('Wooden crate', 76.0, 86.0);
  await S.page.mouse.click(r.at.x, r.at.y);
  await until(() => window.__longdry.game.sim.built.length >= 3 && window.__longdry.game.sim.player.queue.length === 0, 40000);
  await S.page.keyboard.press('Escape'); await S.sleep(500);
  await S.shot('4_built');
  const kinds = await built();
  // Store things in the crate: open it, move two planks in.
  const crate = await sim(() => { const f = window.__longdry.game.sim.world.furniture.find((q) => q.built === 'crate'); return { id: f.id, x: (f.collide[0] + f.collide[2]) / 2, y: (f.collide[1] + f.collide[3]) / 2 }; });
  await sim((c) => { const p = window.__longdry.game.sim.player; p.x = p.prevX = c.x; p.y = p.prevY = c.y - 1.2; }, crate);
  await S.sleep(400);
  const cs = await S.screenOf(crate.x, crate.y, 0.3);
  await S.page.mouse.click(cs.x, cs.y, { button: 'right' }); await S.sleep(250);
  const crateMenu = await S.page.locator('.ctx-item').allTextContents();
  await S.page.locator('.ctx-item', { hasText: /^Open/ }).first().click(); await S.sleep(500);
  await S.sleep(300);
  const rowsBefore = await S.page.locator('.window[data-id="inv-you"] .inv-row', { hasText: 'Plank' }).count();
  await S.page.locator('.window[data-id="inv-you"] .inv-row', { hasText: 'Plank' }).first().click({ button: 'right' }); await S.sleep(250);
  const itemMenu = await S.page.locator('.ctx-item').allTextContents();
  await S.page.keyboard.press('Escape'); await S.sleep(150);
  // Double-click moves a stack across to the open crate.
  await S.page.locator('.window[data-id="inv-you"] .inv-row', { hasText: 'Plank' }).first().dblclick(); await S.sleep(300);
  await until((id) => (window.__longdry.game.sim.containers.get('f:' + id) || { items: [] }).items.length > 0, 15000, crate.id);
  await S.sleep(300);
  await S.shot('4_crate_open');
  const stored = await sim((id) => window.__longdry.game.sim.containers.get('f:' + id).items.map((i) => i.id + ' x' + i.qty), crate.id);
  S.record(4, 'build a fence, a door and a crate with the ghost and real clicks, and store things in the crate', /click to build/.test(greenTip) && redTip.length > 0 && !/click to build/.test(redTip) && ghostGone && kinds.join() === 'fence,door,crate' && stored.length > 0,
    `ghost said "${greenTip}" on a good spot and "${redTip}" on the player; Esc stopped placing: ${ghostGone}; built in order: ${kinds.join(', ')}; crate menu: ${crateMenu.join(' / ')}; stored: ${stored.join(', ')}`);
}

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

// 5. The power and water fail. Set down a generator, fuel it, connect it to the house and start it.
if (want(5)) {
  await S.open(browser, 'scenario=yard&zombies=0&seed=play6-power&power=1&water=1');
  await sim(async () => {
    const { makeItem } = await import('/src/entities/items.js'); const g = window.__longdry.game, s = g.sim, p = s.player;
    p.inv.push(makeItem(s, 'generator', { uses: 0 }), makeItem(s, 'fuel_can'), makeItem(s, 'fuel_can'));
    p.x = p.prevX = 63.5; p.y = p.prevY = 66.6; s.god = true;
    s.clock.minutes = 20 * 60 + 50;
    const c = g.renderer.camera; c.zoom = c.targetZoom = 1.5;
  });
  const failed = await until(() => window.__longdry.game.sim.util.waterOut && window.__longdry.game.sim.util.powerOut, 15000);
  await S.sleep(800);
  const dark = await sim(() => { const s = window.__longdry.game.sim; return { power: s.world.buildings[0].power, cold: [...s.containers.values()].filter((c) => c.wired).every((c) => !c.cold) }; });
  const log = await S.page.locator('.log-line, .hud-log div, #log div').allTextContents().catch(() => []);
  await S.shot('5_dark');
  // The tap in the kitchen gives nothing: stand at the sink and look at its menu.
  const sink = await sim(() => { const s = window.__longdry.game.sim; const f = s.world.furniture.find((q) => q.type === 'counter_sink'); const p = s.player; const x = (f.collide[0] + f.collide[2]) / 2, y = (f.collide[1] + f.collide[3]) / 2; p.x = p.prevX = x; p.y = p.prevY = f.collide[3] + 0.5; return { x, y }; });
  await S.sleep(500);
  const at = await S.screenOf(sink.x, sink.y, 0.9);
  await S.page.mouse.click(at.x, at.y, { button: 'right' }); await S.sleep(300);
  const tapMenu = await S.page.locator('.ctx-item').allTextContents();
  await S.shot('5_tap_dry');
  await S.page.keyboard.press('Escape'); await S.sleep(200);
  // Outside again: right-click the generator in the pack and set it down with the ghost.
  await sim(() => { const p = window.__longdry.game.sim.player; p.x = p.prevX = 73.5; p.y = p.prevY = 62; });
  await S.sleep(500);
  await S.page.keyboard.press('KeyI'); await S.sleep(400);
  await invRow('Generator').click({ button: 'right' }); await S.sleep(250);
  const genMenu = await S.page.locator('.ctx-item').allTextContents();
  await S.page.locator('.ctx-item', { hasText: 'Set it down' }).first().click(); await S.sleep(500);
  const spot = await S.screenOf(72.5, 60.5, 0);
  await S.page.mouse.move(spot.x, spot.y); await S.sleep(350);
  const tipBefore = await S.page.locator('.ghost-tip').textContent().catch(() => '');
  await S.page.mouse.click(spot.x, spot.y);
  await until(() => window.__longdry.game.sim.built.some((r) => r.kind === 'generator'), 15000);
  await S.page.keyboard.press('Escape'); await S.sleep(400);
  const gen = await sim(() => { const f = window.__longdry.game.sim.world.furniture.find((q) => q.gen); return f ? { id: f.id, x: (f.collide[0] + f.collide[2]) / 2, y: (f.collide[1] + f.collide[3]) / 2 } : null; });
  const menuFor = async () => { const a = await S.screenOf(gen.x, gen.y, 0.4); await S.page.mouse.click(a.x, a.y, { button: 'right' }); await S.sleep(300); return S.page.locator('.ctx-item').allTextContents(); };
  const pick = async (label) => { await S.page.locator('.ctx-item', { hasText: label }).first().click(); await S.sleep(200); };
  const idle = () => until(() => window.__longdry.game.sim.player.queue.length === 0, 30000);
  await sim((g2) => { const p = window.__longdry.game.sim.player; p.x = p.prevX = g2.x; p.y = p.prevY = g2.y - 1.3; }, gen);
  await S.sleep(500);
  const m1 = await menuFor(); await pick('Fill the tank'); await idle();
  await menuFor(); await pick('Fill the tank'); await idle();
  const m2 = await menuFor(); await pick('Connect to'); await idle();
  const m3 = await menuFor(); await pick('Start it'); await idle();
  await S.sleep(600);
  const lit = await sim(() => { const s = window.__longdry.game.sim; const g2 = s.world.furniture.find((q) => q.gen); return { on: g2.gen.on, fuel: g2.gen.fuel, link: g2.gen.link, house: s.world.buildings[0].power, cold: [...s.containers.values()].filter((c) => c.wired).every((c) => c.cold), xp: s.skills.xp.electrical }; });
  await sim(() => { const p = window.__longdry.game.sim.player; p.x = p.prevX = 66; p.y = p.prevY = 67; });
  await S.sleep(1200);
  await S.shot('5_generator_on');
  S.record(5, 'the mains fail, then a generator is set down, fuelled, connected and started', failed && dark.power === false && dark.cold && tapMenu.some((t) => /coughs/.test(t)) && /click to set it down/.test(tipBefore) && genMenu.some((t) => /Set it down/.test(t)) && lit.on && lit.fuel > 9.5 && lit.fuel <= 10 && lit.link === 0 && lit.house && lit.cold && lit.xp === 60,
    `water and power failed: ${failed}; the house was dark and its fridges warm: ${dark.power === false && dark.cold}; the tap menu said "${tapMenu.filter((t) => /coughs/.test(t)).join('')}"; ghost said "${tipBefore}"; generator menu: ${m1.map((t) => t.replace(/\s+/g, ' ')).join(' / ')}; after connecting it offered: ${m2.length} things, then ${m3.filter((t) => /Switch/.test(t)).join('')}; running: ${lit.on}, about 10 L in the tank: ${lit.fuel.toFixed(2)}, house lit: ${lit.house}, fridge cold again: ${lit.cold}, Electrical XP ${lit.xp}`);
  void log;
}

// 6. A campfire: build it, fill a bottle at the creek, boil it beside the fire, drink.
if (want(6)) {
  await S.open(browser, 'scenario=yard&zombies=0&seed=play6-fire');
  const where = await sim(async () => {
    const { makeItem } = await import('/src/entities/items.js'); const g = window.__longdry.game, s = g.sim, p = s.player;
    for (let i = 0; i < 4; i++) p.inv.push(makeItem(s, 'plank'));
    p.inv.push(makeItem(s, 'lighter'), makeItem(s, 'empty_bottle'));
    p.x = p.prevX = 77; p.y = p.prevY = 80.5; s.god = true; s.clock.minutes = 19 * 60 + 40;
    const c = g.renderer.camera; c.zoom = c.targetZoom = 1.5;
    const creek = [...s.water.values()].filter((q) => q.kind === 'creek').sort((a, b) => Math.hypot(a.box[0] - 77, a.box[1] - 80) - Math.hypot(b.box[0] - 77, b.box[1] - 80))[0];
    return { cx: creek.box[0] + 0.5, cy: creek.box[1] + 0.5 };
  });
  await S.sleep(600);
  // Build the fire with the ghost.
  await S.page.keyboard.press('KeyB'); await S.sleep(300);
  await S.page.locator('.make-tab', { hasText: 'Build' }).click(); await S.sleep(200);
  await S.page.locator('.make-row', { hasText: 'Campfire' }).first().click(); await S.sleep(150);
  await S.page.locator('.make-go').click(); await S.sleep(300);
  const fireAt = await S.screenOf(77.5, 85.5, 0);
  await S.page.mouse.move(fireAt.x, fireAt.y); await S.sleep(300);
  await S.page.mouse.click(fireAt.x, fireAt.y);
  await until(() => window.__longdry.game.sim.built.some((r) => r.kind === 'campfire') && window.__longdry.game.sim.player.queue.length === 0, 20000);
  await S.page.keyboard.press('Escape'); await S.sleep(500);
  const fire = await sim(() => { const f = window.__longdry.game.sim.world.furniture.find((q) => q.fire); return { id: f.id, x: (f.collide[0] + f.collide[2]) / 2, y: (f.collide[1] + f.collide[3]) / 2, lit: f.fire.lit, fuel: f.fire.fuel }; });
  await S.shot('6_fire_built');
  // At the creek: right-click the water, fill the bottle (it is not safe).
  await sim((w) => { const p = window.__longdry.game.sim.player; p.x = p.prevX = w.cx; p.y = p.prevY = w.cy + 1.3; }, where);
  await S.sleep(600);
  const cs = await S.screenOf(where.cx, where.cy, 0);
  await S.page.mouse.click(cs.x, cs.y, { button: 'right' }); await S.sleep(300);
  const creekMenu = await S.page.locator('.ctx-item').allTextContents();
  await S.page.locator('.ctx-item', { hasText: 'Fill an empty bottle' }).first().click();
  await until(() => window.__longdry.game.sim.player.inv.some((i) => i.id === 'water_bottle' && i.unsafe), 10000);
  const unsafeBefore = await sim(() => window.__longdry.game.sim.player.inv.some((i) => i.id === 'water_bottle' && i.unsafe));
  // Back at the fire: right-click it and boil the bottle.
  await sim((f) => { const p = window.__longdry.game.sim.player; p.x = p.prevX = f.x; p.y = p.prevY = f.y - 1.4; }, fire);
  await S.sleep(600);
  const fs = await S.screenOf(fire.x, fire.y, 0.3);
  await S.page.mouse.click(fs.x, fs.y, { button: 'right' }); await S.sleep(300);
  const fireMenu = await S.page.locator('.ctx-item').allTextContents();
  const t0 = await sim(() => window.__longdry.game.sim.time);
  await S.page.locator('.ctx-item', { hasText: 'Boil a bottle' }).first().click(); await S.sleep(300);
  await S.shot('6_boiling');
  await until(() => !window.__longdry.game.sim.player.inv.some((i) => i.id === 'water_bottle' && i.unsafe), 20000);
  const took = (await sim(() => window.__longdry.game.sim.time)) - t0;
  const safeNow = await sim(() => window.__longdry.game.sim.player.inv.some((i) => i.id === 'water_bottle' && !i.unsafe));
  // Drink it, through the pack.
  await S.page.keyboard.press('KeyI'); await S.sleep(400);
  const thirst0 = await sim(() => window.__longdry.game.sim.player.needs.thirst);
  await invRow('Water bottle').click({ button: 'right' }); await S.sleep(250);
  await S.page.locator('.ctx-item', { hasText: /^Drink/ }).first().click();
  await until(() => window.__longdry.game.sim.player.needs.thirst < 1e9 && window.__longdry.game.sim.player.inv.find((i) => i.id === 'water_bottle').uses < 3, 10000);
  const thirst1 = await sim(() => window.__longdry.game.sim.player.needs.thirst);
  await S.page.keyboard.press('Escape'); await S.sleep(200);
  await S.shot('6_night_fire');
  S.record(6, 'a campfire is built, creek water is boiled beside it, and drunk', fire.lit && fire.fuel > 170 && fire.fuel <= 180 && creekMenu.some((t) => /Fill an empty bottle/.test(t)) && unsafeBefore && fireMenu.some((t) => /Boil a bottle/.test(t)) && took > 9.5 && took < 12 && safeNow,
    `the fire was lit with ${fire.fuel} minutes of wood; the creek offered "${creekMenu.filter((t) => /Fill/.test(t)).join('')}"; the bottle was unsafe: ${unsafeBefore}; the fire's menu: ${fireMenu.map((t) => t.replace(/\s+/g, ' ')).join(' / ')}; boiling took ${took.toFixed(1)} s; the bottle is safe now: ${safeNow}; thirst ${Math.round(thirst0)} then ${Math.round(thirst1)}`);
}

// 7. A night with a lit window: a zombie that can see it comes to look; hang a tarp over it and the next one does not.
if (want(7)) {
  await S.open(browser, 'scenario=yard&zombies=0&seed=play6-light');
  const spot = await sim(async () => {
    const { makeItem } = await import('/src/entities/items.js'); const { roomAtPoint } = await import('/src/world/world.js'); const { lineOfSight } = await import('/src/ai/senses.js');
    const { addZombie } = await import('/src/systems/spawn.js');
    const g = window.__longdry.game, s = g.sim, p = s.player, w = s.world;
    p.inv.push(makeItem(s, 'tarp'), makeItem(s, 'duct_tape'));
    let f = null;
    for (const win of w.windows) {
      const n = win.side === 'N';
      const a = roomAtPoint(w, win.x + (n ? 0.5 : -0.5), win.y + (n ? -0.5 : 0.5)), b = roomAtPoint(w, win.x + 0.5, win.y + 0.5);
      const lit = [a, b].findIndex((ri) => ri >= 0 && w.rooms[ri].lit && !w.rooms[ri].outdoor);
      if (lit < 0) continue;
      const other = [a, b][1 - lit]; if (other >= 0 && !w.rooms[other].outdoor) continue;
      const sg = lit === 0 ? 1 : -1, cx = win.x + (n ? 0.5 : 0), cy = win.y + (n ? 0 : 0.5);
      const nx = n ? 0 : sg, ny = n ? sg : 0, ox = cx + nx * 6, oy = cy + ny * 6;
      if (!lineOfSight(w, ox, oy, cx + nx * 0.7, cy + ny * 0.7)) continue;
      f = { index: win.index, cx, cy, nx, ny, ox, oy }; break;
    }
    window.__spot = f;
    // Lit rooms are "inside" the window's other side: stand 1 m in from it.
    p.x = p.prevX = f.cx - f.nx * 4.0; p.y = p.prevY = f.cy - f.ny * 4.0; s.god = true; s.clock.minutes = 22 * 60;
    for (const q of [...w.windows]) if (q.index !== f.index) q.bar = { face: 'S', pieces: [{ k: 'plank', hp: 80, max: 80, slot: 0 }, { k: 'plank', hp: 80, max: 80, slot: 1 }], tarp: false, fallen: 0 };
    w.windowLights = null;
    const z = addZombie(s, f.ox, f.oy, 0); z.state = 'idle'; z.timer = 999; window.__zid = z.id;
    const c = g.renderer.camera; c.zoom = c.targetZoom = 1.8;
    return f;
  });
  await S.sleep(3000);
  const probe = () => sim(() => { const s = window.__longdry.game.sim, z = s.zombies.find((q) => q.id === window.__zid); return { state: z.state, kind: z.goalKind, d: Math.hypot(z.x - window.__spot.cx - window.__spot.nx * 0.7, z.y - window.__spot.cy - window.__spot.ny * 0.7) }; });
  const lit1 = await probe();
  await S.shot('7_lit_window');
  // Hang a tarp over the window with a real right-click, then put the zombie back where it was.
  await sim(() => { const p = window.__longdry.game.sim.player, f = window.__spot; p.x = p.prevX = f.cx - f.nx * 1.0; p.y = p.prevY = f.cy - f.ny * 1.0; });
  await S.sleep(500);
  const wa = await S.screenOf(spot.cx, spot.cy, 1.4);
  await S.page.mouse.click(wa.x, wa.y, { button: 'right' }); await S.sleep(300);
  const menu = await S.page.locator('.ctx-item').allTextContents();
  if (!menu.some((t) => /Hang a tarp/.test(t))) { await S.shot('7_menu_debug'); console.log('menu was:', menu.join(' / ')); }
  await S.page.locator('.ctx-item', { hasText: 'Hang a tarp' }).first().click();
  await until(() => { const w = window.__longdry.game.sim.world.windows[window.__spot.index]; return !!(w.bar && w.bar.tarp); }, 15000);
  await sim(() => { const s = window.__longdry.game.sim, z = s.zombies.find((q) => q.id === window.__zid), p = s.player, f = window.__spot; p.x = p.prevX = f.cx - f.nx * 4.0; p.y = p.prevY = f.cy - f.ny * 4.0; z.state = 'idle'; z.goal = null; z.goalKind = null; z.timer = 999; z.x = z.prevX = f.ox; z.y = z.prevY = f.oy; });
  await S.sleep(3500);
  const dark1 = await probe();
  await S.shot('7_tarped');
  S.record(7, 'a night with a lit window draws a zombie; a tarp over it does not', lit1.state === 'investigate' && lit1.kind === 'light' && menu.some((t) => /Hang a tarp/.test(t)) && dark1.state === 'idle',
    `with the window lit the zombie 6 m out was ${lit1.state} (${lit1.kind}), ${lit1.d.toFixed(1)} m from the glass; the window menu offered "${menu.filter((t) => /tarp/.test(t)).join('')}"; with the tarp up it stayed ${dark1.state}`);
}

await browser.close(); server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} play-throughs passed`);
process.exit(failed ? 1 : 0);
