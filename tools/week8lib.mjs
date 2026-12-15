/**
 * Helpers for play-through 8, the scripted week (tools/playthrough8.mjs). Everything that changes the game is a real key press or mouse click
 * (walking, E, right-click menus, the inventory window); the page is only asked what the state is. The one debug tool is `skip`, which runs the
 * real simulation faster without drawing (src/debug/skip.js) while the bot is idle or asleep.
 */

/** A bot that plays by keys and clicks, and keeps a diary of what happened. */
export class Bot {
  /**
   * @param {import('./pt5lib.mjs').Session} S
   */
  constructor(S) {
    this.S = S;
    this.diary = [];
    this.minutes = { active: 0, idle: 0, sleep: 0 };
    this.lowest = { condition: 100, blood: 100, at: {} };
    this.worst = { thirst: 0, hunger: 0, tiredness: 0, heat: 0, stress: 0 };
    this.closest = { d: 1e9, day: 0, state: '' };
    this.shortest = {};
    this.lastClock = null;
    this.inFight = false;
    this.inTend = false;
    this.tendFn = null;
    this.tracking = false;
    // Whatever the bot is doing, it looks up from its walking when something is on it.
    S.onTick = async () => this.guard();
  }

  /** Write a line in the diary (with the game's clock). */
  async note(text) {
    const s = await this.status();
    const line = `Day ${s.day} ${s.clock}  ${text}`;
    this.diary.push(line);
    console.log('  ' + line);
  }

  /** What the game says now, in numbers. */
  status() {
    return this.S.ev(() => {
      const sim = window.__longdry.game.sim, p = sim.player, w = sim.world;
      const m = sim.clock.minutes, hh = Math.floor((m % 1440) / 60), mm = Math.floor(m % 60);
      let near = { d: 1e9, state: '' }, chasing = 0, inside = 0;
      for (const z of sim.zombies) {
        if (z.state === 'dead' || z.dormant) continue;
        const d = Math.hypot(z.x - p.x, z.y - p.y);
        if (d < near.d) near = { d, state: z.state };
        if (d < 30 && (z.state === 'chase' || z.state === 'attack' || z.state === 'bash')) chasing++;
      }
      const count = (id) => p.inv.filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);
      const foods = p.inv.filter((i) => /^(tinned|corned|muesli|chocolate|biscuits|apple|cheese|jam|frozen|long_life|soft_drink)/.test(i.id));
      const tank = [...sim.water.values()].filter((s) => s.kind === 'tank' && Math.hypot(s.box[0] - 72, s.box[1] - 247) < 8).map((s) => s.litres)[0] ?? 0;
      let planksUp = 0, pieces = 0;
      for (const b of [...w.doors, ...w.windows]) if (b.bar) { pieces += b.bar.pieces.length; planksUp += b.bar.pieces.filter((q) => q.k === 'plank').length; }
      const bottles = p.inv.filter((i) => i.id === 'water_bottle').reduce((n, i) => n + i.uses, 0);
      return {
        day: Math.floor(m / 1440) + 1, minutes: m, clock: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        x: p.x, y: p.y, dead: p.dead, condition: p.condition, blood: p.blood, needs: { ...p.needs }, near, chasing, asleep: !!p.sleep, down: !!p.down,
        queue: p.queue.length, walking: !!p.walkTo, speed: sim.clock.speedIndex, foodItems: foods.reduce((n, i) => n + i.qty, 0), food: foods.map((i) => i.id + (i.qty > 1 ? 'x' + i.qty : '')),
        planks: count('plank'), nails: count('nails'), rags: count('rag'), tank, bottles, planksUp, pieces, kills: sim.stats.kills, hits: sim.stats.hitsTaken,
        weapon: p.weapon ? p.weapon.id : null, power: w.buildings[0].power, waterOut: sim.util.waterOut, powerOut: sim.util.powerOut, wounds: (p.wounds || []).length,
        load: p.load && p.load.kg, limit: p.load && p.load.limit, bleeding: (p.wounds || []).some((q) => q.bleeding),
      };
    });
  }

  /** Update the record of worst moments from a status. */
  track(s) {
    if (s.condition < this.lowest.condition) { this.lowest.condition = s.condition; this.lowest.at.condition = `day ${s.day} ${s.clock}`; }
    if (s.blood < this.lowest.blood) { this.lowest.blood = s.blood; this.lowest.at.blood = `day ${s.day} ${s.clock}`; }
    for (const k of Object.keys(this.worst)) if ((s.needs[k] ?? 0) > this.worst[k]) { this.worst[k] = s.needs[k]; this.worst[k + 'At'] = `day ${s.day} ${s.clock}`; }
    if (s.near.d < this.closest.d) this.closest = { d: s.near.d, day: s.day, state: s.near.state, clock: s.clock };
    if (!this.tracking) return;
    for (const [k, v] of [['food items', s.foodItems], ['planks in pack', s.planks], ['tank litres', s.tank], ['bottle draughts', s.bottles]]) {
      if (this.shortest[k] === undefined || v < this.shortest[k].v) this.shortest[k] = { v, at: `day ${s.day} ${s.clock}` };
    }
  }

  /** Let real time pass (game time passes with it, at the current speed). */
  async wait(ms) { await this.S.sleep(ms); }

  /** Set the game speed (0 paused, 1 = 1x, 2 = 5x, 3 = 20x). */
  setSpeed(i) { return this.S.ev((i) => { window.__longdry.game.sim.clock.speedIndex = i; }, i); }

  /** Wait until nothing is queued and the player has stopped walking, or the time is up. Counts the game minutes that went by as active play. */
  async idle(maxMs = 60000) {
    const t0 = Date.now(), m0 = (await this.status()).minutes;
    for (;;) {
      const s = await this.status();
      this.track(s);
      if ((!s.queue && !s.walking) || s.dead || Date.now() - t0 > maxMs) { this.minutes.active += s.minutes - m0; return s; }
      if (s.near.d < 6 && s.near.state !== 'idle' && (await this.guard())) { this.minutes.active += (await this.status()).minutes - m0; return await this.status(); }
      await this.S.sleep(120);
    }
  }

  /** Awake zombies within r metres of you, nearest first. */
  threats(r) {
    return this.S.ev((r) => { const s = window.__longdry.game.sim, p = s.player; return s.zombies.filter((z) => z.state !== 'dead' && !z.dormant && Math.hypot(z.x - p.x, z.y - p.y) < r).map((z) => ({ id: z.id, x: z.x, y: z.y, d: Math.hypot(z.x - p.x, z.y - p.y), state: z.state })).sort((a, b) => a.d - b.d); }, r);
  }

  /** If something is on you, deal with it. True when a fight happened (so a walk in progress should stop and think again). */
  async guard() {
    if (this.inFight) return false;
    const th = (await this.threats(6)).filter((z) => z.state !== 'down');
    if (th.length) return this.fight();
    // Then what the body wants: a drink, a bite, a sleep (the plan says how).
    if (this.tendFn && !this.inTend) {
      this.inTend = true;
      try { return await this.tendFn(); } finally { this.inTend = false; }
    }
    return false;
  }

  /** Fight whatever is close: face it, close in, swing. */
  async fight({ maxSeconds = 90 } = {}) {
    const S = this.S;
    this.inFight = true;
    let fought = false, kills0 = (await this.status()).kills;
    const t0 = Date.now();
    try {
      while (Date.now() - t0 < maxSeconds * 1000) {
        const st = await this.status();
        this.track(st);
        if (st.dead) break;
        const th = (await this.threats(7)).filter((z) => z.state !== 'down');
        if (!th.length) { await S.sleep(400); if (!(await this.threats(7)).length) break; continue; }
        fought = true;
        const z = th[0];
        if (z.d > 1.5) await S.steer(z.x, z.y, { near: 1.1, timeout: 300 });
        await S.aim(z.x, z.y, 0.9);
        const at = await S.screenOf(z.x, z.y, 0.9);
        await S.page.mouse.click(at.x, at.y);
        await S.sleep(170);
        if (z.d < 0.9 && st.down) await S.page.keyboard.press('KeyF');
      }
    } finally { this.inFight = false; }
    if (fought) { const s = await this.status(); await this.note(`fought: ${s.kills - kills0} put down (${s.kills} in all), condition ${s.condition.toFixed(0)}`); }
    return fought;
  }

  /** Close every open window. */
  closeUi() { return this.S.closeWindows(); }

  /** Walk somewhere with the game's own collision, counting the time as active play. */
  async go(x, y, opts = {}) {
    const m0 = (await this.status()).minutes;
    const ok = await this.S.walkTo(x, y, { near: 0.3, ...opts });
    this.minutes.active += (await this.status()).minutes - m0;
    return ok;
  }

  /** Right-click a point in the world and choose the menu line that matches; returns the line's text, or null (menu closed). */
  async rightClick(x, y, z, re, { tries = 2 } = {}) {
    for (let k = 0; k < tries; k++) {
      await this.S.aim(x, y, z); await this.S.sleep(120);
      const at = await this.S.screenOf(x, y, z);
      await this.S.page.mouse.click(at.x, at.y, { button: 'right' }); await this.S.sleep(260);
      const items = this.S.page.locator('.ctx-item');
      const n = await items.count();
      for (let i = 0; i < n; i++) {
        const t = (await items.nth(i).textContent()) || '';
        const off = (await items.nth(i).getAttribute('aria-disabled')) === 'true';
        if (re.test(t) && !off) { await items.nth(i).click(); await this.S.sleep(150); return t.trim(); }
      }
      await this.S.page.keyboard.press('Escape'); await this.S.sleep(100);
    }
    return null;
  }

  /** Right-click a row in your own inventory window and choose a line. */
  async useItem(name, re) {
    await this.S.page.keyboard.press('KeyI'); await this.S.sleep(350);
    const row = this.S.page.locator('.window[data-id="inv-you"] .inv-row', { hasText: name }).first();
    let done = null;
    if (await row.count()) {
      await row.click({ button: 'right' }); await this.S.sleep(220);
      const items = this.S.page.locator('.ctx-item');
      for (let i = 0; i < (await items.count()); i++) {
        const t = (await items.nth(i).textContent()) || '';
        if (re.test(t) && (await items.nth(i).getAttribute('aria-disabled')) !== 'true') { await items.nth(i).click(); done = t.trim(); break; }
      }
      if (!done) await this.S.page.keyboard.press('Escape');
    }
    await this.S.sleep(200);
    await this.idle(15000);
    await this.closeUi();
    return done;
  }

  /** Search a container and take everything that fits. Returns what the game said it took (by counting the pack). */
  async takeAll(id) {
    const before = (await this.status());
    let ok = false;
    for (let k = 0; k < 3 && !ok; k++) { ok = await this.S.searchIt(id); await this.idle(20000); if (!ok) { await this.closeUi(); await this.S.sleep(300); } }
    if (!ok) return { ok: false, took: 0 };
    const btn = this.S.page.locator('.window[data-id="inv-box"] button', { hasText: 'Take all' });
    if (await btn.count()) { await btn.click(); await this.S.sleep(300); await this.idle(60000); }
    await this.closeUi();
    const after = await this.status();
    return { ok: true, took: (after.load ?? 0) - (before.load ?? 0) };
  }

  /** Press E at a door (stand where you are and point at it). */
  async openDoor(x, y, z = 1) {
    await this.S.aim(x, y, z); await this.S.sleep(160);
    await this.S.page.keyboard.press('KeyE'); await this.S.sleep(900);
  }

  /** Run the real simulation forward without drawing (the debug tool), with the game paused meanwhile. Returns {minutes, stopped}. */
  async skip(minutes, kind = 'idle', danger = true) {
    await this.S.ev(() => window.__longdry.game.setPaused(true));
    let done = 0, stopped = null;
    while (done < minutes - 0.01 && !stopped) {
      const r = await this.S.ev(async ([n, d]) => { const m = await import('/src/debug/skip.js'); return m.fastForward(window.__longdry.game.sim, n, { stopOnDanger: d }); }, [Math.min(60, minutes - done), danger]);
      done += r.minutes; stopped = r.stopped;
      this.track(await this.status());
    }
    await this.S.ev(() => window.__longdry.game.setPaused(false));
    this.minutes[kind] += done;
    return { minutes: done, stopped };
  }
}
