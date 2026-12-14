/**
 * Log lines for searching, eating, drinking, dressing and being interrupted (data/text.json
 * inventory.log). Systems emit events; this turns them into short, plain lines for the HUD log.
 */
import { itemDef } from '../entities/items.js';

/**
 * A list of names in plain English: "a, b and c".
 * @param {string[]} names
 * @returns {string}
 */
export function listWords(names) {
  if (names.length <= 1) return names[0] || '';
  return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}

/**
 * Subscribe the inventory log lines.
 * @param {any} sim
 * @returns {void}
 */
export function attachInventoryLog(sim) {
  const T = sim.data.files.text.inventory, L = T.log;
  const say = (text, tone = 'info') => { if (text) sim.bus.emit('message', { text, tone }); };
  const name = (id) => itemDef(sim.data, id).name.toLowerCase();
  sim.bus.on('containerSearched', (e) => {
    if (!e.first) return;
    const c = sim.containers.get(e.id);
    const where = (c && c.kind === 'body' ? T.body : e.name).toLowerCase();
    if (!c || !c.items.length) { say(T.foundNone.replace('{name}', where)); return; }
    // Group alike things: "water bottle ×3" rather than the same name three times.
    const counts = new Map();
    for (const i of c.items) counts.set(i.id, (counts.get(i.id) || 0) + i.qty);
    const names = [...counts].map(([id, n]) => name(id) + (n > 1 ? ' ×' + n : ''));
    const shown = names.length > 4 ? names.slice(0, 3).concat([L.more.replace('{n}', String(names.length - 3))]) : names;
    say(T.foundSome.replace('{n}', listWords(shown)).replace('{name}', where));
  });
  sim.bus.on('actionsCancelled', (e) => say(T.cancelled[e.cause] || '', e.cause === 'hurt' ? 'warn' : 'info'));
  sim.bus.on('ate', (e) => say(L[e.finished ? 'ateAll' : 'ate'].replace('{name}', e.name.toLowerCase()) + (e.fresh === 'rotten' ? ' ' + L.tasteRotten : e.fresh === 'stale' ? ' ' + L.tasteStale : '') + (e.left ? ' ' + L.left.replace('{name}', name(e.left)) : '')));
  sim.bus.on('drank', (e) => {
    if (e.id === 'water') { say(L.drankFrom.replace('{name}', e.name.toLowerCase())); return; }
    say(L[e.finished ? 'drankAll' : 'drank'].replace('{name}', e.name.toLowerCase()) + (e.left ? ' ' + L.left.replace('{name}', name(e.left)) : ''));
  });
  sim.bus.on('bottleFilled', (e) => say(L.filled.replace('{name}', e.name.toLowerCase())));
  sim.bus.on('splashed', () => say(L.splashed));
  sim.bus.on('tinOpened', (e) => say(L.opened.replace('{name}', name(e.id))));
  sim.bus.on('equipped', (e) => say(L[e.slot === 'main' ? 'equipped' : e.slot === 'off' ? 'held' : e.slot === 'belt' ? 'belted' : 'wore'].replace('{name}', e.name.toLowerCase())));
  sim.bus.on('unequipped', (e) => say(L.tookOff.replace('{name}', e.name.toLowerCase())));
  sim.bus.on('torchRefilled', () => say(L.refilled));
}
