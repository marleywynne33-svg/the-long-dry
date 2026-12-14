/**
 * The main menu and what its buttons open (Milestone 5, reference 20): Continue, New game, Load game
 * (with Export and Delete), Import save and Settings. main.js passes in what it needs; nothing here
 * touches the simulation.
 */
import { mainMenu } from './menus.js';
import { loadPanel, newGamePanel, importPanel } from './menupanels.js';

/**
 * Build the main menu element, with its right-hand panel wired up.
 * @param {any} files data files
 * @param {{saves:any, say:(kind:string, e:any)=>string, T:any, loadSlot:(n:number)=>Promise<boolean>, openSettings:()=>void, newSeed:()=>string, start:(o:any)=>void}} d
 * @returns {Promise<HTMLElement>}
 */
export async function buildMainMenu(files, d) {
  const { saves, say, T } = d, M = files.text.menus;
  const usable = (s) => s.status === 'ok' || s.status === 'backup';
  const hasSave = (await saves.slots()).some(usable);
  /** @type {HTMLElement} */
  const el = mainMenu(files, {
    hasSave,
    onContinue: async () => { const n = await saves.newestSlot(); if (n && !(await d.loadSlot(n))) flash(T.bothDamaged); },
    onNew: () => openNew(),
    onLoad: () => openLoad(),
    onImport: () => openImport(),
    onSettings: d.openSettings,
  });
  const right = () => el.querySelector('.menu-right');
  const show = (node) => right().replaceChildren(node);
  const close = () => right().replaceChildren();
  function flash(text) {
    const old = el.querySelector('.menu-flash'); if (old) old.remove();
    const p = document.createElement('p'); p.className = 'menu-flash'; p.textContent = text; p.setAttribute('role', 'status');
    right().prepend(p);
  }
  /** Plain words for a bad import. */
  const importMessage = (e) => {
    const k = e && e.kind;
    return k === 'badFile' ? M.importBad : k === 'newer' ? M.importNewer : k === 'map' ? M.importMap : k === 'damaged' ? M.importDamaged : say(k, e);
  };
  /** Download a slot as a file. */
  async function exportSlot(slot) {
    try {
      const f = await saves.exportSlot(slot);
      const url = URL.createObjectURL(new Blob([f.text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = f.filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      flash(M.exported + (f.usedBackup ? ' ' + T.usedBackup : ''));
    } catch (e) { flash(e && e.kind === 'empty' ? T.noSaveToLoad : e && e.kind === 'damaged' ? T.bothDamaged : say(e && e.kind, e)); }
  }
  async function openLoad() {
    const draw = async () => show(loadPanel(await saves.slots(), M, {
      onClose: close,
      onLoad: (n) => d.loadSlot(n).then((ok) => { if (!ok) flash(T.bothDamaged); }),
      onExport: exportSlot,
      onDelete: async (n) => {
        try { await saves.remove(n); } catch (e) { flash(say(e && e.kind, e)); }
        await draw();
        if (!(await saves.slots()).some(usable)) { const c = el.querySelector('[data-menu="continue"]'); if (c) c.remove(); }
      },
    }));
    await draw();
  }
  async function openNew() {
    show(newGamePanel(await saves.slots(), M, files.saves.newGame, { onClose: close, onStart: d.start }));
  }
  async function openImport() {
    show(importPanel(await saves.slots(), M, {
      onClose: close,
      onFile: async (text, slot) => {
        try { await saves.importText(text, slot); await openImport(); flash(M.importDone.replace('{slot}', String(slot))); } catch (e) { flash(importMessage(e)); }
      },
    }));
  }
  return el;
}
