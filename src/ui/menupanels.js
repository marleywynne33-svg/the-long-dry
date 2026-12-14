/**
 * The panels that open beside the main menu (Milestone 5, reference 20): the slot list (Load, Export,
 * Delete), the New game choices and Import. They only build elements and call back; main.js does the work.
 */
import { el } from './dom.js';

const PLACE = (m) => (m && m.summary ? m.summary : null);

/** A panel with a title bar and a close button. */
export function panel(title, onClose, ...children) {
  return el('div', { class: 'menu-panel' },
    el('div', { class: 'menu-panel-bar' }, el('span', {}, title), el('button', { class: 'win-close', 'aria-label': 'Close', onclick: onClose }, '×')),
    el('div', { class: 'menu-panel-body' }, ...children));
}

/**
 * One slot as a card. Buttons depend on what is in it.
 * @param {any} s {slot, status, meta, savedAt}
 * @param {any} T data/text.json menus
 * @param {{onLoad?:(n:number)=>void, onExport?:(n:number)=>void, onDelete?:(n:number)=>void}} cb
 */
export function slotCard(s, T, cb) {
  const head = (extra) => el('h3', { class: 'slot-head' }, T.slot + ' ' + s.slot + ' · ' + extra);
  if (s.status === 'empty') return el('div', { class: 'slot empty' }, head(T.empty), el('p', { class: 'slot-meta' }, T.nothingHere));
  if (s.status === 'damaged') {
    return el('div', { class: 'slot damaged' }, head('Damaged'), el('p', { class: 'slot-meta' }, T.damaged),
      el('div', { class: 'slot-buttons' }, cb.onDelete ? deleteButton(s.slot, T, cb.onDelete) : null));
  }
  const sum = PLACE(s.meta) || {};
  return el('div', { class: 'slot' },
    head('Day ' + sum.day + ', ' + sum.clock),
    el('p', { class: 'slot-meta' }, [sum.place, sum.condition, sum.kills + ' put down'].filter(Boolean).join(' · ')),
    el('p', { class: 'slot-perma ' + (s.meta.permadeath ? 'on' : 'off') }, s.meta.permadeath ? T.permaOn : T.permaOff),
    s.status === 'backup' ? el('p', { class: 'slot-meta warn' }, T.usingBackup) : null,
    el('div', { class: 'slot-buttons' },
      cb.onLoad ? el('button', { class: 'btn btn-small', onclick: () => cb.onLoad(s.slot) }, T.load) : null,
      cb.onExport ? el('button', { class: 'btn btn-small', onclick: () => cb.onExport(s.slot) }, T.export) : null,
      cb.onDelete ? deleteButton(s.slot, T, cb.onDelete) : null));
}

/** Delete asks once more before it does anything. */
function deleteButton(slot, T, onDelete) {
  const box = el('span', { class: 'slot-delete' });
  const ask = () => {
    box.replaceChildren(el('span', { class: 'slot-sure' }, T.deleteSure),
      el('button', { class: 'btn btn-small', onclick: () => onDelete(slot) }, T.yesDelete),
      el('button', { class: 'btn btn-small btn-quiet', onclick: rest }, T.cancel));
  };
  const rest = () => box.replaceChildren(el('button', { class: 'btn btn-small', onclick: ask }, T.delete));
  rest();
  return box;
}

/**
 * The Load game list.
 * @param {any[]} slots
 * @param {any} T
 * @param {any} cb {onLoad, onExport, onDelete, onClose}
 */
export function loadPanel(slots, T, cb) {
  return panel(T.loadTitle, cb.onClose, ...slots.map((s) => slotCard(s, T, cb)), el('p', { class: 'menu-fine' }, T.storageNote));
}

/**
 * The New game choices. Starting into a slot that holds a game asks first.
 * @param {any[]} slots
 * @param {any} T menus text
 * @param {any} N data/saves.json newGame
 * @param {{onStart:(o:any)=>void, onClose:()=>void}} cb
 */
export function newGamePanel(slots, T, N, cb) {
  const firstEmpty = slots.find((s) => s.status === 'empty') || slots[0];
  const f = { slot: firstEmpty.slot, permadeath: true, zombies: N.zombiesDefault, loot: N.lootDefault, infection: N.infectionDefault };
  const seed = el('input', { type: 'text', maxlength: '40', placeholder: T.ngSeedHint, 'aria-label': T.ngSeed });
  const slotRow = el('div', { class: 'ng-slots' });
  const select = (label, list, key) => {
    const sel = el('select', { 'aria-label': label }, ...list.map((o) => el('option', { value: o[0], selected: o[0] === f[key] }, o[1])));
    sel.addEventListener('change', () => { f[key] = sel.value; });
    return el('label', { class: 'ng-row' }, el('span', {}, label), sel);
  };
  const paintSlots = () => slotRow.replaceChildren(...slots.map((s) => {
    const sum = PLACE(s.meta);
    const text = s.status === 'empty' ? T.empty : s.status === 'damaged' ? 'Damaged' : 'Day ' + sum.day + ' · ' + (sum.place || '');
    return el('button', { class: 'ng-slot' + (s.slot === f.slot ? ' on' : ''), onclick: () => { f.slot = s.slot; paintSlots(); } }, el('strong', {}, T.slot + ' ' + s.slot), el('span', {}, text));
  }));
  paintSlots();
  const perma = el('input', { type: 'checkbox', checked: true });
  perma.addEventListener('change', () => { f.permadeath = perma.checked; });
  const confirm = el('div', { class: 'ng-confirm', hidden: true });
  const start = () => {
    const s = slots.find((q) => q.slot === f.slot);
    const go = () => cb.onStart({ slot: f.slot, permadeath: f.permadeath, seed: seed.value.trim(), zombies: N.zombies.find((z) => z[0] === f.zombies)[2], loot: f.loot === 'normal' ? null : f.loot, infection: f.infection === 'normal' ? null : f.infection });
    if (s.status === 'empty') { go(); return; }
    const sum = PLACE(s.meta) || {};
    confirm.hidden = false;
    confirm.replaceChildren(el('p', {}, T.ngReplace.replace('{slot}', String(s.slot)).replace('{day}', String(sum.day ?? '?')).replace('{place}', String(sum.place || 'somewhere'))),
      el('div', { class: 'slot-buttons' }, el('button', { class: 'btn btn-small', onclick: go }, T.ngReplaceYes), el('button', { class: 'btn btn-small btn-quiet', onclick: () => { confirm.hidden = true; } }, T.ngBack)));
  };
  return panel(T.newTitle, cb.onClose,
    el('div', { class: 'ng-row stack' }, el('span', {}, T.ngSlot), slotRow),
    el('label', { class: 'ng-row' }, el('span', {}, T.ngPerma), el('span', { class: 'ng-perma' }, perma, el('small', {}, T.ngPermaNote))),
    el('label', { class: 'ng-row' }, el('span', {}, T.ngSeed), seed),
    select(T.ngZombies, N.zombies, 'zombies'), select(T.ngLoot, N.loot, 'loot'), select(T.ngInfection, N.infection, 'infection'),
    confirm,
    el('div', { class: 'slot-buttons ng-go' }, el('button', { class: 'btn btn-big', onclick: start }, T.ngStart)));
}

/**
 * Import a save file into a slot.
 * @param {any[]} slots
 * @param {any} T
 * @param {{onFile:(text:string, slot:number)=>void, onClose:()=>void}} cb
 */
export function importPanel(slots, T, cb) {
  const sel = el('select', { 'aria-label': T.importInto }, ...slots.map((s) => el('option', { value: String(s.slot), selected: s === (slots.find((q) => q.status === 'empty') || slots[0]) }, T.slot + ' ' + s.slot + (s.status === 'empty' ? ' · ' + T.empty : ''))));
  const file = el('input', { type: 'file', accept: '.json,application/json', 'aria-label': T.importChoose, class: 'file-input' });
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    if (!f) return;
    let text = '';
    try { text = await f.text(); } catch { text = ''; }
    file.value = '';
    cb.onFile(text, Number(sel.value));
  });
  const warn = el('p', { class: 'menu-fine warn' });
  const paintWarn = () => { const s = slots.find((q) => q.slot === Number(sel.value)); warn.textContent = s && s.status !== 'empty' ? T.importReplace.replace('{slot}', String(s.slot)) : ''; };
  sel.addEventListener('change', paintWarn);
  paintWarn();
  return panel(T.importTitle, cb.onClose, el('p', { class: 'menu-fine' }, T.importHelp),
    el('label', { class: 'ng-row' }, el('span', {}, T.importInto), sel), warn,
    el('div', { class: 'slot-buttons' }, el('button', { class: 'btn', onclick: () => file.click() }, T.importChoose)), file);
}
