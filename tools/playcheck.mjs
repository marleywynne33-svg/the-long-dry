/**
 * Plays the real game in headless Chromium and checks the Milestone 1 basics end to end:
 * menu -> new game, walking with WASD, running, sneaking, opening and closing a door with E,
 * pause with Space, speeds 1/2/3, Esc pause menu, auto-pause on focus loss, wheel zoom,
 * the "coming later" keys, keys while paused, Resume, Tab in menus, sliders and checkboxes handing
 * the keyboard back, the debug panel, and a clean console throughout.
 * Usage: node tools/playcheck.mjs      (exit code 1 on any failure)
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = require('playwright');

const port = 9000 + (process.pid % 900);
const server = await startServer(port);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(e.message));
page.on('dialog', (d) => d.accept());
const base = 'http://127.0.0.1:' + port + '/index.html';
let failures = 0;
const results = [];
function check(name, ok, detail = '') {
  results.push((ok ? 'pass ' : 'FAIL ') + name + (detail ? '  (' + detail + ')' : ''));
  if (!ok) failures++;
}
const S = () => page.evaluate(() => {
  const s = window.__longdry, g = s.game;
  const p = g.sim.player;
  return {
    screen: s.screen, x: p.x, y: p.y, mode: p.mode, speed: g.sim.clock.speedIndex, minutes: g.sim.clock.minutes,
    zoom: g.renderer.camera.targetZoom, focus: g.sim.focus ? (g.sim.focus.door ? g.sim.focus.door.name : g.sim.focus.kind) : null,
    doors: g.sim.world.doors.map((d) => d.open), log: [...document.querySelectorAll('.log-line')].map((e) => e.textContent),
    hudHidden: document.querySelector('.hud').hidden, pauseMenu: !!document.querySelector('.menu-screen.dim'),
    debug: !document.querySelector('.debug-panel').hidden, errors: s.errors.length,
  };
});
const hold = async (code, ms) => { await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); };

// 1. Main menu and New game.
await page.goto(base + '?mute=1&seed=check');
await page.waitForFunction(() => window.__longdry && window.__longdry.ready);
let s = await S();
check('main menu shows first, game paused behind it', s.screen === 'menu' && s.speed === 0 && s.hudHidden);
const version = await page.textContent('.version');
check('version and date on the main menu', /Version 0\.\d+\.\d+ [\s\S]*Updated \d/.test(version || ''), version);
await page.click('[data-menu="new"]'); await page.click('.ng-go .btn');
await page.waitForTimeout(300);
s = await S();
check('New game starts play at 1x with the HUD', s.screen === 'game' && s.speed === 1 && !s.hudHidden);
check('intro line in the message log', s.log.some((l) => l.includes('Nobody is coming')));

// 2. Walking: W moves up the screen (north-west in world terms: x and y both fall).
await page.mouse.move(800, 200);
let before = await S();
await hold('KeyW', 700);
s = await S();
check('W walks up the screen', s.y < before.y - 0.4 && s.x < before.x - 0.4, `dx ${(s.x - before.x).toFixed(2)} dy ${(s.y - before.y).toFixed(2)}`);
before = s;
await hold('KeyD', 500);
s = await S();
check('D walks right on screen (+x, -y)', s.x > before.x + 0.2 && s.y < before.y - 0.2);
// Run and sneak speeds.
await page.goto(base + '?scenario=yard&mute=1');
await page.waitForFunction(() => window.__longdry && window.__longdry.ready);
await page.mouse.move(800, 100);
before = await S();
await page.keyboard.down('ShiftLeft');
await hold('KeyA', 600);
await page.keyboard.up('ShiftLeft');
s = await S();
const runDist = Math.hypot(s.x - before.x, s.y - before.y);
before = s;
await hold('KeyD', 600);
s = await S();
const walkDist = Math.hypot(s.x - before.x, s.y - before.y);
check('running covers more ground than walking', runDist > walkDist * 1.5, `run ${runDist.toFixed(2)} walk ${walkDist.toFixed(2)}`);
await page.keyboard.press('KeyC');
await page.waitForTimeout(100);
before = await S();
await hold('KeyA', 600);
s = await S();
const sneakDist = Math.hypot(s.x - before.x, s.y - before.y);
check('C toggles sneaking, slower than walking', s.mode === 'sneak' && sneakDist < walkDist * 0.75, `sneak ${sneakDist.toFixed(2)}`);
await page.keyboard.press('KeyC');

// 3. Doors: from the hall, face the front door and press E twice.
await page.goto(base + '?scenario=verandah&mute=1');
await page.waitForFunction(() => window.__longdry && window.__longdry.ready);
await page.evaluate(() => {
  const g = window.__longdry.game, d = g.sim.world.doors.find((x) => x.name === 'Front door');
  g.sim.player.x = g.sim.player.prevX = d.x + 0.5; g.sim.player.y = g.sim.player.prevY = d.y + 0.7;
  g.sim.player.facing = g.sim.player.prevFacing = -Math.PI / 2;
});
await page.mouse.move(-10, -10);
await page.waitForTimeout(200);
s = await S();
check('facing the front door puts it in focus with a hint', s.focus === 'Front door' && await page.isVisible('.hud-hint'), String(s.focus));
const hint = await page.textContent('.hud-hint');
check('hint reads "E Open front door"', /E\s*Open front door/.test(hint || ''), hint);
const idx = await page.evaluate(() => window.__longdry.game.sim.world.doors.findIndex((x) => x.name === 'Front door'));
await page.keyboard.press('KeyE');
await page.waitForTimeout(500);
s = await S();
check('E opens the door', s.doors[idx] === true);
await page.evaluate(() => { const p = window.__longdry.game.sim.player; p.y = p.prevY = p.y + 0.5; });
await page.waitForTimeout(100);
await page.keyboard.press('KeyE');
await page.waitForTimeout(500);
s = await S();
check('E closes it again', s.doors[idx] === false);

// 4. Pause, speeds, menu, auto-pause, zoom.
await page.keyboard.press('Space');
await page.waitForTimeout(100);
s = await S();
const m0 = s.minutes;
check('Space pauses', s.speed === 0 && await page.isVisible('.hud-pause'));
await page.waitForTimeout(400);
s = await S();
check('time stands still while paused', s.minutes === m0);
await page.keyboard.press('Space');
await page.keyboard.press('Digit3');
await page.waitForTimeout(400);
s = await S();
check('3 sets 20x and time runs fast', s.speed === 3 && s.minutes - m0 > 4, `+${(s.minutes - m0).toFixed(1)} min`);
await page.keyboard.press('Digit1');
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
s = await S();
check('Esc opens the pause menu and pauses', s.pauseMenu && s.speed === 0);
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
s = await S();
check('Esc again closes it and play resumes', !s.pauseMenu && s.speed === 1);
await page.evaluate(() => window.dispatchEvent(new Event('blur')));
await page.waitForTimeout(100);
s = await S();
check('losing focus auto-pauses', s.speed === 0 && /background/.test(await page.textContent('.hud-pause') || ''));
await page.keyboard.press('Space');
const z0 = (await S()).zoom;
await page.mouse.move(800, 450);
await page.mouse.wheel(0, -300);
await page.waitForTimeout(200);
s = await S();
check('mouse wheel zooms in', s.zoom > z0, `${z0.toFixed(2)} -> ${s.zoom.toFixed(2)}`);
await page.mouse.move(1500, 450);
await page.waitForTimeout(400);
const facing = await page.evaluate(() => window.__longdry.game.sim.player.facing);
check('the player turns to face the mouse', Math.abs(facing - -Math.PI / 4) < 0.35, facing.toFixed(2) + ' rad');
// Since Milestone 3, I opens the inventory (and I again closes it).
await page.keyboard.press('KeyI');
await page.waitForTimeout(100);
const invOpen = await page.locator('.window[data-id="inv-you"]').count();
await page.keyboard.press('KeyI');
await page.waitForTimeout(100);
check('I opens the inventory and closes it again', invOpen === 1 && (await page.locator('.window[data-id="inv-you"]').count()) === 0);
const scrolled = await page.evaluate(() => window.scrollY + document.documentElement.scrollTop);
check('page never scrolls', scrolled === 0);

// 5. Keys while paused, the Resume button, keyboard in menus, sliders giving the keyboard back.
await page.keyboard.press('Space');
await page.keyboard.press('KeyE');
await page.keyboard.press('KeyC');
const pending = await page.evaluate(() => { const g = window.__longdry.game; return g.pendingInteract || g.pendingSneak; });
check('E and C do nothing while paused (not even later)', pending === false);
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
await page.keyboard.press('Tab');
const tabbed = await page.evaluate(() => document.activeElement && document.activeElement.tagName);
check('Tab moves through the pause menu buttons', tabbed === 'BUTTON', String(tabbed));
await page.click('.menu-card button:has-text("Settings")');
await page.waitForTimeout(100);
const slider = await page.$('.window input[type="range"]');
if (slider) await slider.click();
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
check('after using a slider, Esc still closes Settings', (await page.$$('.window')).length === 0);
await page.click('.menu-card button:has-text("Resume")');
await page.waitForTimeout(100);
s = await S();
check('Resume carries on even if Space had paused first', !s.pauseMenu && s.speed === 1);

// 6. Debug panel.
await page.goto(base + '?scenario=inside&debug=1&mute=1');
await page.waitForFunction(() => window.__longdry && window.__longdry.ready);
await page.waitForTimeout(600);
s = await S();
check('?debug=1 opens the debug panel', s.debug && /FPS/.test(await page.textContent('.dbg-stats') || ''));
await page.click('.debug-panel input[type="checkbox"]');
const b0 = await S();
await hold('KeyW', 400);
s = await S();
check('after ticking a debug box, W still walks', Math.hypot(s.x - b0.x, s.y - b0.y) > 0.3, `moved ${Math.hypot(s.x - b0.x, s.y - b0.y).toFixed(2)} m`);
await page.keyboard.press('Backquote');
s = await S();
check('` hides it', !s.debug);
fs.mkdirSync(path.join(ROOT, 'shots'), { recursive: true });

check('console stayed clean', problems.length === 0, problems.slice(0, 3).join(' | '));
console.log(results.join('\n'));
console.log(failures ? failures + ' check(s) failed' : 'All ' + results.length + ' checks passed');
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
