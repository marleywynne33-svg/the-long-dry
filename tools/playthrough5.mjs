/**
 * Milestone 5 play-throughs in headless Chromium, driven with real keys and clicks:
 *   1 walk from the Pryor place to Main Street; 2 search the supermarket; 3 force a locked door with a crowbar;
 *   4 save, close the browser completely, reopen, continue; 5 export a save, delete the slot, import it, carry on;
 *   6 permadeath on: die and the save is gone; 7 permadeath off: die and load; 8 the map fills in as I explore and
 *   keeps my marker after a reload; 9 go into one of each kind of building and take a picture of it.
 * Each saves shots/play5_<n>_<name>.png and prints pass or FAIL with the evidence.
 * Usage: node tools/playthrough5.mjs [numbers...]     (exit code 1 if any fail)
 */
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { Session, chromium } from './pt5lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.slice(2).map(Number).filter(Boolean);
const want = (n) => !only.length || only.includes(n);
const port = 6400 + (process.pid % 300);
const server = await startServer(port);
const browser = await chromium.launch();
const results = [];
const S = new Session(port, results, ROOT);
const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), 'pt5-' + name + '-'));
const persistent = (dir) => chromium.launchPersistentContext(dir, { viewport: { width: 1600, height: 900 } });
const simState = () => S.ev(async () => {
  const g = window.__longdry.game, sim = g.sim, p = sim.player;
  return { x: p.x, y: p.y, minutes: sim.clock.minutes, tick: sim.tick, thirst: p.needs.thirst, zombies: sim.zombies.length, searched: [...sim.containers.values()].filter((c) => c.searched).length,
    explored: sim.explored.reduce((n, v) => n + v, 0), markers: sim.markers.length, inv: p.inv.length, slot: g.slot, perma: g.permadeath };
});
const same = (a, b, keys) => keys.every((k) => Math.abs(a[k] - b[k]) < 1e-6);
const slotsNow = () => S.ev(async () => (await window.__longdry.saves.slots()).map((s) => [s.slot, s.status]));
const logLines = () => S.ev(() => [...document.querySelectorAll('.log-line')].map((n) => n.textContent));
const pause = () => S.ev(() => window.__longdry.game.setPaused(true));
const unpause = () => S.ev(() => window.__longdry.game.setPaused(false));

// 1. Walk from the Pryor place to Main Street.
if (want(1)) {
  await S.open(browser, 'scenario=new_town&zombies=0&seed=play5');
  await S.ev(() => { window.__longdry.game.sim.clock.speedIndex = 2; });
  const t0 = Date.now();
  await S.leavePryor();
  for (const [x, y] of [[64, 271.6], [131.5, 271.6], [131.5, 190], [64.5, 187.5], [64.5, 131], [64.5, 124.5], [110, 124.5]]) await S.walkTo(x, y, { near: 0.8 });
  const p = await S.P();
  const place = await S.ev(async () => (await import('/src/systems/places.js')).summaryPlace(window.__longdry.game.sim));
  const st = await simState();
  await S.shot('1_main_street');
  S.record(1, 'walk from the Pryor place to Main Street', p.x > 100 && p.y > 119 && p.y < 128 && !p.dead, `arrived at ${p.x.toFixed(0)},${p.y.toFixed(0)} in ${((Date.now() - t0) / 1000).toFixed(0)} s of real time; the place is "${place}"; ${st.explored} map cells explored`);
}

// 2. Search the supermarket.
if (want(2)) {
  await S.open(browser, 'scenario=m5_foodmart&seed=play5');
  await S.walkTo(163.5, 133.2);
  const door = () => S.ev(() => { const d = window.__longdry.game.sim.world.doors.find((q) => q.name === 'Front door' && Math.abs(q.x - 163) <= 1 && Math.abs(q.y - 134) <= 1); return d ? { open: d.open, locked: d.locked } : null; });
  await S.useDoor('Front door', 163.5, 134, 1);
  const opened = await door();
  await S.walkTo(163.5, 137.5);
  const shelves = await S.ev(() => { const sim = window.__longdry.game.sim, p = sim.player; return [...sim.containers.values()].filter((c) => c.buildingId === 'foodmart' && c.kind === 'aisle').sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 4).map((c) => c.id); });
  let searched = 0, taken = 0;
  for (const id of shelves) {
    if (await S.searchIt(id)) searched++;
    const take = S.page.locator('.window[data-id="inv-box"] button', { hasText: 'Take all' });
    if (await take.count()) { await take.click(); await S.sleep(6000); }
    await S.closeWindows();
  }
  const r = await S.ev((ids) => { const sim = window.__longdry.game.sim, rc = window.__longdry.game.renderer.rc; return { held: sim.player.inv.length, bare: ids.filter((id) => { const c = sim.containers.get(id); return rc.bare(c.ref); }).length, left: ids.reduce((n, id) => n + sim.containers.get(id).items.length, 0) }; }, shelves);
  taken = r.held;
  await S.page.keyboard.press('KeyI'); await S.sleep(300);
  await S.shot('2_supermarket');
  S.record(2, 'search the supermarket', !!opened && opened.open && searched >= 3 && taken > 0, `front door opened with E: ${opened && opened.open}; ${searched} of ${shelves.length} shelves searched; ${taken} things now carried; ${r.bare} shelves drawn bare, ${r.left} things left on them`);
}

// 3. Force a locked door with a crowbar.
if (want(3)) {
  await S.open(browser, 'scenario=m5_foodmart&seed=play5');
  await S.ev(async () => { const { makeItem } = await import('/src/entities/items.js'); const sim = window.__longdry.game.sim; sim.player.inv.push(makeItem(sim, 'crowbar', { cond: 100 })); });
  await S.walkTo(180.5, 131); await S.walkTo(180.5, 155.6); await S.walkTo(174.5, 155.7);
  const find = () => S.ev(() => { const d = window.__longdry.game.sim.world.doors.find((q) => q.name === 'Staff door' && Math.abs(q.x - 174) <= 1 && Math.abs(q.y - 154) <= 1); return d ? { locked: d.locked, open: d.open } : null; });
  const before = await find();
  const menu = await S.menuAt(174.5, 154, 1);
  const lockedLine = menu.find((m) => /Locked/.test(m.text)), forceLine = menu.find((m) => /Force/.test(m.text));
  await S.shot('3_locked_menu');
  if (forceLine) await S.page.locator('.ctx-item', { hasText: 'Force' }).first().click();
  await S.sleep(500);
  const mid = await find();
  await S.sleep(9500);
  const after = await find();
  const noise = await S.ev(() => window.__longdry.events.filter((x) => x.k === 'noise' && x.e.kind === 'forceDoor').map((x) => x.e.radius));
  await S.shot('3_forced');
  S.record(3, 'force a locked door with a crowbar', before && before.locked && !!lockedLine && lockedLine.off && !!forceLine && mid.locked && after && !after.locked && after.open && noise.length >= 1 && noise.every((r) => r === 12), `menu said "${lockedLine && lockedLine.text}" and "${forceLine && forceLine.text}"; still locked after 0.5 s: ${mid.locked}; open after 10 s: ${after && after.open}; noise radii ${noise.join(', ')} m`);
}

// 4. Save, close the browser completely, reopen, continue; everything as left.
if (want(4)) {
  const dir = tmp('save');
  let ctx = await persistent(dir);
  await S.open(ctx, 'seed=play5-save');
  await S.newGameFromMenu({ slot: 1, permadeath: true });
  const hallTable = await S.ev(() => [...window.__longdry.game.sim.containers.values()].find((c) => c.buildingId === 'house' && c.roomLocal === 'hall').id);
  await S.searchIt(hallTable); await S.closeWindows();
  await pause();
  await S.page.keyboard.press('F6'); await S.sleep(1200);
  const a = await simState();
  const note = await S.page.locator('.hud-saved').count();
  await ctx.close();
  ctx = await persistent(dir);
  await S.open(ctx, 'seed=another-seed');
  const hasContinue = await S.page.locator('[data-menu="continue"]').count();
  await S.page.click('[data-menu="continue"]'); await S.sleep(2000);
  const b = await simState();
  await unpause(); await S.sleep(1500);
  const c = await simState();
  await S.shot('4_continued');
  S.record(4, 'save, close the browser completely, reopen and continue', hasContinue === 1 && same(a, b, ['x', 'y', 'minutes', 'tick', 'thirst', 'zombies', 'searched', 'explored', 'inv']) && b.slot === 1 && c.tick > b.tick, `Continue was there: ${hasContinue === 1}; position ${a.x.toFixed(2)},${a.y.toFixed(2)} -> ${b.x.toFixed(2)},${b.y.toFixed(2)}; tick ${a.tick} -> ${b.tick}; ${a.searched} container searched -> ${b.searched}; ${a.zombies} zombies -> ${b.zombies}; runs on afterwards: ${c.tick > b.tick}`);
  await ctx.close();
}

// 5. Export a save, delete the slot, import it, carry on.
if (want(5)) {
  const dir = tmp('export');
  const ctx = await persistent(dir);
  await S.open(ctx, 'seed=play5-export');
  await S.newGameFromMenu({ slot: 2, permadeath: false });
  await S.walkTo(63.5, 249.5); await pause();
  await S.page.keyboard.press('F6'); await S.sleep(1000);
  const a = await simState();
  await S.page.keyboard.press('Escape'); await S.sleep(300);
  await S.page.click('[data-menu="savequit"]'); await S.sleep(1800);
  await S.page.click('[data-menu="load"]'); await S.sleep(500);
  const [download] = await Promise.all([S.page.waitForEvent('download'), S.page.locator('.slot', { hasText: 'Slot 2' }).locator('button', { hasText: 'Export' }).click()]);
  const file = path.join(tmp('file'), download.suggestedFilename());
  await download.saveAs(file);
  const bytes = fs.statSync(file).size;
  await S.page.locator('.slot', { hasText: 'Slot 2' }).locator('button', { hasText: 'Delete' }).click();
  await S.page.locator('button', { hasText: 'Yes, delete' }).click(); await S.sleep(500);
  const afterDelete = await slotsNow();
  await S.page.click('[data-menu="import"]'); await S.sleep(300);
  await S.page.selectOption('.menu-panel select', '3');
  await S.page.setInputFiles('.file-input', file); await S.sleep(1200);
  const flash = await S.page.locator('.menu-flash').first().innerText().catch(() => '');
  await S.page.click('[data-menu="load"]'); await S.sleep(500);
  await S.page.locator('.slot', { hasText: 'Slot 3' }).locator('button', { hasText: 'Load' }).click(); await S.sleep(2200);
  const b = await simState();
  await unpause(); await S.sleep(1200);
  const c = await simState();
  await S.shot('5_imported');
  S.record(5, 'export a save, delete the slot, import it and carry on', afterDelete.find((s) => s[0] === 2)[1] === 'empty' && /Imported into slot 3/.test(flash) && same(a, b, ['x', 'y', 'minutes', 'tick', 'zombies', 'searched', 'explored']) && c.tick > b.tick, `file ${bytes} bytes; slot 2 after delete: ${afterDelete.find((s) => s[0] === 2)[1]}; "${flash}"; position ${a.x.toFixed(2)},${a.y.toFixed(2)} -> ${b.x.toFixed(2)},${b.y.toFixed(2)}; tick ${a.tick} -> ${b.tick}; runs on: ${c.tick > b.tick}`);
  await ctx.close();
}

// 6. Permadeath on: die and the save is gone.
if (want(6)) {
  const ctx = await persistent(tmp('perma'));
  await S.open(ctx, 'seed=play5-perma');
  await S.newGameFromMenu({ slot: 2, permadeath: true });
  await S.page.keyboard.press('F6'); await S.sleep(900);
  const saved = await slotsNow();
  const before = await simState();
  await S.page.keyboard.press('F9'); await S.sleep(500);
  const stillHere = await simState();
  const said = (await logLines()).some((l) => /Permadeath is on/.test(l));
  await S.ev(async () => { const { killPlayer } = await import('/src/systems/health.js'); killPlayer(window.__longdry.game.sim, null); });
  await S.page.waitForSelector('.death-screen', { timeout: 20000 });
  await S.sleep(600);
  const gone = await slotsNow();
  const loadLast = await S.page.locator('.death-buttons button', { hasText: 'Load last save' }).count();
  await S.shot('6_permadeath_on');
  S.record(6, 'permadeath on: die and the save is gone', saved.find((s) => s[0] === 2)[1] === 'ok' && said && stillHere.tick >= before.tick && gone.find((s) => s[0] === 2)[1] === 'empty' && loadLast === 0, `slot 2 before: ${saved.find((s) => s[0] === 2)[1]}, after dying: ${gone.find((s) => s[0] === 2)[1]}; F9 said why: ${said}; "Load last save" offered: ${loadLast}`);
  await ctx.close();
}

// 7. Permadeath off: die and load.
if (want(7)) {
  const ctx = await persistent(tmp('mortal'));
  await S.open(ctx, 'seed=play5-mortal');
  await S.newGameFromMenu({ slot: 3, permadeath: false });
  await S.walkTo(63.5, 250.5); await pause();
  await S.page.keyboard.press('F6'); await S.sleep(900);
  const a = await simState();
  await unpause(); await S.walkTo(63.5, 246.5); await S.sleep(300); await pause();
  const moved = await simState();
  await S.page.keyboard.press('F9'); await S.sleep(2200);
  const viaF9 = await simState();
  await unpause();
  await S.ev(async () => { const { killPlayer } = await import('/src/systems/health.js'); killPlayer(window.__longdry.game.sim, null); });
  await S.page.waitForSelector('.death-screen', { timeout: 20000 });
  const slotAfter = await slotsNow();
  await S.shot('7_permadeath_off_death');
  // Try again would replace the saved game in this slot: it asks first, and Back leaves the save alone.
  const focusedOnLoad = await S.ev(() => /Load last save/.test(document.activeElement && document.activeElement.textContent));
  await S.page.locator('.death-buttons button', { hasText: 'Try again' }).click(); await S.sleep(500);
  const asked = await S.page.locator('.death-note', { hasText: 'still holds your last save' }).count();
  const slotMid = await slotsNow();
  await S.page.locator('.death-buttons button', { hasText: 'Back' }).click(); await S.sleep(600);
  await S.page.locator('.death-buttons button', { hasText: 'Load last save' }).click(); await S.sleep(2200);
  const b = await simState();
  S.record(7, 'permadeath off: die and load', same(a, viaF9, ['x', 'y', 'tick', 'minutes']) && Math.hypot(moved.x - a.x, moved.y - a.y) > 1 && slotAfter.find((s) => s[0] === 3)[1] === 'ok' && same(a, b, ['x', 'y', 'tick', 'minutes', 'zombies']) && focusedOnLoad && asked === 1 && slotMid.find((s) => s[0] === 3)[1] === 'ok', `Load last save had the focus: ${focusedOnLoad}; Try again asked before replacing the save: ${asked === 1}; F9 took me back from y ${moved.y.toFixed(1)} to ${viaF9.y.toFixed(1)} (saved at ${a.y.toFixed(1)}); the save survived my death (${slotAfter.find((s) => s[0] === 3)[1]}); "Load last save" put me at ${b.x.toFixed(2)},${b.y.toFixed(2)}, tick ${b.tick}`);
  await ctx.close();
}

// 8. The map fills in as I explore, and keeps my marker after a reload.
if (want(8)) {
  const ctx = await persistent(tmp('map'));
  await S.open(ctx, 'seed=play5-map');
  await S.newGameFromMenu({ slot: 1, permadeath: true });
  await S.ev(() => { window.__longdry.game.sim.clock.speedIndex = 2; });
  await S.page.keyboard.press('KeyM'); await S.sleep(700);
  const e0 = (await simState()).explored;
  await S.shot('8_map_start');
  await S.page.keyboard.press('KeyM'); await S.sleep(200);
  await S.leavePryor();
  for (const [x, y] of [[64, 271.6], [110, 271.6], [131.5, 271.6], [131.5, 230]]) await S.walkTo(x, y, { near: 0.8 });
  await S.page.keyboard.press('KeyM'); await S.sleep(700);
  const e1 = (await simState()).explored;
  // Right-click the map to add a marker and give it a note.
  const box = await S.page.locator('.map-canvas').boundingBox();
  await S.page.mouse.click(box.x + box.width / 2 + 90, box.y + box.height / 2 - 60, { button: 'right' }); await S.sleep(300);
  await S.page.fill('.marker-editor input[type="text"]', 'Water here');
  await S.page.locator('.marker-editor .marker-pick').nth(2).click();
  await S.page.locator('.marker-editor button', { hasText: 'Save' }).click(); await S.sleep(300);
  await S.shot('8_map_marker');
  await S.page.keyboard.press('KeyM'); await S.sleep(200);
  await pause();
  await S.page.keyboard.press('F6'); await S.sleep(1000);
  const a = await simState();
  const markerA = await S.ev(() => window.__longdry.game.sim.markers.map((m) => [m.note, m.colour, m.shape]));
  await S.open(ctx, 'load=1');
  await S.sleep(800);
  await S.page.keyboard.press('KeyM'); await S.sleep(700);
  const b = await simState();
  const markerB = await S.ev(() => window.__longdry.game.sim.markers.map((m) => [m.note, m.colour, m.shape]));
  await S.shot('8_map_after_reload');
  S.record(8, 'the map fills in as I explore and keeps my marker after a reload', e1 > e0 * 3 && a.markers === 1 && b.markers === 1 && JSON.stringify(markerA) === JSON.stringify(markerB) && b.explored === a.explored, `explored cells ${e0} at the start, ${e1} after walking 90 m; marker ${JSON.stringify(markerA)} -> ${JSON.stringify(markerB)} after a reload; explored ${a.explored} -> ${b.explored}`);
  await ctx.close();
}

// 9. Go into one of each kind of building and take a picture of it.
if (want(9)) {
  await S.open(browser, 'scenario=m5_fullmap&seed=play5&zombies=0');
  const kinds = [['pub', 'pub'], ['foodmart', 'supermarket'], ['servo', 'servo'], ['chemist', 'chemist'], ['clinic', 'clinic'], ['police', 'police'], ['hardware', 'hardware'], ['hall', 'hall'], ['school', 'school'], ['rural', 'farm_store'], ['house_1', 'house'], ['house_9', 'house_south'], ['kerrigan_house', 'farmhouse'], ['kerrigan_shed', 'farm_shed'], ['caravan_1', 'caravan'], ['clubrooms', 'clubrooms'], ['siding_shed', 'siding_shed'], ['silo_office', 'silo_office'], ['tip_shed', 'tip_shed']];
  let inside = 0;
  const missing = [];
  for (const [id, name] of kinds) {
    const spot = await S.ev(async (id) => {
      const { findFreeSpot } = await import('/src/world/collision.js');
      const { roomAt } = await import('/src/world/world.js');
      const g = window.__longdry.game, sim = g.sim, w = sim.world, b = w.buildings.find((q) => q.id === id);
      if (!b) return null;
      const s = findFreeSpot(w, b.x + b.w / 2, b.y + b.h / 2, 0.25, 0, 8);
      const p = sim.player; p.x = p.prevX = s.x; p.y = p.prevY = s.y; g.renderer.snapToPlayer();
      const r = roomAt(w, Math.floor(s.x), Math.floor(s.y), 0);
      return { x: s.x, y: s.y, indoors: r >= 0 && !w.rooms[r].outdoor, building: r >= 0 ? w.buildings[w.rooms[r].building].id : null };
    }, id);
    if (!spot) { missing.push(id); continue; }
    await S.sleep(1100);
    await S.shot('9_' + name);
    if (spot.indoors && spot.building === id) inside++;
  }
  // Each picture beside its reference (21 outside, 22 houses, 23 shops, 24 services; 25 never arrived).
  const refs = { pub: '24_service_interiors', supermarket: '23_shop_interiors', hardware: '23_shop_interiors', chemist: '24_service_interiors', clinic: '24_service_interiors', police: '24_service_interiors', house: '22_house_interiors', house_south: '22_house_interiors', servo: '24_service_interiors', farm_store: '23_shop_interiors' };
  for (const [name, ref] of Object.entries(refs)) execFileSync('node', [path.join(ROOT, 'tools/compare.mjs'), path.join(ROOT, 'shots', `play5_9_${name}.png`), path.join(ROOT, 'reference', ref + '.png'), path.join(ROOT, 'shots', `compare_building_${name}.png`), name, ref]);
  S.record(9, 'go into one of each kind of building', !missing.length && inside === kinds.length, `${inside} of ${kinds.length} places entered and photographed${missing.length ? '; no such building: ' + missing.join(', ') : ''} (shots/play5_9_*.png)`);
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} play-throughs passed`);
process.exit(failed ? 1 : 0);
