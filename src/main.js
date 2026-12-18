/**
 * Entry point: load data, read URL parameters, then show the main menu (over a paused view of the
 * farm) or jump straight into a scenario (?scenario=id). Wires menus, windows, HUD, audio, the
 * debug panel and the Chrome traps (auto-pause, focus loss, closing warning, high-DPI).
 */
import { SaveManager } from './save/saves.js';
import { openIdbStore } from './save/idbstore.js';
import { createMemoryStore } from './save/store.js';
import { Autosaver } from './save/autosave.js';
import { parseParams } from './core/params.js';
import { loadGameData, fetchJson } from './core/data.js';
import { Input } from './ui/input.js';
import { Game } from './ui/game.js';
import { Hud } from './ui/hud.js';
import { WindowManager } from './ui/windows.js';
import { mainMenu, pauseMenu, controlsBody, settingsBody, deathScreen } from './ui/menus.js';
import { buildMainMenu } from './ui/mainmenu.js';
import { deathSummary } from './systems/eventlog.js';
import { installErrorPanel, showError } from './ui/errors.js';
import { loadSettings, saveSettings } from './save/settings.js';
import { AudioSystem } from './audio/audio.js';
import { DebugPanel } from './debug/panel.js';
import { playerPlace } from './render/fade.js';
import { hourOfDay, daylight } from './core/time.js';
import { loadSpriteOverrides, loadImageElement } from './render/overrides.js';
import { addPlaceholders } from './debug/stress.js';
import { ensureFresh } from './ui/fresh.js';
import { BUILD } from './core/build.js';
import { ItemUI } from './ui/itemui.js';
import { MapScreen } from './ui/mapscreen.js';
import { utilityLoop } from './audio/utilities.js';

const params = parseParams(location.search);
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const uiRoot = /** @type {HTMLElement} */ (document.getElementById('ui'));
const boot = document.getElementById('boot');
canvas.tabIndex = 0;

/** Shared state for automated checks (tools/shots.mjs) and the debug panel. */
const state = { ready: false, game: null, data: null, params, errors: [], screen: 'loading' };
// @ts-ignore
window.__longdry = state;

let versionText = '';
const fail = (err) => {
  state.errors.push(String((err && err.stack) || err));
  if (state.game) state.game.loop.stop();
  showError(err, versionText);
};
installErrorPanel(() => versionText, (err) => { state.errors.push(String((err && err.stack) || err)); if (state.game) state.game.loop.stop(); });

/** Keys for things that arrive in a later milestone (none left: skills and crafting are in). */
const LATER = {};

async function main() {
  const data = await loadGameData(fetchJson);
  state.data = data;
  const v = data.files.version;
  // Straight after an update the browser may still hold the old code: refresh it once if so.
  const fresh = await ensureFresh(v, BUILD, typeof sessionStorage !== 'undefined' ? sessionStorage : null);
  if (!fresh) console.warn('The game files and the version file do not match; carrying on with what loaded.');
  versionText = 'v' + v.version + ' (' + v.updated + ')';
  const overrides = await loadSpriteOverrides(data.files.render.spriteOverrides, loadImageElement);
  const settings = loadSettings();
  const save = () => saveSettings(settings);
  const audio = new AudioSystem(data.files.audio, settings);
  if (params.mute) audio.forceMute = true;
  const input = new Input(canvas, data.files.controls.bindings);
  const hud = new Hud(uiRoot, data.files);
  hud.onWake = () => { if (state.game) state.game.command({ do: 'wake' }); };
  // Saving: IndexedDB if the browser gives us one (else nothing is kept, and we say so once).
  const T = data.files.text.saves;
  const idb = await openIdbStore();
  const saves = new SaveManager({ store: idb.available() ? idb : createMemoryStore({ unavailable: true }), data });
  let saveWarned = false;
  const say = (kind, e) => {
    let line = T[kind] || T.write;
    if (e && e.kind === 'map') line = T.loadMapMissing.replace('{map}', e.message);
    if (e && e.kind === 'write') line = T.write.replace('{why}', e.message);
    return line;
  };
  const autosaver = new Autosaver(saves, data.files.saves, (e) => {
    if (e.kind === 'saved') { if (!e.quiet) hud.note(T.saved, data.files.saves.noteSeconds); saveWarned = false; return; }
    // The same trouble is said once, not at every autosave.
    if (saveWarned && e.error.kind !== 'write') return;
    saveWarned = true;
    hud.log(say(e.error.kind, e.error), 'warn');
  });
  state.saves = saves; state.autosaver = autosaver;
  const windows = new WindowManager(uiRoot, settings, save);
  const debug = new DebugPanel(uiRoot, () => state.game, data.files);
  debug.saves = saves;
  state.debug = debug;
  const items = new ItemUI(uiRoot, windows, data.files, () => state.game, hud);
  const mapScreen = new MapScreen(windows, data.files, () => state.game, () => debug.visible && debug.clickTeleport);
  state.mapScreen = mapScreen;
  input.onContext = (x, y) => { if (state.screen === 'game' && !pauseEl) items.rightClick(x, y); };
  let game = null;
  let menuEl = null, pauseEl = null;

  const applySettings = () => {
    document.documentElement.style.setProperty('--ui-scale', String(settings.uiScale));
    hud.showFps = settings.showFps || debug.visible;
    audio.apply();
  };
  applySettings();

  const openSettings = () => windows.show('settings', 'Settings', settingsBody(settings, data.files.controls, () => { save(); applySettings(); }), { width: 460 });
  const openControls = () => windows.show('controls', 'Controls', controlsBody(data.files.controls), { width: 420 });

  // A seed for a fresh run: the ?seed= one if given, otherwise new each time.
  const freshSeed = () => 'run-' + Date.now().toString(36);
  const newSeed = () => params.seed || freshSeed();
  // A new game is in Carrow Creek; ?map=homestead plays the old one-house test map instead.
  const NEW_GAME = params.map === 'homestead' ? 'start' : 'new_town';
  let run = { scenario: NEW_GAME, seed: newSeed() };
  let deathEl = null;
  /** What the New game screen chose, so Try again after dying plays the same sort of game. */
  let lastChoice = {};

  /** @param {{sim?:any, slot?:number|null, permadeath?:boolean, id?:string, owns?:boolean}} [extra] a loaded game, or the slot a new game saves into */
  const makeGame = (scenario, paused, seed, extra = {}) => {
    if (game) game.stop();
    run = { scenario, seed };
    hud.clearLog();
    // The URL (?zombies=, ?loot=, ?infection=) wins over the New game screen: it is for testing.
    const choice = { zombies: params.zombies ?? extra.zombies, loot: params.loot || extra.loot || null, infection: params.infection || extra.infection || null };
    // ?power=N and ?water=N fix the failure days of a new game (a loaded game keeps its own).
    if (!extra.sim && params.power !== undefined) choice.power = params.power;
    if (!extra.sim && params.water !== undefined) choice.water = params.water;
    game = new Game(data, { seed, scenario, mapId: params.map || null, ...extra, ...choice }, { canvas, input, hud, audio, settings, overrides, onError: fail, onFrame });
    lastChoice = { zombies: extra.zombies, loot: extra.loot || null, infection: extra.infection || null };
    game.onDeath = showDeath;
    state.game = game;
    if (params.placeholders) addPlaceholders(game.renderer, params.placeholders, game.sim.player.x, game.sim.player.y);
    debug.attach(game);
    items.attach(game);
    autosaver.attach(game);
    if (paused) game.setPaused(true);
    game.start();
  };

  /** A new game from the menu: it saves into slot 1 with permadeath on until the New game screen chooses (Phase G). */
  /**
   * Private and Incognito windows give a page a tiny storage quota and wipe it when they close. A
   * browser will not say so outright, so a quota under 500 MB is taken as the sign (a normal window
   * has gigabytes) and the player is warned that this game will not be kept.
   */
  const warnIfPrivate = () => {
    if (!idb.available() || !(navigator.storage && navigator.storage.estimate)) return;
    navigator.storage.estimate().then((e) => { if (e && e.quota && e.quota < 500 * 1024 * 1024) hud.log(T.incognito, 'warn'); }).catch(() => {});
  };
  const newGame = (seed, o = {}) => { makeGame(NEW_GAME, true, seed, { slot: o.slot || 1, permadeath: o.permadeath !== false, zombies: o.zombies, loot: o.loot, infection: o.infection }); warnIfPrivate(); };

  /** Load a slot and carry on from it (paused, so you can look round first). */
  const loadSlot = async (slot) => {
    autosaver.loading = true;
    try {
      const r = await saves.load(slot);
      makeGame(NEW_GAME, true, r.meta.seed, { sim: r.sim, slot, permadeath: r.meta.permadeath, id: r.meta.gameId, owns: true, saveSeq: r.meta.seq, loot: r.meta.opts && r.meta.opts.loot, infection: r.meta.opts && r.meta.opts.infection });
      if (menuEl) { menuEl.remove(); menuEl = null; }
      startPlaying(false);
      hud.log(T.loaded);
      if (r.usedBackup) hud.log(T.usedBackup, 'warn');
      return true;
    } catch (e) {
      hud.log(e && e.kind === 'empty' ? T.noSaveToLoad : e && e.kind === 'damaged' ? T.bothDamaged : say(e && e.kind, e), 'warn');
      return false;
    } finally {
      autosaver.loading = false;
    }
  };

  const quickSave = async () => {
    if (!game || game.slot == null) { hud.log(T.notSaveable); return; }
    if (await autosaver.save('manual', true)) { hud.note(T.saved, data.files.saves.noteSeconds); hud.log(T.quickSaved); }
  };
  const quickLoad = async () => {
    if (!game || game.slot == null) { hud.log(T.noSaveToLoad); return; }
    if (game.permadeath) { hud.log(T.permadeathNoLoad, 'warn'); return; }
    await loadSlot(game.slot);
  };

  const showMenu = async () => {
    state.screen = 'menu';
    windows.closeAll();
    if (pauseEl) { pauseEl.remove(); pauseEl = null; }
    if (deathEl) { deathEl.remove(); deathEl = null; }
    makeGame(NEW_GAME, true, params.seed || 'carrow-creek');
    hud.root.hidden = true;
    input.enabled = false;
    if (menuEl) { menuEl.remove(); menuEl = null; }
    const el = await buildMainMenu(data.files, {
      saves, say, T, loadSlot, openSettings, newSeed,
      start: (o) => { newGame(o.seed || newSeed(), o); startPlaying(true); autosaver.save('start', true); },
    });
    if (state.screen !== 'menu') return;
    menuEl = el;
    uiRoot.appendChild(el);
    audio.menuDrone(true);
  };

  const startPlaying = (fromMenu) => {
    if (menuEl) { menuEl.remove(); menuEl = null; }
    windows.closeAll();
    state.screen = 'game';
    hud.root.hidden = false;
    input.enabled = true;
    input.clear();
    audio.menuDrone(false);
    if (fromMenu) { game.setPaused(false); hud.log(data.files.text.intro); }
    canvas.focus({ preventScroll: true });
  };

  /** After the death fade: the death screen, with Try again, New seed and Main menu. */
  function showDeath() {
    state.screen = 'dead';
    windows.closeAll();
    hud.root.hidden = true;
    input.enabled = false;
    input.clear();
    // A new game starts paused and is unpaused with its intro line; a test scenario just runs.
    const fresh = run.scenario === NEW_GAME;
    // A new game keeps its slot and its permadeath choice when you try again.
    const keep = fresh && game.slot != null ? { slot: game.slot, permadeath: game.permadeath, ...lastChoice } : {};
    const dead = game;
    const go = (seed) => { if (deathEl) { deathEl.remove(); deathEl = null; } makeGame(run.scenario, fresh, seed, keep); startPlaying(fresh); if (fresh && keep.slot != null) autosaver.save('start', true); };
    // With permadeath off the slot may still hold your last save, and a new game in it would replace that save:
    // ask first. (With permadeath on the save is already gone.)
    const again = (seed) => async () => {
      const row = deathEl && deathEl.querySelector('.death-buttons');
      let holds = false;
      if (fresh && !dead.permadeath && dead.slot != null) {
        try { const s = (await saves.slots()).find((x) => x.slot === dead.slot); holds = !!s && s.status !== 'empty'; } catch { holds = false; }
      }
      if (!holds || !row) { go(seed); return; }
      const M = data.files.text.menus;
      row.replaceChildren(
        Object.assign(document.createElement('p'), { className: 'death-note', textContent: M.deathReplace.replace('{slot}', String(dead.slot)) }),
        Object.assign(document.createElement('button'), { className: 'btn btn-big', textContent: M.ngReplaceYes, onclick: () => go(seed) }),
        Object.assign(document.createElement('button'), { className: 'btn btn-big', textContent: M.ngBack, onclick: () => { if (deathEl) { deathEl.remove(); deathEl = null; } showDeath(); } }));
      const b = row.querySelector('button:last-child'); if (b) /** @type {HTMLElement} */ (b).focus({ preventScroll: true });
    };
    deathEl = deathScreen(data.files.text.death, deathSummary(game.sim), {
      onAgain: again(run.seed), onNewSeed: () => again(freshSeed())(), onMenu: () => showMenu(),
    });
    uiRoot.appendChild(deathEl);
    // With permadeath off, a game in a slot can go back to its last save (and that button is the one with the focus).
    if (!dead.permadeath && dead.slot != null) {
      saves.slots().then((list) => {
        const s = list.find((x) => x.slot === dead.slot);
        const row = deathEl && deathEl.querySelector('.death-buttons');
        if (!row || !s || (s.status !== 'ok' && s.status !== 'backup')) return;
        const b = document.createElement('button');
        b.className = 'btn btn-big'; b.textContent = T.loadLast;
        b.addEventListener('click', () => { if (deathEl) { deathEl.remove(); deathEl = null; } loadSlot(dead.slot); });
        row.insertBefore(b, row.firstChild);
        b.focus({ preventScroll: true });
      }).catch(() => {});
    }
    const first = deathEl.querySelector('button');
    if (first) /** @type {HTMLElement} */ (first).focus({ preventScroll: true });
  }

  const openPause = () => {
    if (pauseEl || state.screen !== 'game') return;
    state.wasPaused = game.paused;
    game.setPaused(true);
    input.enabled = false;
    const keptInSlot = game.slot != null;
    pauseEl = pauseMenu({
      onResume: () => closePause(true),
      onSave: keptInSlot ? async () => { await quickSave(); } : null,
      onSaveQuit: keptInSlot ? async () => {
        if (await autosaver.save('manual', true)) { closePause(); showMenu(); } else hud.log(data.files.text.menus.saveQuitFailed, 'warn');
      } : null,
      onSettings: openSettings,
      onControls: openControls,
      onQuit: async () => { closePause(); if (keptInSlot && !game.sim.player.dead) await autosaver.save('manual', true); showMenu(); },
    }, data.files.text.menus);
    uiRoot.appendChild(pauseEl);
  };

  /** @param {boolean} [resume] the Resume button always carries on, even if Space paused before */
  const closePause = (resume) => {
    if (!pauseEl) return;
    pauseEl.remove(); pauseEl = null;
    windows.close('settings'); windows.close('controls');
    input.enabled = true;
    input.clear();
    if (resume === true || !state.wasPaused) { game.setPaused(false); hud.autoPaused = false; }
    canvas.focus({ preventScroll: true });
  };

  input.focusNav = () => !!(menuEl || pauseEl || deathEl || windows.any());
  input.onAction = (action) => {
    if (action === 'menu') {
      // Esc: stop what you are doing first, then close the menu or the top window, then pause.
      // Asleep: Esc wakes you (unless the game is paused, when it opens the menu as usual).
      if (state.screen === 'game' && !pauseEl && game && game.sim.player.sleep && !game.paused) { game.command({ do: 'wake' }); return true; }
      if (state.screen === 'game' && !pauseEl && items.escape()) return true;
      if (windows.closeTop()) return true;
      if (pauseEl) { closePause(); return true; }
      if (state.screen === 'game') { openPause(); return true; }
      return true;
    }
    if (action === 'debugPanel') {
      if (params.debug) { debug.toggle(); applySettings(); }
      return true;
    }
    if (state.screen !== 'game' || pauseEl) return true;
    // The debug panel's click modes (teleport, spawn) take the click instead of an attack, and a
    // click that only closes a menu does not swing either.
    if (action === 'attack' && debug.visible && debug.clickMode()) return true;
    if (action === 'attack' && items.takeSwallow()) return true;
    // Placing a structure: the click starts the work, R turns the ghost.
    if (items.placing.active) {
      if (action === 'attack') { items.placing.confirm(); return true; }
      if (action === 'rotate') { items.placing.rotate(); return true; }
    }
    if (action === 'inventory') { items.inv.toggle(); return true; }
    if (action === 'health') { items.health.toggle(); return true; }
    if (action === 'skills') { items.skills.toggle(); return true; }
    if (action === 'crafting') { items.make.toggle(); return true; }
    if (action === 'map') { mapScreen.toggle(); return true; }
    if (action === 'quicksave') { quickSave(); return true; }
    if (action === 'quickload') { quickLoad(); return true; }
    if (LATER[action]) { hud.log(LATER[action]); return true; }
    return false;
  };

  function onFrame() {
    for (const c of input.clicks.splice(0)) debug.handleClick(c);
    autosaver.frame();
    debug.update();
    if (state.screen === 'game') items.update(input.mouse); else items.closeAll();
    if (game) {
      const sim = game.sim, p = sim.player;
      const dark = 1 - daylight(hourOfDay(sim.clock), data.files.time);
      const inside = playerPlace(sim.world, p.x, p.y).inside >= 0, playing = state.screen === 'game' && !game.paused;
      audio.update(dark, inside, playing);
      utilityLoop(audio, sim, playing, inside);
    }
  }

  // Chrome traps: auto-pause when the tab is hidden or loses focus; never keep keys held.
  const autoPause = () => {
    input.clear();
    if (state.screen === 'game' && game && !game.paused && !pauseEl) { game.setPaused(true); hud.autoPaused = true; }
  };
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', () => {
    audio.setHiddenMute(document.hidden || !!params.mute);
    if (document.hidden) { autosaver.hidden(); autoPause(); }
  });
  window.addEventListener('pagehide', () => autosaver.hidden());
  window.addEventListener('beforeunload', (e) => {
    if (state.screen === 'game') { e.preventDefault(); e.returnValue = ''; }
  });
  const unlock = () => { audio.unlock(); };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
  document.addEventListener('click', (e) => { if (e.target instanceof HTMLButtonElement) audio.click(); });

  if (boot) boot.style.display = 'none';
  if (params.load) {
    await showMenu();
    if (!(await loadSlot(params.load))) hud.root.hidden = true;
  } else if (params.scenario) {
    makeGame(params.scenario, false, newSeed());
    startPlaying(false);
  } else {
    await showMenu();
  }
  if (params.debug) { debug.toggle(true); applySettings(); }
  state.ready = true;
}

main().catch((err) => {
  if (boot) boot.style.display = 'none';
  fail(err);
});
