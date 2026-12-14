/**
 * Milestone 2 play-throughs in headless Chromium, driven with real keys and clicks:
 *   1 sneak past one, 2 lure one away with a shout, 3 beat one with the bat, 4 eight overwhelm a
 *   player who stands and fights, 5 escape eight by running and using doors, 6 a closed door holds
 *   for a while then breaks, 7 die, try again and everything resets.
 * Each saves a screenshot to shots/play_<n>_<name>.png and prints pass or FAIL with the evidence.
 * Usage: node tools/playthrough.mjs [numbers...]     (exit code 1 if any fail)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.slice(2).map(Number).filter(Boolean);
const port = 5000 + (process.pid % 900);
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
  await page.goto(`http://127.0.0.1:${port}/index.html?mute=1&seed=play&${query}`);
  await page.waitForFunction(() => window.__longdry && window.__longdry.ready);
  await page.waitForTimeout(300);
}

const S = () => page.evaluate(() => {
  const s = window.__longdry, g = s.game, sim = g.sim, p = sim.player;
  return {
    screen: s.screen, t: sim.time,
    p: { x: p.x, y: p.y, health: p.health, dead: p.dead, down: p.down, stamina: p.stamina, weapon: p.weapon && p.weapon.type },
    z: sim.zombies.map((z) => ({ id: z.id, x: z.x, y: z.y, state: z.state, health: z.health, detection: z.detection, seen: z.seenByPlayer })),
    doors: Object.fromEntries(sim.world.doors.map((d) => [d.name, { open: d.open, hp: d.hp, broken: d.broken }])),
    kills: sim.stats.kills, log: sim.log.map((l) => l.text),
  };
});
const screenOf = (x, y, z = 0) => page.evaluate(([x, y, z]) => {
  const c = window.__longdry.game.renderer.camera;
  return { x: ((x - y) * 32 * c.scale + c.tx) / c.dpr, y: (((x + y) * 16 - z * 32) * c.scale + c.ty) / c.dpr };
}, [x, y, z]);
const sleep = (ms) => page.waitForTimeout(ms);
const held = new Set();
async function keys(want) {
  for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
  for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
}
async function aim(x, y, z = 0) { const s = await screenOf(x, y, z); await page.mouse.move(s.x, s.y); }

/** Steer the player toward (x, y) with screen-relative WASD until within `near` metres. */
async function walkTo(x, y, { run = false, near = 0.35, timeout = 15000, lookAt = null } = {}) {
  const t0 = Date.now();
  for (;;) {
    const s = await S();
    if (s.p.dead) break;
    const dx = x - s.p.x, dy = y - s.p.y, d = Math.hypot(dx, dy);
    if (d < near || Date.now() - t0 > timeout) break;
    const sx = dx - dy, sy = (dx + dy) / 2, l = Math.hypot(sx, sy) || 1;
    const want = new Set();
    if (sx / l > 0.38) want.add('KeyD'); if (sx / l < -0.38) want.add('KeyA');
    if (sy / l > 0.38) want.add('KeyS'); if (sy / l < -0.38) want.add('KeyW');
    if (run) want.add('ShiftLeft');
    await keys(want);
    const look = lookAt || [x, y];
    await aim(look[0], look[1]);
    await sleep(40);
  }
  await keys(new Set());
}

/** Fight: face the nearest zombie, swing when it is in reach, stomp it when it is down. */
async function fight(seconds, { standStill = true } = {}) {
  const t0 = Date.now();
  while (Date.now() - t0 < seconds * 1000) {
    const s = await S();
    if (s.p.dead || s.screen === 'dead') return;
    const live = s.z.filter((z) => z.state !== 'dead');
    if (!live.length) return;
    live.sort((a, b) => Math.hypot(a.x - s.p.x, a.y - s.p.y) - Math.hypot(b.x - s.p.x, b.y - s.p.y));
    const z = live[0], d = Math.hypot(z.x - s.p.x, z.y - s.p.y);
    const sc = await screenOf(z.x, z.y, z.state === 'down' ? 0.2 : 0.9); // on the body, as a player would click
    await page.mouse.move(sc.x, sc.y);
    if (z.state === 'down' && d < 1.1) await page.keyboard.press('KeyF');
    else if (d < 1.65) { await page.mouse.down(); await page.mouse.up(); }
    if (!standStill && d < 1.0) { await keys(new Set(['KeyW'])); await sleep(60); await keys(new Set()); }
    await sleep(70);
  }
}

async function shot(n, name) { await page.screenshot({ path: path.join(ROOT, 'shots', `play_${n}_${name}.png`) }); }
function record(n, name, ok, detail) { results.push({ n, name, ok, detail }); console.log((ok ? 'pass ' : 'FAIL ') + n + ' ' + name + '  (' + detail + ')'); }
const want = (n) => !only.length || only.includes(n);

// 1. Sneak past one zombie: behind it, crouched, to the far side of the yard.
if (want(1)) {
  await open('scenario=m2_sneak');
  let worst = 0;
  const watch = async () => { const s = await S(); worst = Math.max(worst, s.z[0].detection); return s; };
  // Keep about 3 m behind it: sneaking steps carry 2 m.
  for (const [x, y] of [[61, 68.1], [64.5, 67.9], [67.5, 67.9], [71, 68.3]]) { await walkTo(x, y, { near: 0.45, lookAt: [x + 3, y - 3] }); await watch(); }
  const s = await watch();
  await shot(1, 'sneak');
  const z = s.z[0];
  // The same route walking instead of sneaking: footsteps carry 5 m, so it hears and turns.
  await open('scenario=m2_sneak');
  await page.keyboard.press('KeyC');
  let noticed = false;
  for (const [x, y] of [[61, 68.1], [64.5, 67.9], [67.5, 67.9], [71, 68.3]]) {
    await walkTo(x, y, { near: 0.45, lookAt: [x + 3, y - 3] });
    const w = await S();
    if (w.z[0].state !== 'idle') noticed = true;
  }
  record(1, 'sneak past one zombie', s.p.x > 70 && z.state !== 'chase' && worst < 1 && noticed, `sneaking: got to x=${s.p.x.toFixed(1)}, zombie ${z.state}, its meter peaked at ${worst.toFixed(2)}; walking the same route instead, it ${noticed ? 'heard and turned' : 'did not notice either'}`);
}

// 2. Lure one away: it stands at the front gate looking out at the road. From just inside the open
//    front door you shout, shut the door and slip off down the hall. It leaves the gate and comes
//    to the house to find where the shout came from.
if (want(2)) {
  await open('scenario=m2_lure');
  const before = (await S()).z[0];
  await aim(63.5, 63.3); await sleep(150);
  await page.keyboard.press('KeyQ');
  await sleep(120);
  await page.keyboard.press('KeyE');                        // shut the front door
  let worst = 0;
  const track = async () => { const s = await S(); worst = Math.max(worst, s.z[0].detection); return s; };
  await walkTo(62.5, 55.5, { near: 0.5, lookAt: [62.5, 52] }); await track();
  for (let i = 0; i < 10; i++) { await sleep(500); await track(); }
  const after = await track();
  await shot(2, 'lure');
  const z = after.z[0];
  const moved = Math.hypot(z.x - before.x, z.y - before.y);
  record(2, 'lure one away with a shout', moved > 5 && z.state !== 'chase' && worst < 1 && !after.doors['Front door'].open, `front door shut behind the shout; it left the gate, walked ${moved.toFixed(1)} m to the house and is now ${z.state}; its meter peaked at ${worst.toFixed(2)}`);
}

// 3. Beat one with the bat.
if (want(3)) {
  await open('scenario=m2_duel');
  let shotTaken = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    await fight(0.4);
    const s = await S();
    if (!shotTaken && s.z[0].health < 70) { await shot(3, 'bat_mid'); shotTaken = true; }
    if (s.z[0].state === 'dead' || s.p.dead) break;
  }
  await sleep(600);
  await shot(3, 'bat');
  const s = await S();
  record(3, 'beat one with the bat', s.z[0].state === 'dead' && !s.p.dead, `zombie ${s.z[0].state}, player health ${Math.round(s.p.health)}, kills ${s.kills}`);
}

// 4. Eight overwhelm a player who stands and fights.
if (want(4)) {
  await open('scenario=m2_horde8');
  await fight(40);
  await sleep(1000);
  const s = await S();
  await page.waitForFunction(() => window.__longdry.screen === 'dead', null, { timeout: 15000 }).catch(() => {});
  await sleep(400);
  await shot(4, 'overwhelmed');
  const s2 = await S();
  record(4, 'eight overwhelm a player who stands and fights', s.p.dead && s2.screen === 'dead', `died after ${s.t.toFixed(1)} s having put down ${s.kills}; death screen ${s2.screen === 'dead' ? 'shown' : 'missing'}`);
}

// 5. Escape eight by running and using doors: in the front door, shut it, out the back, shut it.
if (want(5)) {
  await open('scenario=m2_escape8');
  // The front door is the north edge of tile (63, 63); the back door the north edge of (62, 52).
  // Since Milestone 3, E acts on what the mouse points at, so point at each door when using it.
  await walkTo(63.5, 63.72, { run: true, near: 0.25 });                // onto the verandah, right at the door
  await aim(63.5, 63, 1); await sleep(150); await page.keyboard.press('KeyE'); await sleep(250);
  // Past the swing of the leaf but still within reach (about 1.1 to 1.35 m from the door).
  await walkTo(63.5, 61.8, { run: true, near: 0.12 });                 // through, clear of the swing
  await aim(63.5, 63, 1); await sleep(380); await page.keyboard.press('KeyE'); await sleep(150); // turn round first
  const shut1 = (await S()).doors['Front door'];
  await walkTo(62.5, 52.75, { run: true, near: 0.3 });                 // down the hall to the back door
  await aim(62.5, 52, 1); await sleep(150); await page.keyboard.press('KeyE'); await sleep(250);
  await walkTo(62.5, 50.8, { run: true, near: 0.12 });
  await aim(62.5, 52, 1); await sleep(380); await page.keyboard.press('KeyE'); await sleep(150);
  await walkTo(57.5, 42.5, { run: true, near: 0.6 });                  // across the back yard
  await walkTo(56.5, 41.0, { near: 0.5 });
  await sleep(4000);
  await shot(5, 'escape');
  const s = await S();
  const near = s.z.filter((z) => z.state !== 'dead' && Math.hypot(z.x - s.p.x, z.y - s.p.y) < 6).length;
  const chasing = s.z.filter((z) => z.state === 'chase' && z.seen).length;
  record(5, 'escape eight by running and using doors', !s.p.dead && near === 0, `${s.p.dead ? 'dead' : 'alive'} with health ${Math.round(s.p.health)}; front door shut behind you: ${!shut1.open}; ${near} within 6 m, ${chasing} chasing in view; front door ${s.doors['Front door'].broken ? 'broken' : 'held'}, back door ${s.doors['Back door'].broken ? 'broken' : 'held'}`);
}

// 6. A closed door holds for a while, then breaks.
if (want(6)) {
  await open('scenario=m2_door_bash');
  await sleep(3500);
  const mid = await S();
  await shot(6, 'door_holding');
  await page.waitForFunction(() => window.__longdry.game.sim.world.doors.find((d) => d.name === 'Front door').broken, null, { timeout: 30000 }).catch(() => {});
  const end = await S();
  await sleep(800);
  await shot(6, 'door_broken');
  const d = end.doors['Front door'];
  record(6, 'a closed door holds for a while, then breaks', !mid.doors['Front door'].broken && mid.doors['Front door'].hp < 120 && d.broken && end.t > 5, `after ${mid.t.toFixed(1)} s it had ${mid.doors['Front door'].hp} of 120 left; it broke at ${end.t.toFixed(1)} s`);
}

// 7. Die, try again, and everything resets cleanly.
if (want(7)) {
  await open('scenario=m2_horde8');
  const start = () => page.evaluate(() => JSON.stringify(window.__longdry.game.sim.startState));
  const first = await start();
  await page.waitForFunction(() => window.__longdry.screen === 'dead', null, { timeout: 40000 }).catch(() => {});
  await sleep(300);
  await shot(7, 'death_screen');
  await page.click('.death-card button:has-text("Try again")');
  await sleep(500);
  const again = await S();
  const second = await start();
  await shot(7, 'try_again');
  const zLive = again.z.filter((z) => z.state !== 'dead').length;
  const ok = again.screen === 'game' && !again.p.dead && again.p.health === 100 && again.kills === 0 && zLive === 8 && again.t < 1.5;
  record(7, 'die, try again, and everything resets', ok && first === second, `screen ${again.screen}, health ${again.p.health}, ${zLive} zombies, started in ${first === second ? 'the same' : 'different'} places, kills ${again.kills}, clock ${again.t.toFixed(1)} s in`);
}

const errors = page ? page.errors : [];
console.log(results.filter((r) => r.ok).length + ' of ' + results.length + ' play-throughs passed' + (errors.length ? '; console errors: ' + errors.slice(0, 3).join(' | ') : '; console clean'));
await browser.close();
server.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
