// Development page: every item icon by category, laid out like reference 11. ?big=1 shows them larger.
import { IconBank } from '../src/render/icons.js';

const data = await (await fetch('../data/items.json')).json();
const big = new URLSearchParams(location.search).has('big');
const cv = /** @type {HTMLCanvasElement} */ (document.getElementById('c'));
const dpr = window.devicePixelRatio || 1;
cv.width = 1600 * dpr; cv.height = 900 * dpr; cv.style.width = '1600px'; cv.style.height = '900px';
const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
g.scale(dpr, dpr);
g.fillStyle = '#201e1b'; g.fillRect(0, 0, 1600, 900);
g.fillStyle = '#efe6d2'; g.font = '600 26px system-ui, sans-serif';
g.fillText('Item icons', 40, 44);
const bank = new IconBank();
const S = big ? 44 : 36, colW = 128, rowH = big ? 74 : 64;
let y = 70;
for (const cat of data.categories) {
  const list = data.items.filter((i) => i.category === cat.id);
  g.fillStyle = '#efe6d2'; g.font = '600 16px system-ui, sans-serif';
  g.fillText(cat.name, 40, y + 22);
  list.forEach((it, i) => {
    const cx = 170 + (i % 11) * colW, cy = y + Math.floor(i / 11) * rowH;
    g.fillStyle = '#34302a'; g.fillRect(cx + colW / 2 - S / 2 - 3, cy, S + 6, S + 6);
    bank.draw(g, it.id, cx + colW / 2 - S / 2, cy + 3, S, S * dpr);
    g.fillStyle = '#c9bfa8'; g.font = '11px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText(it.name, cx + colW / 2, cy + S + 18); g.textAlign = 'left';
  });
  y += Math.ceil(list.length / 11) * rowH + 6;
}
document.title += ' ready';
