/**
 * Item icons, part 3: bags, clothing and everything else.
 */
import { box, bottle, OUTLINE } from './iconkit.js';

/** A garment outline with sleeves: long (to the wrist), short or none. */
function top(k, colour, sleeves, extra) {
  k.path((c) => {
    c.moveTo(11, 6); c.lineTo(8, 7.5);
    if (sleeves === 'long') { c.lineTo(3, 13); c.lineTo(4, 26); c.lineTo(8, 26); c.lineTo(8.5, 15); }
    else if (sleeves === 'short') { c.lineTo(3, 12); c.lineTo(6, 16); c.lineTo(8.5, 14); }
    else { c.quadraticCurveTo(9.5, 12, 8.5, 14); }
    c.lineTo(8.5, 28); c.lineTo(23.5, 28); c.lineTo(23.5, 14);
    if (sleeves === 'long') { c.lineTo(24, 26); c.lineTo(28, 26); c.lineTo(29, 13); }
    else if (sleeves === 'short') { c.lineTo(26, 16); c.lineTo(29, 12); }
    else { c.quadraticCurveTo(22.5, 12, 24, 7.5); }
    c.lineTo(21, 6); c.quadraticCurveTo(16, 10, 11, 6); c.closePath();
  }, colour);
  if (extra) extra(k);
}

/** @type {Object<string, (k:any) => void>} */
/** A handbook: cover colour, darker spine, a mark on the front, and one or two bands for Book One or Two. */
function book(k, cover, spine, vol, mark) {
  k.poly([7, 6, 25, 4, 25, 26, 7, 28], cover);
  k.poly([7, 6, 9.5, 5.6, 9.5, 27.6, 7, 28], spine, 0.9);
  k.poly([9.5, 27.6, 25, 26, 25, 27.5, 9.5, 29.5], '#efe6d2', 0.8);
  mark(k);
  for (let n = 0; n < vol; n++) k.line(12 + n * 3, 24.6 - n * 0.3, 22 + n * 0.5, 23.8 - n * 0.3, '#efe6d2', 0.9);
}

export const WEAR_ICONS = {
  fanny_pack: (k) => {
    k.stick(2, 13, 30, 13, 2.4, '#2b2b2b', 'butt');
    k.path((c) => { c.moveTo(6, 13); c.quadraticCurveTo(16, 11, 26, 13); c.quadraticCurveTo(27, 24, 16, 25); c.quadraticCurveTo(5, 24, 6, 13); c.closePath(); }, '#3b4a6b');
    k.path((c) => { c.moveTo(7, 17); c.quadraticCurveTo(16, 15.5, 25, 17); }, null, 0); k.line(7.5, 17, 24.5, 17, '#c9ced4', 0.8);
    k.rect(23.5, 16, 2.4, 2.4, '#c9ced4', 0.5, 0.6);
    k.rect(14, 11, 4, 4, '#2b2b2b', 0.6, 0.8);
  },
  backpack: (k) => {
    k.path((c) => { c.arc(16, 6, 2.6, Math.PI, 0); }, null, 0); k.ctx.strokeStyle = OUTLINE; k.ctx.lineWidth = 1.4; k.ctx.beginPath(); k.ctx.arc(16, 7, 2.8, Math.PI, 0); k.ctx.stroke();
    k.rect(7, 7, 18, 22, '#4f6b3e', 5);
    k.path((c) => { c.moveTo(7, 13); c.quadraticCurveTo(16, 9, 25, 13); }, null, 0); k.line(8, 13, 24, 13, '#3a5230', 1);
    k.rect(10, 17, 12, 9, '#5e7d4a', 2);
    k.line(11, 19.5, 21, 19.5, '#3a5230', 0.9);
    k.rect(14.6, 18.4, 2.8, 2.4, '#c9a24a', 0.4, 0.6);
    k.shine(8.6, 9, 1.6, 15, 0.25);
  },
  duffel_bag: (k) => {
    k.path((c) => { c.moveTo(12, 13); c.quadraticCurveTo(16, 3, 20, 13); }, null, 0);
    k.ctx.strokeStyle = OUTLINE; k.ctx.lineWidth = 3; k.ctx.beginPath(); k.ctx.moveTo(11, 13); k.ctx.quadraticCurveTo(16, 3, 21, 13); k.ctx.stroke();
    k.ctx.strokeStyle = '#2b2b2b'; k.ctx.lineWidth = 1.4; k.ctx.stroke();
    k.rect(3, 12, 26, 14, '#7a3b2e', 7);
    k.ellipse(5.5, 19, 2.6, 6.5, '#8e4a3a'); k.ellipse(26.5, 19, 2.6, 6.5, '#8e4a3a');
    k.line(8, 15, 24, 15, '#c9ced4', 0.8);
    k.stick(9, 22, 23, 22, 1.4, '#5a2a1e', 'butt');
  },
  shopping_bag: (k) => {
    k.ctx.strokeStyle = OUTLINE; k.ctx.lineWidth = 3;
    for (const x of [11, 21]) { k.ctx.beginPath(); k.ctx.arc(x, 12, 3.4, Math.PI, 0); k.ctx.stroke(); }
    k.ctx.strokeStyle = '#3f8a7a'; k.ctx.lineWidth = 1.4;
    for (const x of [11, 21]) { k.ctx.beginPath(); k.ctx.arc(x, 12, 3.4, Math.PI, 0); k.ctx.stroke(); }
    k.poly([6, 12, 26, 12, 27.5, 29, 4.5, 29], '#3f8a7a');
    k.path((c) => { c.moveTo(12, 24); c.quadraticCurveTo(11, 17, 16, 16); c.quadraticCurveTo(21, 17, 20, 24); c.closePath(); }, '#7ab86a', 0.8);
    k.line(16, 17, 16, 24, '#3f6a2e', 0.7);
  },
  wide_brim_hat: (k) => {
    k.ellipse(16, 21, 14.5, 5.5, '#7a5a3a');
    k.path((c) => { c.moveTo(8.5, 20); c.quadraticCurveTo(8, 9, 16, 8.5); c.quadraticCurveTo(24, 9, 23.5, 20); c.quadraticCurveTo(16, 23, 8.5, 20); c.closePath(); }, '#8e6a44');
    k.path((c) => { c.moveTo(8.7, 17); c.quadraticCurveTo(16, 20, 23.3, 17); c.lineTo(23.5, 20); c.quadraticCurveTo(16, 23, 8.5, 20); c.closePath(); }, '#3a2a1e', 0.9);
    k.line(13, 10.5, 16, 13.5, 'rgba(0,0,0,0.25)', 0.8);
  },
  singlet: (k) => top(k, '#f2f2ee', 'none', (q) => { q.line(16, 12, 16, 27, 'rgba(0,0,0,0.08)', 0.6); q.rect(8.5, 25.6, 15, 2.4, '#d8d8d0', 0, 0.8); }),
  work_shirt: (k) => top(k, '#e8772a', 'long', (q) => {
    q.poly([11, 6, 16, 10, 13.5, 12.5, 10, 8], '#d0621c', 0.9); q.poly([21, 6, 16, 10, 18.5, 12.5, 22, 8], '#d0621c', 0.9);
    q.rect(8.5, 19, 15, 2.6, '#e8ecef', 0, 0.7); q.line(16, 10, 16, 28, OUTLINE, 0.7);
    for (const y of [14, 17, 23]) q.dot(17, y, 0.55, '#f2f2ee');
  }),
  jumper: (k) => top(k, '#3c5a86', 'long', (q) => {
    q.rect(8.5, 25, 15, 3, '#2e476b', 0, 0.8); q.rect(3.6, 23.5, 4.6, 2.5, '#2e476b', 0, 0.7); q.rect(23.8, 23.5, 4.6, 2.5, '#2e476b', 0, 0.7);
    for (let x = 10; x < 23; x += 2.5) for (let y = 13; y < 24; y += 3) q.line(x, y, x + 1, y + 1.4, 'rgba(255,255,255,0.15)', 0.6);
    q.path((c) => { c.moveTo(11, 6); c.quadraticCurveTo(16, 10, 21, 6); c.quadraticCurveTo(16, 12, 11, 6); c.closePath(); }, '#2e476b', 0.8);
  }),
  jeans: (k) => {
    k.path((c) => { c.moveTo(8, 4); c.lineTo(24, 4); c.lineTo(26, 29); c.lineTo(19, 29); c.lineTo(16, 12); c.lineTo(13, 29); c.lineTo(6, 29); c.closePath(); }, '#35538a');
    k.rect(8, 4, 16, 3, '#2a4370', 0, 0.8);
    k.line(12, 7, 11.5, 11, '#e2b93b', 0.6); k.line(20, 7, 20.5, 11, '#e2b93b', 0.6); k.line(16, 7, 16, 11, '#e2b93b', 0.6);
    k.dot(16, 5.5, 0.7, '#c9a24a');
  },
  work_shorts: (k) => {
    k.path((c) => { c.moveTo(7, 7); c.lineTo(25, 7); c.lineTo(27.5, 23); c.lineTo(18.5, 24); c.lineTo(16, 15); c.lineTo(13.5, 24); c.lineTo(4.5, 23); c.closePath(); }, '#a88b5a');
    k.rect(7, 7, 18, 3, '#8a6f44', 0, 0.8);
    k.rect(6.5, 13, 4.5, 4.5, '#957a4c', 0.5, 0.7); k.rect(21, 13, 4.5, 4.5, '#957a4c', 0.5, 0.7);
  },
  boots: (k) => {
    k.path((c) => { c.moveTo(8, 4); c.lineTo(18, 4); c.lineTo(18, 17); c.lineTo(26, 19); c.quadraticCurveTo(29.5, 20.5, 29, 25); c.lineTo(5, 25); c.lineTo(5.5, 17); c.closePath(); }, '#6b4325');
    k.rect(4.5, 25, 25, 3.5, '#2b2b2b', 1);
    for (const y of [8, 11, 14]) k.line(14, y, 18, y - 0.8, '#e9dcc0', 0.7);
    k.rect(8, 4, 10, 2.6, '#5a3820', 0, 0.8);
    k.path((c) => { c.moveTo(21.5, 18); c.quadraticCurveTo(28, 19, 28.5, 25); }, null, 0); k.line(21, 18.3, 24.5, 25, 'rgba(0,0,0,0.25)', 0.8);
  },
  thongs: (k) => {
    for (const [x, r] of [[10, -0.12], [22, 0.12]]) {
      k.ellipse(x, 17.5, 5.2, 11.5, '#2f6fb3', r);
      k.ellipse(x, 17.5, 4, 10.2, '#4a8ad0', r, 0);
      k.line(x, 10, x - 4, 17, '#2b2b2b', 1.4); k.line(x, 10, x + 4, 17, '#2b2b2b', 1.4); k.dot(x, 10, 1, '#2b2b2b');
    }
  },
  leather_jacket: (k) => top(k, '#3a2a22', 'long', (q) => {
    q.poly([11, 6, 16, 13, 13, 16, 9.5, 9], '#4e3a2e', 0.9); q.poly([21, 6, 16, 13, 19, 16, 22.5, 9], '#4e3a2e', 0.9);
    q.line(16, 13, 16, 28, '#b4bcc4', 0.9); q.line(10, 21, 13, 21, '#b4bcc4', 0.7); q.line(19, 21, 22, 21, '#b4bcc4', 0.7);
    q.shine(9.8, 15, 1.6, 10, 0.18);
  }),
  work_gloves: (k) => {
    k.path((c) => {
      c.moveTo(9, 29); c.lineTo(9, 18); c.lineTo(5, 13.5); c.quadraticCurveTo(5, 11, 7.5, 11.5); c.lineTo(10.5, 14);
      c.lineTo(10.5, 6); c.quadraticCurveTo(12.3, 4.5, 14, 6); c.lineTo(14, 4.5); c.quadraticCurveTo(15.8, 3, 17.5, 4.5); c.lineTo(17.5, 5.5);
      c.quadraticCurveTo(19.3, 4, 21, 5.5); c.lineTo(21, 8); c.quadraticCurveTo(22.8, 6.5, 24.5, 8); c.lineTo(24.5, 20); c.lineTo(23, 29); c.closePath();
    }, '#c99a5a');
    for (const x of [14, 17.5, 21]) k.line(x, 6, x, 14, 'rgba(90,60,20,0.5)', 0.7);
    k.rect(8.6, 23, 14.8, 6, '#3a5a8a', 0, 0.9);
  },
  book_carpentry_1: (k) => book(k, '#8a5a2a', '#5e3b1b', 1, (q) => { q.stick(13, 22, 20, 12, 1.9, '#d8c9a0'); q.rect(16.5, 9, 7, 3.4, '#9aa3a8', 0.6, 1); }),
  book_carpentry_2: (k) => book(k, '#8a5a2a', '#5e3b1b', 2, (q) => { q.stick(13, 22, 20, 12, 1.9, '#d8c9a0'); q.rect(16.5, 9, 7, 3.4, '#9aa3a8', 0.6, 1); }),
  book_blunt_1: (k) => book(k, '#7d2a22', '#5a1e18', 1, (q) => { q.stick(13, 22, 21, 11, 2.2, '#d9b67a'); q.circle(21.4, 10.6, 2.1, '#d9b67a', 1); }),
  book_blunt_2: (k) => book(k, '#7d2a22', '#5a1e18', 2, (q) => { q.stick(13, 22, 21, 11, 2.2, '#d9b67a'); q.circle(21.4, 10.6, 2.1, '#d9b67a', 1); }),
  book_firstaid_1: (k) => book(k, '#e4e0d2', '#b9b4a2', 1, (q) => { q.rect(15, 9.5, 3, 10, '#c8332b', 0, 0.9); q.rect(11.5, 13, 10, 3, '#c8332b', 0, 0.9); }),
  book_firstaid_2: (k) => book(k, '#e4e0d2', '#b9b4a2', 2, (q) => { q.rect(15, 9.5, 3, 10, '#c8332b', 0, 0.9); q.rect(11.5, 13, 10, 3, '#c8332b', 0, 0.9); }),
  book_electrical_1: (k) => book(k, '#c99a28', '#8f6c18', 1, (q) => { q.poly([18.5, 8.5, 13, 16.5, 16.5, 16.5, 14.5, 23, 21, 14.5, 17.5, 14.5], '#2b2620', 0.6); }),
  book_electrical_2: (k) => book(k, '#c99a28', '#8f6c18', 2, (q) => { q.poly([18.5, 8.5, 13, 16.5, 16.5, 16.5, 14.5, 23, 21, 14.5, 17.5, 14.5], '#2b2620', 0.6); }),
  newspaper: (k) => {
    k.poly([5, 8, 27, 6, 27, 27, 5, 28], '#e9e4d6');
    k.rect(7.5, 9, 17, 3.2, '#3a3632', 0, 0);
    k.rect(7.5, 14, 7, 6, '#9a948a', 0, 0.7);
    for (let y = 14.5; y < 26; y += 1.8) { k.line(16.5, y, 24.5, y, '#8a847a', 0.6); if (y > 21) k.line(7.5, y, 14.5, y, '#8a847a', 0.6); }
    k.line(16, 6.5, 16, 27.5, 'rgba(0,0,0,0.12)', 0.8);
  },
  deck_of_cards: (k) => {
    for (const [a, c] of [[-0.35, '#f2f2ee'], [0, '#f2f2ee'], [0.35, '#ffffff']]) {
      k.ctx.save(); k.ctx.translate(16, 27); k.ctx.rotate(a); k.rect(-6, -21, 12, 17, c, 1.5); k.ctx.restore();
    }
    k.ctx.save(); k.ctx.translate(16, 27); k.ctx.rotate(0.35);
    k.path((c) => { c.moveTo(0, -9); c.bezierCurveTo(-4, -13, -4, -16.5, 0, -14.5); c.bezierCurveTo(4, -16.5, 4, -13, 0, -9); c.closePath(); }, '#c8332b', 0);
    k.ctx.restore();
    k.ctx.save(); k.ctx.translate(16, 27); k.ctx.rotate(-0.35); k.dot(-3.2, -18, 1.1, '#2b2620'); k.ctx.restore();
  },
  seeds: (k) => {
    k.poly([8, 4, 24, 4, 24, 29, 8, 29], '#efe4cc');
    for (let x = 8.5; x < 24; x += 2) k.line(x, 4, x + 1, 2.5, OUTLINE, 0.6);
    k.rect(10, 8, 12, 13, '#8ab8d8', 0, 0.8); k.rect(10, 17, 12, 4, '#7a5a3a', 0, 0);
    k.line(16, 17, 16, 12, '#4f8a3a', 1); k.ellipse(13.8, 12, 2.4, 1.2, '#6aa84a', 0.4, 0.7); k.ellipse(18.2, 11.4, 2.4, 1.2, '#6aa84a', -0.4, 0.7);
    for (let i = 0; i < 4; i++) k.dot(11 + i * 3.4, 25, 0.8, '#a87a3a');
  },
  fishing_line: (k) => {
    k.ellipse(16, 8, 9, 3, '#3f8a7a'); k.rect(7, 8, 18, 16, '#5ab8a0', 0, 0);
    k.ctx.save(); k.ctx.beginPath(); k.ctx.rect(7.6, 8, 16.8, 16); k.ctx.clip();
    for (let y = 9; y < 24; y += 1.2) k.line(7, y, 25, y + 0.4, 'rgba(255,255,255,0.35)', 0.5);
    k.ctx.restore();
    k.line(7, 8, 7, 24, OUTLINE, 1.3); k.line(25, 8, 25, 24, OUTLINE, 1.3);
    k.ellipse(16, 24, 9, 3, '#3f8a7a'); k.ellipse(16, 8, 9, 3, '#3f8a7a'); k.ellipse(16, 8, 2.5, 1, '#2b2620', 0, 0);
    k.line(25, 16, 30, 25, '#dfeee8', 0.6);
  },
  fishing_hooks: (k) => {
    for (const [x, y, s] of [[13, 5, 1], [23, 11, 0.7]]) {
      k.ctx.lineCap = 'round';
      k.ctx.strokeStyle = OUTLINE; k.ctx.lineWidth = 3 * s; k.ctx.beginPath(); k.ctx.moveTo(x, y); k.ctx.lineTo(x, y + 15 * s); k.ctx.arc(x - 4.5 * s, y + 15 * s, 4.5 * s, 0, Math.PI * 0.95); k.ctx.stroke();
      k.ctx.strokeStyle = '#b4bcc4'; k.ctx.lineWidth = 1.4 * s; k.ctx.stroke();
      k.ellipse(x, y - 1.2 * s, 1.4 * s, 1.4 * s, null, 0, 1 * s);
      k.line(x - 9 * s, y + 15.5 * s, x - 7.5 * s, y + 12 * s, '#b4bcc4', 1.1 * s);
    }
  },
  cigarettes: (k) => {
    for (const [x, h] of [[12, 6], [16.5, 8.5]]) { k.rect(x, 12 - h, 3, h + 2, '#f2f2ee', 0.6, 0.9); k.rect(x, 12 - h, 3, 2.5, '#d9a24a', 0, 0.7); }
    box(k, 7, 12, 17, 17, '#5a5a3a', '#6e6e4a', 3);
    k.rect(7, 12, 17, 4, '#f2f2ee', 0, 0.8);
    k.rect(9.5, 18.5, 12, 7, '#4a4a2e', 0, 0.6);
  },
  photo: (k) => {
    k.ctx.save(); k.ctx.translate(16, 16); k.ctx.rotate(-0.12);
    k.rect(-11, -12, 22, 25, '#f6f4ee', 0.8);
    k.rect(-8.5, -9.5, 17, 15, '#8ac4e0', 0, 0.8);
    k.flat([-8.5, 1, 8.5, -1, 8.5, 5.5, -8.5, 5.5], '#e6cf8e'); k.flat([-8.5, -1, 8.5, -3, 8.5, -1, -8.5, 1], '#3a78c2');
    for (const [x, c] of [[-3.5, '#c8332b'], [0.5, '#3a5a8a'], [4, '#e2b93b']]) { k.dot(x, -3.6, 1.2, '#d9a77a'); k.flat([x - 1.4, -2.4, x + 1.4, -2.4, x + 1.1, 2, x - 1.1, 2], c); }
    k.ctx.restore();
  },
  keys: (k) => {
    k.circle(10, 10, 5.5, null, 1.6); k.ctx.strokeStyle = '#c9ced4'; k.ctx.lineWidth = 0.8; k.ctx.beginPath(); k.ctx.arc(10, 10, 5.5, 0, 6.29); k.ctx.stroke();
    k.circle(16, 15, 3.4, '#d4b04a'); k.circle(16, 15, 1.2, '#2b2620', 0);
    k.stick(18, 17, 26, 25, 2.2, '#d4b04a', 'butt'); k.poly([22, 21, 24, 23, 22.6, 24.4, 20.6, 22.4], '#d4b04a', 0.8); k.poly([24.5, 23.5, 26, 25, 24.6, 26.4, 23.2, 25], '#d4b04a', 0.8);
    k.circle(9, 17.5, 3, '#b4bcc4'); k.circle(9, 17.5, 1, '#2b2620', 0);
    k.stick(8.5, 20.5, 7, 29, 1.9, '#b4bcc4', 'butt'); k.poly([7.6, 25, 5.4, 25.2, 5.2, 27, 7.4, 27], '#b4bcc4', 0.8);
  },
  empty_bottle: (k) => bottle(k, { shape: 'tall', glass: '#cfe3d4', cap: '#cfe3d4' }),
  empty_can: (k) => {
    k.rect(9, 12, 14, 17, '#b9bdc2');
    for (let x = 11; x < 23; x += 3) k.line(x, 13, x, 28, 'rgba(0,0,0,0.12)', 0.8);
    k.ellipse(16, 12, 7, 2.4, '#55585c');
    k.path((c) => { c.moveTo(10, 12); c.quadraticCurveTo(10, 5, 15, 3.5); c.quadraticCurveTo(17, 7, 15, 12); c.closePath(); }, '#d6d9dd', 1);
    k.line(9.2, 26, 22.8, 26, OUTLINE, 0.8);
    k.shine(10.4, 14, 1.6, 11, 0.3);
  },
};

/**
 * The icon for an item id that has no drawing yet: a plain crate with a question mark.
 * @param {any} k
 * @returns {void}
 */
export function unknownIcon(k) {
  box(k, 6, 12, 18, 16, '#a8774a', '#c9a06a', 4);
  k.line(13, 17, 15, 15.5, '#f2efe6', 1.4); k.line(15, 15.5, 17, 17, '#f2efe6', 1.4); k.line(17, 17, 15, 20.5, '#f2efe6', 1.4); k.dot(15, 23.5, 0.9, '#f2efe6');
}
