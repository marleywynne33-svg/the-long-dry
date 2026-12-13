/**
 * Loot totals across many seeds (debug panel and tools/lootreport.mjs): for each item, how many turn
 * up in a whole farm on average, in how many runs at least one does, and the totals by category, so
 * the tables can be balanced. Rolls every container for each seed without touching the game's own
 * random numbers. No DOM.
 */
import { rollLoot } from '../systems/loot.js';
import { itemDef } from '../entities/items.js';

/**
 * Roll every container for seeds 'loot-0' .. 'loot-(n-1)' at a scarcity.
 * @param {any} sim a simulation to borrow the world and containers from (left as it was)
 * @param {number} n
 * @param {string} level plentiful | normal | scarce
 * @returns {{seeds:number, level:string, rows:{id:string, name:string, category:string, perRun:number, runsWithAny:number}[], perRun:number, emptyShare:number, byCategory:Object<string, number>}}
 */
export function lootTotals(sim, n, level) {
  const keepSeed = sim.seedText, keepLevel = sim.opts.loot, keepUid = sim.nextUid;
  sim.opts.loot = level;
  const total = new Map(), runs = new Map();
  let empty = 0, boxes = 0, all = 0;
  const boxesNow = [...sim.containers.values()].filter((c) => c.kind !== 'body');
  try {
    for (let s = 0; s < n; s++) {
      sim.seedText = 'loot-' + s;
      const seen = new Set();
      for (const c of boxesNow) {
        const items = rollLoot(sim, c);
        boxes++;
        if (!items.length) empty++;
        for (const it of items) {
          total.set(it.id, (total.get(it.id) || 0) + it.qty);
          seen.add(it.id);
          all += it.qty;
        }
      }
      for (const id of seen) runs.set(id, (runs.get(id) || 0) + 1);
    }
  } finally {
    sim.seedText = keepSeed; sim.opts.loot = keepLevel; sim.nextUid = keepUid;
  }
  /** @type {Object<string, number>} */
  const byCategory = {};
  const rows = [...total.keys()].map((id) => {
    const d = itemDef(sim.data, id);
    byCategory[d.category] = (byCategory[d.category] || 0) + total.get(id) / n;
    return { id, name: d.name, category: d.category, perRun: total.get(id) / n, runsWithAny: (runs.get(id) || 0) / n };
  }).sort((a, b) => b.perRun - a.perRun);
  return { seeds: n, level, rows, perRun: all / n, emptyShare: empty / boxes, byCategory };
}

/**
 * The report as plain text (one line per item).
 * @param {ReturnType<typeof lootTotals>} r
 * @returns {string}
 */
export function lootReportText(r) {
  const lines = [`Loot across ${r.seeds} seeds, ${r.level}: ${r.perRun.toFixed(1)} things a farm, ${(100 * r.emptyShare).toFixed(0)}% of containers empty.`, ''];
  lines.push('By category (per farm): ' + Object.entries(r.byCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', '));
  lines.push('');
  for (const row of r.rows) lines.push(`${row.name.padEnd(22)} ${row.perRun.toFixed(2).padStart(6)} a farm   in ${(100 * row.runsWithAny).toFixed(0).padStart(3)}% of runs`);
  return lines.join('\n');
}
