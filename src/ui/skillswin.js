/**
 * The skills window (K, reference 28) and the handbook panel opened by Read. The skills window lists the eight skills
 * with their level, how far they are to the next, and what a level gives; the others are listed as not yet in use.
 * The book panel says what the book does, shows how much has been read, and starts, resumes or stops reading.
 * Both only read the simulation; the buttons send commands like any other menu.
 */
import { el, clear } from './dom.js';
import { skillsOf, xpForLevel, levelForXp, boosted } from '../systems/skills.js';
import { bookOf, minutesLeft } from '../systems/books.js';
import { itemDef } from '../entities/items.js';

export class SkillsWindow {
  /**
   * @param {import('./windows.js').WindowManager} windows
   * @param {any} files data files
   * @param {() => any} getGame
   */
  constructor(windows, files, getGame) {
    this.windows = windows; this.files = files; this.getGame = getGame;
    /** @type {HTMLElement|null} */
    this.body = null;
    this.key = '';
    this.frame = 0;
  }

  /** @returns {boolean} */
  get isOpen() { return !!this.body; }

  /** Open or close it (K). @returns {void} */
  toggle() { if (this.body) this.windows.close('skills'); else this.open(); }

  /** Open it, or bring it to the front. @returns {void} */
  open() {
    if (this.body) { this.windows.show('skills', '', this.body); return; }
    this.body = el('div', { class: 'skills' });
    this.key = '';
    this.render();
    this.windows.show('skills', this.files.text.skills.title + ' (K)', this.body, {
      width: Math.min(720, window.innerWidth - 40), at: { x: Math.min(120, 20), y: 110 }, gameKeys: true, onClose: () => { this.body = null; },
    });
  }

  /** Close it. @returns {void} */
  close() { this.windows.close('skills'); }

  /** Every frame: refresh a few times a second. @returns {void} */
  update() { if (this.body && ++this.frame % 6 === 0) this.render(); }

  /** Build the window from the simulation. */
  render() {
    const game = this.getGame();
    if (!game || !this.body) return;
    const sim = game.sim, cfg = this.files.skills, T = this.files.text.skills, sk = skillsOf(sim);
    const key = JSON.stringify([sk.xp, sk.boost]);
    if (key === this.key) return;
    this.key = key;
    clear(this.body);
    this.body.appendChild(el('div', { class: 'skills-head' }, 'LEVEL · PROGRESS TO THE NEXT'));
    for (const s of cfg.list.filter((x) => x.inUse)) {
      const xp = sk.xp[s.id] || 0, level = levelForXp(cfg, xp), top = level >= cfg.maxLevel;
      const lo = xpForLevel(cfg, level), hi = xpForLevel(cfg, level + 1);
      const frac = top ? 1 : (xp - lo) / (hi - lo);
      const bar = el('div', { class: 'skill-bar', title: top ? T.top : T.xp.replace('{xp}', String(Math.floor(xp - lo))).replace('{next}', String(hi - lo)) },
        el('div', { class: 'skill-fill' + (boosted(sim, s.id) ? ' boosted' : ''), style: { width: Math.round(frac * 100) + '%' } }));
      this.body.appendChild(el('div', { class: 'skill-row', title: s.about + ' ' + T.earns + ': ' + s.earns },
        el('span', { class: 'skill-name' }, s.name), el('span', { class: 'skill-level' }, String(level)), bar, el('span', { class: 'skill-short' }, s.short)));
    }
    const rest = cfg.list.filter((x) => !x.inUse).map((x) => x.name).join(', ');
    this.body.appendChild(el('div', { class: 'skill-row idle' }, el('span', { class: 'skill-rest' }, rest), el('span', { class: 'skill-short' }, T.notInUse.toLowerCase())));
    for (const s of cfg.list.filter((x) => x.inUse && boosted(sim, x.id))) {
      this.body.appendChild(el('div', { class: 'skill-book' }, 'Book bonus: ' + s.name + ' XP ×' + cfg.reading.xpMultiplier + ' until level ' + sk.boost[s.id] + ' is passed.'));
    }
    this.body.appendChild(el('div', { class: 'skills-foot' }, T.footer));
  }
}

export class BookWindow {
  /**
   * @param {import('./windows.js').WindowManager} windows
   * @param {any} files data files
   * @param {() => any} getGame
   */
  constructor(windows, files, getGame) {
    this.windows = windows; this.files = files; this.getGame = getGame;
    /** @type {HTMLElement|null} */
    this.body = null;
    this.uid = 0;
    this.key = '';
    this.frame = 0;
  }

  /**
   * Open the panel for a book you carry.
   * @param {number} uid
   * @returns {void}
   */
  open(uid) {
    this.uid = uid;
    const game = this.getGame(), it = game && game.sim.player.inv.find((i) => i.uid === uid);
    if (!it || !bookOf(game.sim, it)) return;
    if (this.body) { this.windows.close('book'); }
    this.body = el('div', { class: 'book' });
    this.key = '';
    this.render();
    const b = bookOf(game.sim, it), name = itemDef(game.sim.data, it.id).name;
    this.windows.show('book', name + ', levels ' + b.from + ' to ' + b.to, this.body, { width: Math.min(560, window.innerWidth - 40), at: { x: window.innerWidth - Math.min(560, window.innerWidth - 40) - 20, y: 250 }, gameKeys: true, onClose: () => { this.body = null; } });
  }

  /** Close it. @returns {void} */
  close() { this.windows.close('book'); }

  /** Every frame: keep the bar and buttons true. @returns {void} */
  update() { if (this.body && ++this.frame % 4 === 0) this.render(); }

  /** Build the panel. */
  render() {
    const game = this.getGame();
    if (!game || !this.body) return;
    const sim = game.sim, it = sim.player.inv.find((i) => i.uid === this.uid);
    if (!it) { this.close(); return; }
    const b = bookOf(sim, it), cfg = this.files.skills, mins = cfg.reading.minutes;
    const skill = cfg.list.find((s) => s.id === b.skill).name, done = Math.round(Math.min(1, it.read || 0) * mins);
    const reading = sim.player.queue.some((a) => a.kind === 'read' && a.uid === this.uid);
    const finished = (it.read || 0) >= 1;
    const key = [done, reading, finished, minutesLeft(sim, it).toFixed(1)].join('|');
    if (key === this.key) return;
    this.key = key;
    clear(this.body);
    const go = el('button', { class: 'btn', onclick: () => { game.command({ do: 'read', uid: this.uid }); } }, done > 0 ? this.files.text.skills.keepReadingBtn : this.files.text.skills.readBtn);
    if (reading || finished) go.disabled = true;
    const stop = el('button', { class: 'btn', onclick: () => { game.command({ do: 'stopRead' }); } }, this.files.text.skills.putDownBtn);
    if (!reading) stop.disabled = true;
    this.body.append(
      el('p', {}, 'Doubles ' + skill + ' XP until level ' + b.to + ' is passed.'),
      el('p', {}, 'Time: ' + mins + ' game minutes. You can stop and resume.'),
      el('p', {}, 'You need light to read, and no zombie in sight. Noise: none.'),
      el('div', { class: 'book-progress' }, 'Read so far: ', el('div', { class: 'skill-bar wide' }, el('div', { class: 'skill-fill', style: { width: Math.round((done / mins) * 100) + '%' } })), ' ' + done + ' of ' + mins + ' min'),
      el('div', { class: 'book-buttons' }, go, stop));
  }
}
