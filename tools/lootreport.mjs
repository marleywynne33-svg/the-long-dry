// Loot totals across 1000 seeds at each scarcity, written to shots/loot_report.txt (same report as
// the debug panel's button). Usage: node tools/lootreport.mjs [seeds]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGameData } from '../src/core/data.js';
import { createSim } from '../src/systems/sim.js';
import { lootTotals, lootReportText } from '../src/debug/lootreport.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = await loadGameData(async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')));
const n = Number(process.argv[2]) || 1000;
const sim = createSim(data, { seed: 'report', zombies: 0 });
const parts = ['plentiful', 'normal', 'scarce'].map((level) => lootReportText(lootTotals(sim, n, level)));
const out = path.join(ROOT, 'shots', 'loot_report.txt');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, parts.join('\n\n' + '-'.repeat(60) + '\n\n') + '\n');
console.log(parts.map((p) => p.split('\n')[0]).join('\n'));
console.log('written', out);
