/**
 * The inventory windows (I or Tab; reference 09): yours on the left with the load bar, the open
 * container and the floor within reach on the right. Drag and drop between them (or onto the game
 * to drop at your feet), double-click to move a stack across, Shift-click to move every one of a
 * kind, Take all, sort and filter, tooltips, right-click for actions. The game keeps running and
 * WASD still walks; nothing here ever swings your weapon. Walking out of reach closes the container
 * panel. Every change goes to the simulation as a command.
 */
import { el, clear } from './dom.js';
import { arrange, fillRows, tooltipFor, listKey, fmtKg, SORTS } from './invlist.js';
import { loadInfo, carryLimit } from '../systems/inventory.js';
import { getContainer, inReach, containersInReach, floorId } from '../systems/containers.js';
import { itemChoices } from '../systems/choices.js';
import { itemDef } from '../entities/items.js';

export class InventoryWindows {
  /**
   * @param {import('./windows.js').WindowManager} windows
   * @param {HTMLElement} root
   * @param {any} files data files (text)
   * @param {() => any} getGame
   * @param {import('./contextmenu.js').ContextMenu} menu
   */
  constructor(windows, root, files, getGame, menu) {
    this.windows = windows;
    this.T = files.text.inventory;
    this.root = root;
    this.getGame = getGame;
    this.menu = menu;
    /** @type {string|null} the open container */
    this.boxId = null;
    this.sort = { you: 'category', box: 'category' };
    this.filter = { you: 'all', box: 'all' };
    this.keys = { you: '', box: '', floor: '', load: '' };
    this.tip = el('div', { class: 'inv-tip panel', hidden: true });
    root.appendChild(this.tip);
    this.drag = null;
    this._buildYou();
    this._buildBox();
    window.addEventListener('pointermove', (e) => this._dragMove(e));
    window.addEventListener('pointerup', (e) => this._dragEnd(e));
  }

  /** Is either window open? */
  get isOpen() { return this.windows.open.has('inv-you') || this.windows.open.has('inv-box'); }

  _text() { return this.T; }

  _buildYou() {
    this.loadText = el('div', { class: 'inv-load-text' });
    this.loadFill = el('div', { class: 'inv-load-fill' });
    this.loadBar = el('div', { class: 'inv-load-bar' }, this.loadFill, el('div', { class: 'inv-tick', style: { left: (100 / 1.5) + '%' } }), el('div', { class: 'inv-tick', style: { left: (125 / 1.5) + '%' } }));
    this.loadNote = el('div', { class: 'inv-load-note' });
    this.youList = el('div', { class: 'inv-list', role: 'list', 'data-drop': 'inv' });
    this.youSort = el('button', { class: 'inv-btn', onclick: () => this._cycleSort('you') });
    this.youFilter = el('button', { class: 'inv-btn', onclick: () => this._cycleFilter('you') });
    this.youBody = el('div', { class: 'inv-pane', 'data-drop': 'inv' }, this.loadText, this.loadBar, this.loadNote, this._head(), this.youList,
      el('div', { class: 'inv-buttons' }, this.youSort, this.youFilter));
  }

  _buildBox() {
    this.boxNote = el('div', { class: 'inv-box-note' });
    this.boxList = el('div', { class: 'inv-list', role: 'list' });
    this.boxSection = el('div', { class: 'inv-section inv-boxsec' }, this.boxNote, this._head(), this.boxList);
    this.floorTitle = el('div', { class: 'inv-sub' });
    this.floorList = el('div', { class: 'inv-list', role: 'list' });
    this.floorSection = el('div', { class: 'inv-section' }, this.floorTitle, this.floorList);
    this.takeAllBtn = el('button', { class: 'inv-btn', onclick: () => this._takeAll() });
    this.boxSort = el('button', { class: 'inv-btn', onclick: () => this._cycleSort('box') });
    this.boxFilter = el('button', { class: 'inv-btn', onclick: () => this._cycleFilter('box') });
    this.boxBody = el('div', { class: 'inv-pane' }, this.boxSection, this.floorSection, el('div', { class: 'inv-buttons' }, this.takeAllBtn, this.boxSort, this.boxFilter));
  }

  _head() {
    const C = this.T.columns;
    return el('div', { class: 'inv-head' }, el('span', { class: 'inv-name' }, C.item), el('span', { class: 'inv-kg' }, C.kg), el('span', { class: 'inv-state' }, C.state));
  }

  /**
   * Open the windows, optionally on a container.
   * @param {string|null} [boxId]
   * @returns {void}
   */
  open(boxId) {
    const game = this.getGame(), T = this._text();
    if (boxId !== undefined) this.boxId = boxId && !boxId.startsWith('floor:') ? boxId : this.boxId;
    const cx = window.innerWidth / 2;
    this.windows.show('inv-you', T.you, this.youBody, { width: 440, at: { x: cx - 520, y: 90 }, gameKeys: true, onClose: () => this.windows.close('inv-box') });
    this.windows.show('inv-box', this._boxTitle(game), this.boxBody, { width: 440, at: { x: cx + 80, y: 90 }, gameKeys: true, onClose: () => { this.boxId = null; } });
    this.keys = { you: '', box: '', floor: '', load: '' };
    this.update();
  }

  /** Close both windows. */
  close() {
    this.windows.close('inv-box');
    this.windows.close('inv-you');
    this.boxId = null;
    this._hideTip();
  }

  /** I or Tab: open or close. */
  toggle() { if (this.isOpen) this.close(); else this.open(null); }

  _boxTitle(game) {
    const T = game.sim.data.files.text.inventory;
    if (!this.boxId) return T.floor;
    const c = getContainer(game.sim, this.boxId);
    return c ? (c.kind === 'body' ? T.body : c.name) : T.floor;
  }

  _send(cmd) { const g = this.getGame(); if (g) g.command(cmd); }

  _cycleSort(side) { this.sort[side] = SORTS[(SORTS.indexOf(this.sort[side]) + 1) % SORTS.length]; this.keys[side] = ''; this.keys.floor = ''; this.update(); }

  _cycleFilter(side) {
    const cats = ['all', ...this.getGame().sim.data.files.items.categories.map((c) => c.id)];
    this.filter[side] = cats[(cats.indexOf(this.filter[side]) + 1) % cats.length];
    this.keys[side] = ''; this.keys.floor = '';
    this.update();
  }

  _takeAll() {
    const game = this.getGame();
    if (this.boxId) this._send({ do: 'takeAll', from: this.boxId });
    else for (const c of containersInReach(game.sim)) if (c.kind === 'floor' && c.items.length) this._send({ do: 'takeAll', from: c.id });
  }

  /** The floor containers within reach, with their items. */
  _floor(sim) { return containersInReach(sim).filter((c) => c.kind === 'floor' && c.items.length); }

  /**
   * Refresh from the simulation (every frame while open). Rows are rebuilt only when they change.
   * @returns {void}
   */
  update() {
    if (!this.isOpen) return;
    const game = this.getGame(), sim = game.sim, T = sim.data.files.text.inventory;
    // Walking out of reach closes the container panel.
    if (this.boxId) {
      const c = getContainer(sim, this.boxId);
      if (!c || !inReach(sim, c)) {
        if (game.ui.hud) game.ui.hud.log(T.closedOutOfReach.replace('{name}', c ? (c.kind === 'body' ? T.body : c.name).toLowerCase() : ''), 'info');
        this.boxId = null; this.keys.box = '';
      }
    }
    const busy = new Set();
    for (const a of sim.player.queue || []) if (a.kind === 'move') busy.add(a.uid);
    const busyKey = [...busy].join(',');
    // Load bar and words.
    const L = loadInfo(sim);
    const loadKey = L.kg.toFixed(2) + '/' + L.limit + '/' + L.index;
    if (loadKey !== this.keys.load) {
      this.keys.load = loadKey;
      this.loadText.textContent = T.load.replace('{kg}', L.kg.toFixed(1)).replace('{limit}', String(carryLimit(sim))) + '  ·  ' + L.word;
      this.loadText.className = 'inv-load-text stage-' + L.index;
      this.loadFill.style.width = Math.min(100, (100 * L.ratio) / 1.5) + '%';
      this.loadFill.className = 'inv-load-fill stage-' + L.index;
      const bags = sim.player.inv.filter((i) => i.slot && itemDef(sim.data, i.id).bag).map((i) => T.bagPart.replace('{kg}', String(itemDef(sim.data, i.id).bag)).replace('{name}', itemDef(sim.data, i.id).name.toLowerCase()));
      this.loadNote.textContent = T.limitParts.replace('{bags}', bags.join('')) + '.' + (L.note ? ' ' + L.note : '');
    }
    const youKey = listKey(sim.player.inv) + this.sort.you + this.filter.you + busyKey;
    if (youKey !== this.keys.you) {
      this.keys.you = youKey;
      fillRows(this.youList, game, arrange(sim.data, sim.player.inv, this.sort.you, this.filter.you, true), 'inv', busy, T.emptyYou);
      this.youSort.textContent = T.sort + ': ' + T.sortBy[this.sort.you];
      this.youFilter.textContent = T.filter + ': ' + this._catName(sim, this.filter.you);
    }
    const c = this.boxId ? getContainer(sim, this.boxId) : null;
    this.boxSection.hidden = !c;
    this.floorTitle.hidden = !c;
    if (c) {
      this.boxList.setAttribute('data-drop', c.id);
      this.boxSection.setAttribute('data-drop', c.id);
      const boxKey = c.id + listKey(c.items) + this.sort.box + this.filter.box + busyKey;
      if (boxKey !== this.keys.box) {
        this.keys.box = boxKey;
        const room = c.roomName ? c.roomName + '  ·  ' : '';
        this.boxNote.textContent = room + (c.searched ? T.searchedCap : T.notSearchedWord) + '  ·  ' + T.capacity.replace('{kg}', String(c.capacity));
        fillRows(this.boxList, game, arrange(sim.data, c.items, this.sort.box, this.filter.box, false), c.id, busy, T.emptyBox);
      }
    }
    const floors = this._floor(sim);
    const here = floorId(Math.floor(sim.player.x), Math.floor(sim.player.y), sim.player.z || 0);
    this.floorSection.setAttribute('data-drop', here);
    const floorKey = floors.map((f) => f.id + listKey(f.items)).join('|') + this.sort.box + this.filter.box + busyKey + here;
    if (floorKey !== this.keys.floor) {
      this.keys.floor = floorKey;
      this.floorTitle.textContent = T.floor;
      clear(this.floorList);
      if (!floors.length) this.floorList.appendChild(el('div', { class: 'inv-empty' }, T.emptyFloor));
      for (const f of floors) {
        const part = el('div', { 'data-drop': here });
        fillRows(part, game, arrange(sim.data, f.items, this.sort.box, this.filter.box, false), f.id, busy, '');
        this.floorList.appendChild(part);
      }
      this.boxSort.textContent = T.sort + ': ' + T.sortBy[this.sort.box];
      this.boxFilter.textContent = T.filter + ': ' + this._catName(sim, this.filter.box);
      this.takeAllBtn.textContent = T.takeAll;
    }
    const w = this.windows.open.get('inv-box');
    if (w) { const t = w.querySelector('.win-title'); const want = this._boxTitle(game); if (t && t.textContent !== want) t.textContent = want; }
  }

  _catName(sim, id) {
    if (id === 'all') return sim.data.files.text.inventory.all;
    const c = sim.data.files.items.categories.find((k) => k.id === id);
    return c ? c.name.toLowerCase() : id;
  }

  /** Where a row's item would go if moved across: you -> the open container or the floor; else -> you. */
  _across(where) {
    const sim = this.getGame().sim;
    if (where !== 'inv') return 'inv';
    return this.boxId || floorId(Math.floor(sim.player.x), Math.floor(sim.player.y), sim.player.z || 0);
  }

  _rowOf(e) { const t = /** @type {HTMLElement} */ (e.target); return t && t.closest ? /** @type {HTMLElement|null} */ (t.closest('.inv-row')) : null; }

  _item(row) {
    const sim = this.getGame().sim, where = row.dataset.where, uid = Number(row.dataset.uid);
    const list = where === 'inv' ? sim.player.inv : (getContainer(sim, where) || { items: [] }).items;
    return { where, it: list.find((i) => i.uid === uid) || null };
  }

  /**
   * Mouse handling for rows inside a window body (attached once by main).
   * @param {HTMLElement} body
   * @returns {void}
   */
  wire(body) {
    body.addEventListener('pointerdown', (e) => {
      const row = this._rowOf(e);
      if (!row || e.button !== 0) return;
      e.preventDefault();
      const { where, it } = this._item(row);
      if (!it) return;
      if (e.shiftKey) { this._send({ do: 'moveKind', from: where, to: this._across(where), id: it.id }); return; }
      this.drag = { row, where, uid: it.uid, id: it.id, x: e.clientX, y: e.clientY, ghost: null };
    });
    body.addEventListener('dblclick', (e) => {
      const row = this._rowOf(e);
      if (!row) return;
      const { where, it } = this._item(row);
      if (it) this._send({ do: 'move', from: where, to: this._across(where), uid: it.uid });
    });
    body.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const row = this._rowOf(e);
      if (!row) return;
      const { where, it } = this._item(row);
      if (!it) return;
      const ch = itemChoices(this.getGame().sim, where, it);
      this._hideTip();
      this.menu.open(e.clientX, e.clientY, ch.title, ch.options, { where, uid: it.uid });
    });
    body.addEventListener('mousemove', (e) => {
      const row = this._rowOf(e);
      if (!row || this.drag && this.drag.ghost) { this._hideTip(); return; }
      const { it } = this._item(row);
      if (!it) { this._hideTip(); return; }
      if (this.tip.dataset.uid !== String(it.uid)) { clear(this.tip); this.tip.appendChild(tooltipFor(this.getGame().sim, it)); this.tip.dataset.uid = String(it.uid); }
      this.tip.hidden = false;
      const r = this.tip.getBoundingClientRect();
      this.tip.style.left = Math.round(Math.min(window.innerWidth - r.width - 6, e.clientX + 16)) + 'px';
      this.tip.style.top = Math.round(Math.min(window.innerHeight - r.height - 6, e.clientY + 12)) + 'px';
    });
    body.addEventListener('mouseleave', () => this._hideTip());
  }

  _hideTip() { this.tip.hidden = true; this.tip.dataset.uid = ''; }

  _dragMove(e) {
    const d = this.drag;
    if (!d) return;
    if (!d.ghost && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    if (!d.ghost) {
      this._hideTip();
      d.ghost = /** @type {HTMLElement} */ (d.row.cloneNode(true));
      d.ghost.className = 'inv-row inv-ghost';
      this.root.appendChild(d.ghost);
      d.row.classList.add('dragging');
    }
    d.ghost.style.left = (e.clientX + 8) + 'px';
    d.ghost.style.top = (e.clientY + 4) + 'px';
    for (const n of this.root.querySelectorAll('.drop-hover')) n.classList.remove('drop-hover');
    const t = this._dropAt(e.clientX, e.clientY);
    if (t && t.node) t.node.classList.add('drop-hover');
  }

  /** The drop target under a point: a pane or section, or the game itself (the floor at your feet). */
  _dropAt(x, y) {
    const under = document.elementFromPoint(x, y);
    if (!under) return null;
    if (under.id === 'game') { const p = this.getGame().sim.player; return { to: floorId(Math.floor(p.x), Math.floor(p.y), p.z || 0), node: null }; }
    const n = /** @type {HTMLElement|null} */ (under.closest('[data-drop]'));
    if (n) return { to: n.dataset.drop, node: n };
    return null;
  }

  _dragEnd(e) {
    const d = this.drag;
    this.drag = null;
    for (const n of this.root.querySelectorAll('.drop-hover')) n.classList.remove('drop-hover');
    if (!d || !d.ghost) return;
    d.ghost.remove();
    d.row.classList.remove('dragging');
    const t = this._dropAt(e.clientX, e.clientY);
    if (!t || !t.to || t.to === d.where) return;
    // Dropping onto the game from a container just takes it (only your own things go on the floor).
    const to = !t.node && d.where !== 'inv' ? 'inv' : t.to;
    if (to === d.where) return;
    this._send({ do: 'move', from: d.where, to, uid: d.uid });
  }
}
