/**
 * Pictures for the Milestone 6 references: barricade states (26), the Build window with its ghost (27), the skills window with a handbook (28),
 * a secured house (29) and the same place at night with the mains off (30), at 1600 x 900, saved as shots/m6_<n>.png and each put beside its
 * reference in shots/compare_m6_<n>.png. Usage: node tools/m6shots.mjs
 */
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { Session, chromium } from './pt5lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await startServer(6600 + (process.pid % 90));
const browser = await chromium.launch();
const S = new Session(server.address().port, [], ROOT);
const out = (n) => path.join(ROOT, 'shots', `m6_${n}.png`);
const refs = { 26: '26_barricades', '26_close': '26_barricades', 27: '27_build_window', '27_window': '27_build_window', 28: '28_skills_and_book', 29: '29_secured_house', 30: '30_lights_out' };

/** Set what is nailed over some windows and doors: [kind, index, face, [[piece, slot, hpFraction]...], {tarp, spl, hp}]. */
const setBars = (spec) => S.ev((spec) => {
  const w = window.__longdry.game.sim.world;
  for (const win of w.windows) { win.bar = null; win.splinters = 0; win.broken = false; }
  for (const d of w.doors) { d.bar = null; d.splinters = 0; }
  const piece = (k, slot, f = 1) => ({ k, hp: (k === 'metal' ? 250 : 80) * f, max: k === 'metal' ? 250 : 80, slot });
  for (const [kind, i, face, pieces, extra] of spec) {
    const t = kind === 'w' ? w.windows[i] : w.doors[i];
    t.bar = { face, pieces: pieces.map(([k, s, f]) => piece(k, s, f)), tarp: !!(extra && extra.tarp), fallen: 0 };
    if (extra && extra.spl) t.splinters = extra.spl;
    if (extra && extra.hp !== undefined) t.hp = extra.hp;
  }
}, spec);
const place = (x, y, zoom) => S.ev(([x, y, zoom]) => { const g = window.__longdry.game, p = g.sim.player; p.x = p.prevX = x; p.y = p.prevY = y; const c = g.renderer.camera; c.zoom = c.targetZoom = zoom; g.sim.god = true; }, [x, y, zoom]);

// 26: the states a barricade can be in, on the east side of the yard house, at the normal zoom (and once close up).
await S.open(browser, 'scenario=yard&zombies=0&seed=m6shots');
await S.ev(() => { window.__longdry.game.sim.clock.minutes = 11 * 60; });
await setBars([['w', 11, 'W', [['plank', 0], ['plank', 1]]], ['w', 13, 'W', [['metal', 0]]], ['d', 7, 'W', [['plank', 0], ['plank', 1], ['plank', 2]]], ['w', 7, 'S', [['plank', 0]]], ['w', 8, 'S', [], { tarp: true }], ['w', 6, 'S', [['plank', 0, 0.3], ['plank', 1, 0.15]], { spl: 7, hp: 14 }]]);
await place(73, 58, 1.0); await S.sleep(1800);
await S.page.screenshot({ path: out(26) });
await place(73, 58, 1.8); await S.sleep(1500);
await S.page.screenshot({ path: out('26_close') });

// 27: the Build tab with a wall's ghost in the yard.
await S.open(browser, 'scenario=yard&zombies=0&seed=m6shots');
await S.ev(async () => {
  const { giveMaterials } = await import('/src/debug/m6tools.js'); const { setSkillLevel } = await import('/src/systems/skills.js');
  const s = window.__longdry.game.sim; giveMaterials(s); setSkillLevel(s, 'carpentry', 2); s.clock.minutes = 11 * 60;
});
await place(66, 69, 1.3); await S.sleep(600);
await S.page.keyboard.press('KeyB'); await S.sleep(400);
await S.page.locator('.make-tab', { hasText: 'Build' }).click(); await S.sleep(200);
await S.page.locator('.make-row', { hasText: 'Wooden wall' }).first().click(); await S.sleep(300);
await S.page.screenshot({ path: out('27_window') });
await S.page.locator('.make-go').click(); await S.sleep(300);
const g = await S.screenOf(68.5, 71, 0);
await S.page.mouse.move(g.x, g.y); await S.sleep(500);
await S.page.screenshot({ path: out(27) });

// 28: the skills window and a handbook half read.
await S.open(browser, 'scenario=yard&zombies=0&seed=m6shots');
await S.ev(async () => {
  const { makeItem } = await import('/src/entities/items.js'); const { addXp } = await import('/src/systems/skills.js');
  const s = window.__longdry.game.sim, p = s.player;
  const book = makeItem(s, 'book_carpentry_1'); book.read = 0.45; p.inv.push(book);
  addXp(s, 'carpentry', 420); addXp(s, 'blunt', 140); addXp(s, 'sneak', 90); addXp(s, 'fitness', 30); addXp(s, 'strength', 12);
  s.skills.boost.carpentry = 2; s.clock.minutes = 10 * 60;
  window.__bookUid = book.uid;
});
await S.page.keyboard.press('KeyK'); await S.sleep(500);
await S.ev(() => window.__longdry.game.sim.bus.emit('openBook', { uid: window.__bookUid }));
await S.sleep(600);
await S.page.screenshot({ path: out(28) });

// 29 and 30: a secured house on the seventh day, by day and then at night with the mains off.
await S.open(browser, 'scenario=yard&zombies=0&seed=m6shots&power=7');
await S.ev(async () => {
  const { makeItem } = await import('/src/entities/items.js'); const { build } = await import('/src/systems/building.js'); const { setSkillLevel } = await import('/src/systems/skills.js');
  const { putOnFloor } = await import('/src/systems/containers.js'); const { addZombie } = await import('/src/systems/spawn.js');
  const s = window.__longdry.game.sim, p = s.player;
  for (let i = 0; i < 60; i++) p.inv.push(makeItem(s, 'plank'));
  for (const id of ['hammer', 'lighter', 'tarp']) p.inv.push(makeItem(s, id));
  for (let i = 0; i < 3; i++) p.inv.push(makeItem(s, 'nails', { qty: 100 }));
  p.inv.push(makeItem(s, 'generator', { uses: 7 }));
  setSkillLevel(s, 'carpentry', 4);
  const at = (id, spot) => { p.x = p.prevX = spot.x + 0.5; p.y = p.prevY = spot.y - 1.4; const r = build(s, id, spot); if (!r.ok) console.log('build failed', id, JSON.stringify(spot), r.why); };
  for (let x = 71; x < 80; x++) at('fence', { side: 'N', x, y: 69 });
  for (let y = 64; y < 69; y++) at('fence', { side: 'W', x: 80, y });
  at('wall', { side: 'W', x: 71, y: 66 }); at('crate', { x: 71, y: 61, face: 'S' }); at('crate', { x: 72, y: 61, face: 'S' });
  at('campfire', { x: 74, y: 64, face: 'S' }); at('collector', { x: 77, y: 62, face: 'S' }); at('generator', { x: 77, y: 66, face: 'S' });
  const gen = s.world.furniture.find((f) => f.gen); gen.gen.link = 0; gen.gen.on = true; s.bus.emit('generatorChanged', {});
  for (let i = 0; i < 5; i++) putOnFloor(s, makeItem(s, 'plank'), 73.4 + (i % 3) * 0.3, 67.4 + Math.floor(i / 3) * 0.35);
  for (const [x, y] of [[84, 70], [86, 60], [78, 74], [82, 54]]) { const z = addZombie(s, x, y, 0); z.state = 'idle'; z.timer = 9999; }
  // The materials were only for building the scene: take them out of the pack again.
  for (const it of [...p.inv]) if (/^(plank|nails|tarp|hammer|lighter|generator)$/.test(it.id)) p.inv.splice(p.inv.indexOf(it), 1);
  s.stats.planksUp = 19; s.stats.built = 9;
  p.x = p.prevX = 74; p.y = p.prevY = 62;
});
await setBars([['w', 11, 'W', [['plank', 0], ['plank', 1]]], ['w', 13, 'W', [['plank', 0], ['plank', 1], ['plank', 2]]], ['d', 7, 'W', [['plank', 0], ['plank', 1], ['plank', 2]]], ['w', 7, 'S', [['metal', 0]]], ['w', 8, 'S', [], { tarp: true }], ['w', 6, 'S', [['plank', 0], ['plank', 1]]]]);
await S.ev(() => { window.__longdry.game.sim.clock.minutes = 6 * 1440 + 14 * 60; });
await place(74, 62, 1.0); await S.sleep(1800);
await S.page.screenshot({ path: out(29) });
await S.ev(() => { const s = window.__longdry.game.sim; s.clock.minutes = 8 * 1440 + 22 * 60 + 40; const d = window.__longdry.debug; d.flags.sight = false; d.flags.detection = false; d.flags.states = false; d.flags.doors = false; d.flags.noise = true; window.__longdry.game.renderer.overlay = d.overlay; });
await S.sleep(2500);
await S.page.screenshot({ path: out(30) });
console.log('errors', S.page.errors.length ? S.page.errors : 'none');
await browser.close(); server.close();
for (const [n, f] of Object.entries(refs)) execFileSync('node', [path.join(ROOT, 'tools', 'compare.mjs'), out(n), path.join(ROOT, 'reference', f + '.png'), path.join(ROOT, 'shots', `compare_m6_${n}.png`), 'the game', `reference ${f}`], { stdio: 'inherit' });
