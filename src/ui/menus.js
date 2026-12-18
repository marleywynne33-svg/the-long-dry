/**
 * Main menu, pause menu, and the contents of the Settings and Controls windows.
 * Menus call back into main.js; they never reach into the simulation.
 */
import { el, clear } from './dom.js';

/**
 * Format the version line shown on the main menu.
 * @param {{version:string, milestone:number, milestoneName:string, updated:string}} v
 * @returns {string}
 */
export function versionLine(v) {
  let when = v.updated || '';
  const d = new Date(when);
  if (!Number.isNaN(d.getTime())) {
    when = d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' +
      d.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return 'Version ' + v.version + ' · Milestone ' + v.milestone + ' (' + v.milestoneName + ')\nUpdated ' + when;
}

/**
 * Build the main menu overlay (reference 20): the title, five buttons on the left and a panel on the right
 * for Load game, New game or Import. Continue is left out when there is no save.
 * @param {any} files data files (text, version)
 * @param {{hasSave: boolean, onContinue: () => void, onNew: () => void, onLoad: () => void, onImport: () => void, onSettings: () => void}} cb
 * @returns {HTMLElement}
 */
export function mainMenu(files, cb) {
  const t = files.text, T = t.menus;
  const btn = (label, fn, o = {}) => el('button', { class: 'btn btn-big', onclick: fn, ...o }, label);
  return el('div', { class: 'menu-screen menu-main' },
    el('h1', { class: 'title menu-title' }, t.title),
    el('div', { class: 'menu-columns' },
      el('div', { class: 'menu-left' },
        el('div', { class: 'menu-buttons' },
          cb.hasSave ? btn(T.continue, cb.onContinue, { 'data-menu': 'continue' }) : null,
          btn(T.newGame, cb.onNew, { 'data-menu': 'new', autofocus: true }),
          btn(T.loadGame, cb.onLoad, { 'data-menu': 'load' }),
          btn(T.importSave, cb.onImport, { 'data-menu': 'import' }),
          btn(T.settings, cb.onSettings, { 'data-menu': 'settings' })),
        el('p', { class: 'menu-note' }, t.milestoneNote)),
      el('div', { class: 'menu-right' })),
    el('p', { class: 'version menu-version' }, versionLine(files.version)));
}

/**
 * Build the pause menu overlay.
 * @param {{onResume: () => void, onSave: (() => void)|null, onSaveQuit: (() => void)|null, onSettings: () => void, onControls: () => void, onQuit: () => void}} cb
 *   onSave and onSaveQuit are null for a game that is not kept in a slot (a test scenario)
 * @param {any} [T] data/text.json menus
 * @returns {HTMLElement}
 */
export function pauseMenu(cb, T = { pauseSave: 'Save', pauseSaveQuit: 'Save and quit to menu' }) {
  return el('div', { class: 'menu-screen dim' },
    el('div', { class: 'menu-card small' },
      el('h2', {}, 'Paused'),
      el('div', { class: 'menu-buttons' },
        el('button', { class: 'btn btn-big', onclick: cb.onResume }, 'Resume'),
        cb.onSave ? el('button', { class: 'btn btn-big', 'data-menu': 'save', onclick: cb.onSave }, T.pauseSave) : null,
        el('button', { class: 'btn btn-big', onclick: cb.onSettings }, 'Settings'),
        el('button', { class: 'btn btn-big', onclick: cb.onControls }, 'Controls'),
        cb.onSaveQuit ? el('button', { class: 'btn btn-big', 'data-menu': 'savequit', onclick: cb.onSaveQuit }, T.pauseSaveQuit) : null,
        el('button', { class: 'btn btn-big', onclick: cb.onQuit }, 'Quit to main menu')),
      el('p', { class: 'menu-note' }, 'Esc closes this menu.')));
}

/**
 * Controls list.
 * @param {any} controls data/controls.json
 * @returns {HTMLElement}
 */
export function controlsBody(controls) {
  const row = ([what, keys]) => el('tr', {}, el('td', {}, what), el('td', { class: 'keys' }, keys));
  return el('div', { class: 'controls' },
    el('table', {}, el('tbody', {}, ...controls.help.map(row))),
    el('h3', {}, 'Coming in later milestones'),
    el('table', { class: 'later' }, el('tbody', {}, ...controls.comingLater.map(row))),
    el('p', { class: 'small' }, 'W always moves up the screen. Keys are read by position, so they work on any keyboard layout.'));
}

function slider(label, value, onInput, fmt = (v) => Math.round(v * 100) + '%') {
  const out = el('output', {}, fmt(value));
  const input = el('input', { type: 'range', min: 0, max: 1, step: 0.01, value, 'aria-label': label });
  input.addEventListener('input', () => { const v = Number(input.value); out.textContent = fmt(v); onInput(v); });
  return el('label', { class: 'setting' }, el('span', {}, label), input, out);
}

function toggle(label, value, onChange, note) {
  const input = el('input', { type: 'checkbox', checked: value });
  input.addEventListener('change', () => onChange(input.checked));
  return el('label', { class: 'setting toggle' }, input, el('span', {}, label), note ? el('small', {}, note) : null);
}

/**
 * Settings window body with tabs: Video, Audio, Controls, Accessibility.
 * @param {any} settings live settings
 * @param {any} controls data/controls.json
 * @param {(what: string) => void} changed called after a change (also saves)
 * @returns {HTMLElement}
 */
export function settingsBody(settings, controls, changed) {
  const pane = el('div', { class: 'tab-pane' });
  const tabs = ['Video', 'Audio', 'Controls', 'Accessibility'];
  const bar = el('div', { class: 'tabs', role: 'tablist' });
  const show = (name) => {
    for (const b of bar.children) b.setAttribute('aria-selected', String(b.textContent === name));
    clear(pane);
    if (name === 'Video') {
      pane.append(
        el('label', { class: 'setting' }, el('span', {}, 'Interface size'), (() => {
          const i = el('input', { type: 'range', min: 0.8, max: 1.5, step: 0.05, value: settings.uiScale, 'aria-label': 'Interface size' });
          const o = el('output', {}, Math.round(settings.uiScale * 100) + '%');
          i.addEventListener('input', () => { settings.uiScale = Number(i.value); o.textContent = Math.round(settings.uiScale * 100) + '%'; changed('uiScale'); });
          i._out = o;
          return el('span', { class: 'pair' }, i, o);
        })()),
        toggle('Sharp detail on high-resolution screens', settings.maxPixelRatio > 1, (v) => { settings.maxPixelRatio = v ? 2 : 1; changed('video'); }, 'Turn off if the game runs slowly.'),
        toggle('Show frames per second', settings.showFps, (v) => { settings.showFps = v; changed('video'); }),
        toggle('Heat shimmer at midday', settings.heatShimmer, (v) => { settings.heatShimmer = v; changed('video'); }, 'Arrives with weather (Milestone 7).'));
    } else if (name === 'Audio') {
      pane.append(
        toggle('Mute all sound', settings.muted, (v) => { settings.muted = v; changed('audio'); }),
        slider('Master', settings.volume.master, (v) => { settings.volume.master = v; changed('audio'); }),
        slider('Effects', settings.volume.effects, (v) => { settings.volume.effects = v; changed('audio'); }),
        slider('Wind and wildlife', settings.volume.ambience, (v) => { settings.volume.ambience = v; changed('audio'); }),
        slider('Interface clicks', settings.volume.interface, (v) => { settings.volume.interface = v; changed('audio'); }),
        slider('Menu drone', settings.volume.menu, (v) => { settings.volume.menu = v; changed('audio'); }));
    } else if (name === 'Controls') {
      pane.append(controlsBody(controls), el('p', { class: 'small' }, 'Changing keys arrives in Milestone 8.'));
    } else {
      pane.append(
        toggle('Screen shake', settings.screenShake, (v) => { settings.screenShake = v; changed('access'); }, 'Used once fighting arrives (Milestone 2).'),
        el('p', { class: 'small' }, 'Use Interface size (Video) for larger text. Warnings always use words and symbols as well as colour.'));
    }
  };
  for (const name of tabs) bar.appendChild(el('button', { class: 'tab', role: 'tab', onclick: () => show(name) }, name));
  show('Video');
  return el('div', { class: 'settings' }, bar, pane);
}

/**
 * The death screen (reference 08): the cause, how long you lasted and what you did, the last five
 * things that happened, and Try again (same seed), New seed or Main menu.
 * @param {any} text data/text.json death
 * @param {{cause:string, survived:string, distance:string, kills:number, hits:number, days?:number, planks?:number, built?:number, events:{clock:string, text:string}[]}} s
 * @param {{onAgain: () => void, onNewSeed: () => void, onMenu: () => void}} cb
 * @returns {HTMLElement}
 */
export function deathScreen(text, s, cb) {
  const L = text.labels, B = text.buttons;
  const row = (label, value) => el('div', { class: 'death-row' }, el('span', { class: 'death-label' }, label), el('span', { class: 'death-value' }, String(value)));
  return el('div', { class: 'menu-screen death-screen' },
    el('div', { class: 'menu-card death-card', role: 'dialog', 'aria-label': text.title },
      el('h1', { class: 'death-title' }, text.title),
      el('p', { class: 'death-cause' }, s.cause),
      s.note ? el('p', { class: 'death-note' }, s.note) : null,
      el('div', { class: 'death-stats' }, row(L.survived, s.survived), row(L.days, s.days ?? 0), row(L.distance, s.distance), row(L.kills, s.kills), row(L.hits, s.hits), row(L.planks, s.planks ?? 0), row(L.built, s.built ?? 0)),
      el('h2', { class: 'death-happened' }, L.happened),
      el('div', { class: 'death-events' }, ...s.events.map((e) => el('div', { class: 'death-event' }, el('span', { class: 'death-time' }, e.clock), el('span', {}, e.text)))),
      el('div', { class: 'death-buttons' },
        el('button', { class: 'btn btn-big', onclick: cb.onAgain }, B.again),
        el('button', { class: 'btn btn-big', onclick: cb.onNewSeed }, B.newSeed),
        el('button', { class: 'btn btn-big', onclick: cb.onMenu }, B.menu))));
}
