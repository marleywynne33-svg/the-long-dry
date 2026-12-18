/**
 * Helpers for the Milestone 5 play-throughs (tools/playthrough5.mjs): a Chromium session driven with real keys
 * and clicks, walking along routes the game's own collision allows, searching containers, and reading state.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
function loadPlaywright() { try { return require('playwright'); } catch { return require('/opt/node22/lib/node_modules/playwright'); } }
export const { chromium } = loadPlaywright();

/** One browser page plus the helpers that use it. Make a new one with open(). */
export class Session {
  constructor(port, results, root, label) { this.port = port; this.results = results; this.root = root; this.label = label; this.page = null; this.held = new Set(); }

  async open(browserOrContext, query, { fresh = true } = {}) {
    if (this.page && fresh) await this.page.close().catch(() => {});
    this.page = await browserOrContext.newPage({ viewport: { width: 1600, height: 900 } });
    this.page.errors = [];
    this.page.on('pageerror', (e) => this.page.errors.push(e.message));
    this.page.on('console', (m) => { if (m.type() === 'error') this.page.errors.push(m.text()); });
    this.page.on('dialog', (d) => d.accept());
    await this.page.goto(`http://127.0.0.1:${this.port}/index.html?mute=1&${query}`);
    await this.page.waitForFunction(() => window.__longdry && window.__longdry.ready);
    await this.page.waitForTimeout(400);
    this.held = new Set();
    await this.events();
    return this.page;
  }
  /** Record game events for later checks. */
  async events() {
    await this.page.evaluate(() => {
      const s = window.__longdry; if (!s.game || s.events) return; s.events = [];
      for (const k of ['noise', 'playerDied', 'door', 'containerSearched', 'message']) s.game.sim.bus.on(k, (e) => s.events.push({ k, e }));
    });
  }
  sleep(ms) { return this.page.waitForTimeout(ms); }
  ev(fn, arg) { return this.page.evaluate(fn, arg); }
  async shot(name) { await this.page.screenshot({ path: `${this.root}/shots/play5_${name}.png` }); }
  record(n, name, ok, detail) {
    this.results.push({ n, ok });
    const errs = this.page && this.page.errors.length ? '  CONSOLE: ' + this.page.errors.join(' | ') : '';
    console.log(`${ok && !errs ? 'pass' : 'FAIL'} ${n} ${name}  (${detail})${errs}`);
  }
  P() { return this.ev(() => { const g = window.__longdry.game, p = g.sim.player; return { x: p.x, y: p.y, dead: p.dead, health: p.health, minutes: g.sim.clock.minutes, tick: g.sim.tick, needs: { ...p.needs } }; }); }
  screenOf(x, y, z = 0) { return this.ev(([x, y, z]) => { const c = window.__longdry.game.renderer.camera; return { x: ((x - y) * 32 * c.scale + c.tx) / c.dpr, y: (((x + y) * 16 - z * 32) * c.scale + c.ty) / c.dpr }; }, [x, y, z]); }
  async keys(want) {
    for (const k of [...this.held]) if (!want.has(k)) { await this.page.keyboard.up(k); this.held.delete(k); }
    for (const k of want) if (!this.held.has(k)) { await this.page.keyboard.down(k); this.held.add(k); }
  }
  async aim(x, y, z = 0) { const s = await this.screenOf(x, y, z); await this.page.mouse.move(s.x, s.y); }
  /** Steer toward (x, y) with screen-relative WASD until within `near` metres. */
  async steer(x, y, { near = 0.25, timeout = 12000, run = false } = {}) {
    const t0 = Date.now();
    const DIRS = [['KeyD'], ['KeyD', 'KeyS'], ['KeyS'], ['KeyA', 'KeyS'], ['KeyA'], ['KeyA', 'KeyW'], ['KeyW'], ['KeyD', 'KeyW']];
    let tick = 0;
    for (;;) {
      const p = await this.P();
      const dx = x - p.x, dy = y - p.y;
      if (Math.hypot(dx, dy) < near || p.dead || Date.now() - t0 > timeout) break;
      // A caller may want to look up from the walking now and then (the week bot fights whatever catches it): true means stop.
      if (this.onTick && tick % 8 === 0 && (await this.onTick())) break;
      let a = Math.atan2((dx + dy) / 2, dx - dy);
      if (a < 0) a += Math.PI * 2;
      const f = a / (Math.PI / 4), i0 = Math.floor(f) % 8, frac = f - Math.floor(f);
      tick++;
      const k = new Set(DIRS[((tick * 0.6180339) % 1) < frac ? (i0 + 1) % 8 : i0]);
      if (run) k.add('ShiftLeft');
      await this.keys(k);
      await this.aim(x, y);
      await this.sleep(25);
    }
    await this.keys(new Set());
  }
  /** Walk to (x, y) along a route planned with the game's own collision (legs of up to about 70 m). */
  async walkTo(x, y, opts = {}) {
    const pts = await this.ev(async ([gx, gy]) => {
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
    for (const [wx, wy] of pts || []) await this.steer(wx, wy, { near: 0.2, ...opts });
    await this.steer(x, y, { near: opts.near ?? 0.15, ...opts });
    return !!pts;
  }
  /** A spot to stand in front of a container: open floor, in reach. */
  standFor(id) {
    return this.ev(async (id) => {
      const { isFree } = await import('/src/world/collision.js');
      const { segmentBlocked } = await import('/src/world/lineofsight.js');
      const sim = window.__longdry.game.sim, c = sim.containers.get(id), [x0, y0, x1, y1] = c.box;
      const cand = [];
      for (const d of [0.45, 0.6, 0.8, 1.0]) for (const t of [0.5, 0.25, 0.75, 0.05, 0.95, 1.15, -0.15]) cand.push([x0 + (x1 - x0) * t, y1 + d], [x0 + (x1 - x0) * t, y0 - d], [x0 - d, y0 + (y1 - y0) * t], [x1 + d, y0 + (y1 - y0) * t]);
      for (const [x, y] of cand) {
        if (!isFree(sim.world, x, y, 0.28)) continue;
        const nx = Math.max(x0, Math.min(x1, x)), ny = Math.max(y0, Math.min(y1, y));
        if (Math.hypot(nx - x, ny - y) > 1.3) continue;
        if (segmentBlocked(sim.world, x, y, nx + Math.sign(c.x - nx) * 0.05, ny + Math.sign(c.y - ny) * 0.05, 'sound', 0)) continue;
        return [x, y, c.x, c.y, Math.min(1.6, (c.ref && c.ref.height) || 1) * 0.6];
      }
      return null;
    }, id);
  }
  /** Walk up to a container, point at it and press E; true once it is searched. */
  async searchIt(id) {
    const s = await this.standFor(id);
    if (!s) return false;
    await this.walkTo(s[0], s[1]);
    await this.aim(s[2], s[3], s[4]);
    await this.sleep(160);
    await this.page.keyboard.press('KeyE');
    await this.sleep(1800);
    return this.ev((id) => window.__longdry.game.sim.containers.get(id).searched, id);
  }
  async closeWindows() { for (let i = 0; i < 3; i++) { if (!(await this.page.locator('.window').count())) break; await this.page.keyboard.press('Escape'); await this.sleep(60); } }
  /** Point at a door and press E (opens it, or tries to). */
  async useDoor(name, x, y, z = 1) { await this.aim(x, y, z); await this.sleep(160); await this.page.keyboard.press('KeyE'); await this.sleep(900); }
  /** From the Pryor hallway out of the front door, across the verandah and yard, through the front gate onto the road. */
  async leavePryor() {
    await this.walkTo(63.5, 254.1);
    await this.useDoor('Front door', 63.5, 255, 1);
    await this.walkTo(63.5, 258.5);
    await this.walkTo(63.5, 264.3);
    await this.useDoor('Front gate', 63.5, 266, 0.5);
    await this.walkTo(63.5, 268.5, { near: 0.5 });
  }
  /** Right-click a point in the world and read the menu lines. */
  async menuAt(x, y, z = 0) {
    const s = await this.screenOf(x, y, z);
    await this.page.mouse.click(s.x, s.y, { button: 'right' });
    await this.sleep(200);
    return this.page.locator('.ctx-item').evaluateAll((n) => n.map((e) => ({ text: e.textContent, off: e.getAttribute('aria-disabled') === 'true' })));
  }
  /** Start a new game from the main menu (slot, permadeath on or off). */
  async newGameFromMenu({ slot = 1, permadeath = true } = {}) {
    const p = this.page;
    await p.click('[data-menu="new"]'); await this.sleep(200);
    await p.locator('.ng-slot').nth(slot - 1).click();
    const box = p.locator('.ng-perma input');
    if ((await box.isChecked()) !== permadeath) await box.click();
    await p.click('.ng-go .btn');
    await this.sleep(900);
    await this.events();
  }
}
