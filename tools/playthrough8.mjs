/**
 * Play-through 8 of Milestone 6: a scripted week. From a new game on the Pryor place a bot gathers, secures the house and tries to reach day 8,
 * driven by real key presses and mouse clicks (tools/week8lib.mjs). The only debug tool is skipping time (src/debug/skip.js), which runs the
 * real simulation without drawing while the bot waits indoors or sleeps, and stops when something is after it.
 * It prints a diary, then what nearly killed it, what ran short, and how many real minutes a player would need.
 * Usage: node tools/playthrough8.mjs [seed] [lastDay]        (writes shots/play8_*.png and shots/week8_report.txt)
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { Session, chromium } from './pt5lib.mjs';
import { Bot } from './week8lib.mjs';
import { dayPlan } from './week8plan.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const seed = process.argv[2] || 'week-run';
const lastDay = Number(process.argv[3]) || 8;
const server = await startServer(6900 + (process.pid % 90));
const profile = process.env.WEEK_PROFILE || '/tmp/week8-profile';
const resume = process.env.WEEK_RESUME === '1';
const browser = await chromium.launchPersistentContext(profile, { viewport: { width: 1600, height: 900 } });
const results = [];
const S = new Session(server.address().port, results, ROOT);
S.shot = async (name) => S.page.screenshot({ path: `${ROOT}/shots/play8_${name}.png` });
const bot = new Bot(S);
const t0 = Date.now();

await S.open(browser, `seed=${seed}`);
if (resume) {
  // Carry on from the save the last run made after the furniture work (a real Continue from the menu).
  await S.page.click('[data-menu="continue"]'); await S.sleep(2500);
  await S.ev(() => window.__longdry.game.setPaused(false));
  bot.resumed = true; bot.tracking = true;
} else await S.newGameFromMenu({ slot: 1, permadeath: true });
await S.ev(() => { const c = window.__longdry.game.renderer.camera; c.zoom = c.targetZoom = 1.4; });
const start = await bot.status();
console.log(`The week starts on day ${start.day} at ${start.clock}: pack ${start.food.join(',') || 'nothing'}, tank ${start.tank} L`);

let s = start;
try {
  for (let day = 1; day < lastDay && !s.dead; day++) {
    s = await dayPlan(bot, S, day, lastDay);
    bot.track(s);
  }
} catch (e) {
  console.log('The script stopped: ' + (e && e.stack || e));
}
s = await bot.status();
bot.track(s);
await S.shot('final');

const real = bot.minutes.active / 60 + bot.minutes.idle / 60 / 5 + bot.minutes.sleep / 60 / 20;
const gameDays = (s.minutes - start.minutes) / 1440;
const lines = [
  `Result: ${s.dead ? 'DIED' : 'alive'} on day ${s.day} at ${s.clock} (${gameDays.toFixed(2)} game days played).`,
  `Lowest condition ${bot.lowest.condition.toFixed(0)} (${bot.lowest.at.condition || '-'}), lowest blood ${bot.lowest.blood.toFixed(0)} (${bot.lowest.at.blood || '-'}).`,
  `Worst needs: ${Object.keys(bot.worst).filter((k) => !k.endsWith('At')).map((k) => `${k} ${bot.worst[k].toFixed(0)} (${bot.worst[k + 'At'] || '-'})`).join(', ')}.`,
  `Closest awake zombie: ${bot.closest.d.toFixed(1)} m on day ${bot.closest.day} at ${bot.closest.clock} (${bot.closest.state}).`,
  `Ran shortest of: ${Object.entries(bot.shortest).map(([k, v]) => `${k} down to ${typeof v.v === 'number' ? v.v.toFixed(1) : v.v} (${v.at})`).join('; ')}.`,
  `Zombies put down ${s.kills}, hits taken ${s.hits}; planks still up ${s.planksUp}; power ${s.powerOut ? 'out' : 'on'}, water ${s.waterOut ? 'out' : 'on'}.`,
  `Game minutes: ${bot.minutes.active.toFixed(0)} played (walking, searching, building, fighting), ${bot.minutes.idle.toFixed(0)} waited indoors (skipped), ${bot.minutes.sleep.toFixed(0)} asleep (skipped).`,
  `A player would need about ${real.toFixed(0)} real minutes (active play at 1x, waiting at 5x, sleep at 20x). The bot took ${((Date.now() - t0) / 60000).toFixed(0)} minutes of wall-clock time.`,
  '', 'Diary:', ...bot.diary,
];
fs.writeFileSync(`${ROOT}/shots/week8_report.txt`, lines.join('\n') + '\n');
console.log('\n' + lines.slice(0, 8).join('\n'));
S.record(8, 'a scripted week from a new game on the Pryor place', !s.dead && s.day >= lastDay, `${lines[0]} ${lines[1]}`);
await browser.close(); server.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
