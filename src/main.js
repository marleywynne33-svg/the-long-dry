/**
 * Entry point: load data, read URL parameters, then show the main menu (over a paused view of the
 * farm) or jump straight into a scenario (?scenario=id). Wires menus, windows, HUD, audio, the
 * debug panel and the Chrome traps (auto-pause, focus loss, closing warning, high-DPI).
 */
import { parseParams } from './core/params.js';
import { loadGameData, fetchJson } from './core/data.js';
import { Input } from './ui/input.js';
import { Game } from './ui/game.js';
import { Hud } from './ui/hud.js';
import { WindowManager } from './ui/windows.js';
import { mainMenu, pauseMenu, controlsBody, settingsBody, deathScreen } from './ui/menus.js';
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

const LATER = {
  crafting: 'Crafting arrives in Milestone 6.',
  skills: 'Skills arrive in Milestone 6.',
  map: 'The map arrives in Milestone 5.',
  quicksave: 'Saving arrives in Milestone 5.',
  quickload: 'Loading arrives in Milestone 5.',
};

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
  const windows = new WindowManager(uiRoot, settings, save);
  const debug = new DebugPanel(uiRoot, () => state.game, data.files);
  const items = new ItemUI(uiRoot, windows, data.files, () => state.game, hud);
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

  const makeGame = (scenario, paused, seed) => {
    if (game) game.stop();
    run = { scenario, seed };
    hud.clearLog();
    game = new Game(data, { seed, scenario, zombies: params.zombies, loot: params.loot || null, infection: params.infection || null, mapId: params.map || null }, { canvas, input, hud, audio, settings, overrides, onError: fail, onFrame });
    game.onDeath = showDeath;
    state.game = game;
    if (params.placeholders) addPlaceholders(game.renderer, params.placeholders, game.sim.player.x, game.sim.player.y);
    debug.attach(game);
    items.attach(game);
    if (paused) game.setPaused(true);
    game.start();
  };

  const showMenu = () => {
    state.screen = 'menu';
    windows.closeAll();
    if (pauseEl) { pauseEl.remove(); pauseEl = null; }
    if (deathEl) { deathEl.remove(); deathEl = null; }
    makeGame(NEW_GAME, true, params.seed || 'carrow-creek');
    hud.root.hidden = true;
    input.enabled = false;
    menuEl = mainMenu(data.files, {
      onNew: () => { makeGame(NEW_GAME, true, newSeed()); startPlaying(true); },
      onSettings: openSettings,
      onControls: openControls,
    });
    uiRoot.appendChild(menuEl);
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
    const again = (seed) => () => { if (deathEl) { deathEl.remove(); deathEl = null; } makeGame(run.scenario, fresh, seed); startPlaying(fresh); };
    deathEl = deathScreen(data.files.text.death, deathSummary(game.sim), {
      onAgain: again(run.seed), onNewSeed: () => again(freshSeed())(), onMenu: () => showMenu(),
    });
    uiRoot.appendChild(deathEl);
    const first = deathEl.querySelector('button');
    if (first) /** @type {HTMLElement} */ (first).focus({ preventScroll: true });
  }

  const openPause = () => {
    if (pauseEl || state.screen !== 'game') return;
    state.wasPaused = game.paused;
    game.setPaused(true);
    input.enabled = false;
    pauseEl = pauseMenu({
      onResume: () => closePause(true),
      onSettings: openSettings,
      onControls: openControls,
      onQuit: () => { closePause(); showMenu(); },
    });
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
    if (action === 'inventory') { items.inv.toggle(); return true; }
    if (action === 'health') { items.health.toggle(); return true; }
    if (LATER[action]) { hud.log(LATER[action]); return true; }
    return false;
  };

  function onFrame() {
    for (const c of input.clicks.splice(0)) debug.handleClick(c);
    debug.update();
    if (state.screen === 'game') items.update(input.mouse); else items.closeAll();
    if (game) {
      const sim = game.sim, p = sim.player;
      const dark = 1 - daylight(hourOfDay(sim.clock), data.files.time);
      audio.update(dark, playerPlace(sim.world, p.x, p.y).inside >= 0, state.screen === 'game' && !game.paused);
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
    if (document.hidden) autoPause();
  });
  window.addEventListener('beforeunload', (e) => {
    if (state.screen === 'game') { e.preventDefault(); e.returnValue = ''; }
  });
  const unlock = () => { audio.unlock(); };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
  document.addEventListener('click', (e) => { if (e.target instanceof HTMLButtonElement) audio.click(); });

  if (boot) boot.style.display = 'none';
  if (params.scenario) {
    makeGame(params.scenario, false, newSeed());
    startPlaying(false);
  } else {
    showMenu();
  }
  if (params.debug) { debug.toggle(true); applySettings(); }
  state.ready = true;
}

main().catch((err) => {
  if (boot) boot.style.display = 'none';
  fail(err);
});
