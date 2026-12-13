/**
 * Item icons, part 1: food, drink and medical (reference 11, improved). Look-alikes get different
 * silhouettes as well as colours: tins carry a picture of what is inside, the corned beef tin is
 * tapered, packets, sleeves, sacks, pouches and boxes are all shaped differently.
 */
import { tin, bottle, box, jar, OUTLINE } from './iconkit.js';

const BEAN = '#8a3b1f';

/** @type {Object<string, (k:any) => void>} */
export const FOOD_ICONS = {
  tinned_beans: (k, v) => tin(k, { open: v.open, label: '#d9822b', mark: (q) => {
    for (const [x, y] of [[13, 17], [16.5, 16.2], [19.5, 17.4], [14.6, 20.2], [18.2, 20.4]]) { q.ellipse(x, y, 1.9, 1.3, BEAN, 0.4, 0.6); q.dot(x - 0.6, y - 0.4, 0.45, '#c8714a'); }
  } }),
  tinned_fruit: (k, v) => tin(k, { open: v.open, label: '#e8c547', mark: (q) => {
    q.circle(16, 18.6, 4.2, '#ee8f3a', 0.9); q.ellipse(16.8, 19, 1.5, 1.2, '#b3501d', 0, 0.6);
    q.ellipse(19.6, 14.6, 2.2, 1, '#5f8a3a', -0.6, 0.7);
  } }),
  tinned_soup: (k, v) => tin(k, { open: v.open, label: '#b8322a', band: '#efe6d2', mark: (q) => {
    q.path((c) => { c.moveTo(11.5, 17); c.lineTo(20.5, 17); c.quadraticCurveTo(20, 21.2, 16, 21.2); c.quadraticCurveTo(12, 21.2, 11.5, 17); c.closePath(); }, '#efe6d2', 0.8);
    q.line(13.6, 15.6, 14.2, 13.6, '#efe6d2', 0.8); q.line(16.4, 15.6, 17, 13.4, '#efe6d2', 0.8); q.line(19, 15.6, 19.4, 14, '#efe6d2', 0.8);
  } }),
  corned_beef: (k, v) => {
    k.poly([8, 28, 24, 28, 21.5, 10, 10.5, 10], '#9fb3c4');
    k.poly([8.8, 22, 23.2, 22, 22.2, 15, 9.8, 15], '#7d2a22', 0.8);
    k.poly([10.5, 10, 21.5, 10, 21, 8.2, 11, 8.2], v.open ? '#6b6e72' : '#c9d3dc');
    k.line(13, 18.5, 19, 18.5, '#e9d9b0', 1.2);
    if (!v.open) { k.circle(25.6, 10.5, 2.2, '#c9d3dc', 1); k.stick(22, 11.4, 24.2, 10.8, 1.2, '#c9d3dc'); }
    k.shine(11.4, 11, 1.6, 15, 0.3);
  },
  bread: (k) => {
    k.path((c) => { c.moveTo(5, 26); c.lineTo(5, 15); c.quadraticCurveTo(5, 9, 11, 9); c.lineTo(21, 9); c.quadraticCurveTo(27, 9, 27, 15); c.lineTo(27, 26); c.closePath(); }, '#d9a25a');
    k.path((c) => { c.moveTo(5, 15); c.quadraticCurveTo(5, 9, 11, 9); c.lineTo(21, 9); c.quadraticCurveTo(27, 9, 27, 15); c.quadraticCurveTo(16, 18, 5, 15); c.closePath(); }, '#b5762f');
    for (const x of [10, 15, 20]) k.line(x, 11.5, x + 3, 13.5, '#e9c486', 1);
    k.rect(5, 20, 22, 6, '#e8d7b4', 0, 0); k.rect(5, 15, 22, 11, null);
  },
  frozen_snags: (k) => {
    k.poly([4, 24, 26, 24, 28, 14, 6, 14], '#d6e8f0');
    for (const [y, c] of [[16.5, '#c77a6a'], [19.2, '#b86b5c'], [21.8, '#c77a6a']]) k.stick(9, y, 24, y - 1.2, 2.6, c);
    for (const [x, y] of [[8, 15.5], [13, 23], [21, 15], [25, 20], [17, 18.5]]) k.dot(x, y, 0.8, '#ffffff');
    k.line(6.5, 14.6, 27.4, 14.6, 'rgba(255,255,255,0.7)', 0.8);
  },
  meat_pie: (k) => {
    k.path((c) => { c.moveTo(5, 17); c.lineTo(8, 25); c.lineTo(24, 25); c.lineTo(27, 17); c.closePath(); }, '#b9bdc2');
    for (let x = 7; x < 26; x += 2.5) k.line(x, 18, x + 1.2, 24.5, 'rgba(0,0,0,0.18)', 0.6);
    k.ellipse(16, 16.5, 11.5, 5, '#d9a45a');
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 9) k.dot(16 + Math.cos(a) * 10.2, 16.5 + Math.sin(a) * 4.3, 0.8, '#b07a35');
    k.line(13, 15.5, 15, 17, '#8a5a28', 0.9); k.line(17, 15.5, 19, 17, '#8a5a28', 0.9);
  },
  biscuits: (k) => {
    k.rect(5, 12, 19, 11, '#3d6e9e', 5.5);
    k.ellipse(24, 17.5, 4, 5.5, '#e0b878');
    k.ellipse(24, 17.5, 2.6, 4, null, 0, 0.6);
    k.line(9, 12.4, 9, 22.6, '#e6c34a', 1.6); k.line(12.5, 14.5, 19, 14.5, 'rgba(255,255,255,0.5)', 1);
    for (const x of [7, 6]) k.line(x, 13.5, x, 21.5, 'rgba(0,0,0,0.3)', 0.6);
  },
  instant_noodles: (k) => {
    k.rect(5, 8, 22, 18, '#d4542b', 1.5);
    for (let x = 6; x < 27; x += 2) { k.line(x, 8.2, x + 1, 7, OUTLINE, 0.6); k.line(x, 25.8, x + 1, 27, OUTLINE, 0.6); }
    k.ellipse(16, 18, 7, 5, '#f0d080', 0, 0.9);
    for (let i = 0; i < 4; i++) { const y = 15.5 + i * 1.6; k.line(10.5, y, 12.5, y - 0.8, '#c9962e', 0.7); k.line(12.5, y - 0.8, 15, y + 0.4, '#c9962e', 0.7); k.line(15, y + 0.4, 17.5, y - 0.6, '#c9962e', 0.7); k.line(17.5, y - 0.6, 21, y + 0.2, '#c9962e', 0.7); }
    k.rect(8, 10, 9, 3, '#f2e3c4', 0.5, 0);
  },
  rice: (k) => {
    k.path((c) => { c.moveTo(9, 29); c.lineTo(8, 9); c.lineTo(11, 5); c.lineTo(21, 5); c.lineTo(24, 9); c.lineTo(23, 29); c.closePath(); }, '#eceae2');
    k.line(9, 9, 23, 9, OUTLINE, 0.8);
    k.rect(8.6, 15, 14.8, 7, '#4f8a4a', 0, 0.8);
    for (const [x, y] of [[11, 12], [14, 11.5], [18, 12.5], [20.5, 11.2], [12, 25], [16, 26], [20, 24.6], [15.5, 13]]) k.ellipse(x, y, 1, 0.5, '#d4d0c2', 0.5, 0);
    k.ellipse(16, 18.5, 3, 1.5, '#ffffff', 0, 0.6);
  },
  pasta: (k) => {
    k.path((c) => { c.moveTo(7, 28); c.lineTo(7, 9); c.lineTo(25, 9); c.lineTo(25, 28); c.closePath(); }, '#dfe6e8');
    for (let x = 7.5; x < 25; x += 2) k.line(x, 9, x + 1, 6.5, OUTLINE, 0.6);
    k.line(7, 7, 25, 7, OUTLINE, 0.9);
    for (const [x, y, a] of [[11, 14, 0.5], [17, 13, -0.4], [21.5, 16, 0.9], [12, 20, -0.7], [18, 21, 0.2], [14, 25, 1.2], [21, 25, -0.3]]) { k.ellipse(x, y, 2.6, 1.3, '#e2b54a', a, 0.7); k.ellipse(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2, 0.7, 1.1, '#b8862a', a, 0); }
    k.rect(7, 9, 18, 3.5, '#2f5f9e', 0, 0.8);
  },
  flour: (k) => {
    k.path((c) => { c.moveTo(6, 29); c.lineTo(6, 12); c.lineTo(9, 8); c.lineTo(23, 8); c.lineTo(26, 12); c.lineTo(26, 29); c.closePath(); }, '#efe4cc');
    k.poly([9, 8, 23, 8, 22, 5.5, 10, 5.5], '#e2d4b4');
    k.rect(6, 14, 20, 3, '#5b7fa6', 0, 0.8);
    k.line(16, 27, 16, 19, '#c99a3a', 1);
    for (let i = 0; i < 3; i++) { k.ellipse(14.6, 21 + i * 2, 1.5, 0.8, '#d9ae4a', -0.6, 0.5); k.ellipse(17.4, 21 + i * 2, 1.5, 0.8, '#d9ae4a', 0.6, 0.5); }
  },
  apple: (k) => {
    k.path((c) => { c.moveTo(16, 11); c.bezierCurveTo(10, 6, 4, 12, 6.5, 20); c.bezierCurveTo(8.5, 27, 13, 29, 16, 27); c.bezierCurveTo(19, 29, 23.5, 27, 25.5, 20); c.bezierCurveTo(28, 12, 22, 6, 16, 11); c.closePath(); }, '#c8332b');
    k.stick(16, 11, 17, 6, 1.1, '#5a3a1e');
    k.ellipse(20.5, 7, 3.2, 1.5, '#6b9a3a', -0.5, 0.9);
    k.shine(9.5, 13, 2.2, 6, 0.4);
  },
  potatoes: (k) => {
    k.ellipse(11, 20, 6.5, 5, '#b08550', 0.3); k.ellipse(21, 21, 6, 4.6, '#a57a45', -0.2); k.ellipse(16, 13, 6, 4.5, '#bb9058', 0.1);
    for (const [x, y] of [[9, 19], [12.5, 22], [20, 20], [23, 22.5], [14.5, 12], [18, 14]]) k.dot(x, y, 0.6, '#6b4a26');
  },
  onion: (k) => {
    k.path((c) => { c.moveTo(16, 7); c.bezierCurveTo(18, 11, 26, 13, 25, 20); c.bezierCurveTo(24, 26, 19, 27, 16, 27); c.bezierCurveTo(13, 27, 8, 26, 7, 20); c.bezierCurveTo(6, 13, 14, 11, 16, 7); c.closePath(); }, '#c98d3e');
    k.line(13, 13, 11.5, 23, 'rgba(90,50,20,0.45)', 0.7); k.line(19, 13, 20.5, 23, 'rgba(90,50,20,0.45)', 0.7); k.line(16, 11, 16, 25, 'rgba(90,50,20,0.35)', 0.7);
    k.line(16, 7, 15, 4, '#7a6a3a', 1); k.line(16, 7, 17.5, 4.5, '#7a6a3a', 1);
    for (const x of [14, 16, 18]) k.line(16, 27, x, 29.5, '#8a6a4a', 0.6);
  },
  eggs: (k) => {
    k.poly([4, 18, 28, 18, 26, 27, 6, 27], '#a8977a');
    for (const x of [8.5, 13, 17.5, 22]) k.line(x + 1.2, 19, x + 1.2, 26.5, 'rgba(0,0,0,0.2)', 0.7);
    for (const x of [8, 14, 20]) k.ellipse(x + 2, 15.5, 2.8, 3.6, '#f0e2c8');
    k.poly([4, 18, 28, 18, 30, 12.5, 6, 12.5], null, 0);
    k.line(4, 18, 28, 18, OUTLINE, 1);
  },
  cheese: (k) => {
    k.poly([4, 21, 27, 13, 27, 21, 4, 27], '#e9b93a');
    k.poly([4, 21, 27, 13, 22, 10.5], '#f6d661');
    for (const [x, y, r] of [[10, 23.5, 1.4], [17, 21, 1.1], [23, 18.4, 1.3], [14, 15.8, 0.9]]) k.ellipse(x, y, r, r * 0.8, '#c99a24', 0, 0.5);
  },
  jam: (k) => jar(k, { contents: '#8b1d34', lid: '#d64535', label: '#f2e6d0' }),
  yeast_spread: (k) => {
    k.rect(8.5, 14, 15, 15, '#2a1c14', 2);
    k.rect(8.5, 18.5, 15, 6, '#c9332a', 0, 0.9); k.rect(8.5, 20.4, 15, 2, '#e7c43a', 0, 0);
    k.rect(7.8, 10, 16.4, 5, '#e7c43a', 1);
    k.shine(10, 15, 1.6, 12, 0.25);
  },
  muesli_bar: (k) => {
    k.poly([5, 22, 23, 8, 27, 12, 9, 26], '#7aa04a');
    for (let i = 0; i < 4; i++) { k.line(5 + i * 0.4 - 1.2, 22 + i * 1 - 1.2, 5 + i * 0.4 + 0.4, 22 + i * 1 + 0.6, OUTLINE, 0.6); k.line(23 + i * 1 - 0.6, 8 + i * 1 - 1, 23 + i * 1 + 1, 8 + i * 1 + 0.6, OUTLINE, 0.6); }
    k.poly([10, 20, 19.5, 12.6, 22, 15.4, 12.6, 22.8], '#c9963e', 0.7);
    for (const [x, y] of [[13, 19], [15.5, 17], [18, 15], [16, 19.2], [19, 16.6]]) k.dot(x, y, 0.6, '#8a5a24');
  },
  chocolate: (k) => {
    k.poly([4, 19, 18, 10, 27, 15, 13, 24], '#5a3220');
    for (const [a, b, c, d] of [[8.7, 16, 17.6, 21.2], [13.3, 13, 22.3, 18.2], [6.6, 21.5, 20.6, 12.5], [9.3, 23.2, 23.3, 14.3]]) k.line(a, b, c, d, '#3a1e12', 0.8);
    k.poly([13, 24, 27, 15, 29, 19, 15, 28], '#b8322a');
    k.line(14, 26, 28, 17, '#e7c43a', 0.9);
  },
  jerky: (k) => {
    k.path((c) => { c.moveTo(7, 29); c.lineTo(7, 8); c.quadraticCurveTo(16, 5, 25, 8); c.lineTo(25, 29); c.closePath(); }, '#3b2a20');
    k.line(8, 10.5, 24, 10.5, '#8a7a60', 1);
    k.rect(10, 14, 12, 11, '#d8cfc0', 2, 0.8);
    k.stick(11.5, 22.5, 18, 16, 1.8, '#8e3a24'); k.stick(14.5, 23.5, 20.5, 17.5, 1.6, '#7a2e1c');
  },
  water_bottle: (k, v) => bottle(k, { shape: 'pet', glass: '#c5e3ef', liquid: '#79bcdc', level: 0.85 * v.level, cap: '#2f6fa3', label: '#2f6fa3' }),
  soft_drink: (k, v) => bottle(k, { shape: 'soft', glass: '#cfe6c4', liquid: '#e6f0a8', level: 0.9 * v.level, cap: '#c43b2e', label: '#d8473a' }),
  cordial: (k, v) => bottle(k, { shape: 'tall', glass: '#ead5d9', liquid: '#b0203a', level: 0.85 * v.level, cap: '#f2f2f2', label: '#f4e6c8' }),
  long_life_milk: (k) => {
    box(k, 9, 12, 12, 17, '#f4f4f0', '#e2e2dc', 4);
    k.poly([9, 12, 13, 8, 17, 8, 21, 12], '#e8e8e2');
    k.poly([13, 8, 17, 8, 17.5, 6, 13.5, 6], '#f4f4f0', 0.8);
    k.rect(9, 18, 12, 5, '#3a78c2', 0, 0.8);
    k.ellipse(15, 26, 2, 1.2, '#3a78c2', 0, 0);
  },
  beer: (k) => bottle(k, { shape: 'stubby', glass: '#6b3b16', cap: '#d4b04a', label: '#e9dcc0' }),
  instant_coffee: (k) => jar(k, { contents: '#4a2c1c', lid: '#8a5a32', label: '#c9a24a', w: 13 }),
  tea_bags: (k) => {
    box(k, 5, 14, 17, 13, '#3e7a4a', '#5a9a62', 4);
    k.ellipse(13.5, 20.5, 4, 2.6, '#e9dcc0', 0, 0.7);
    k.line(13.5, 20.5, 13.5, 20.5, OUTLINE, 0.1);
    k.rect(22.5, 18, 5.5, 6.5, '#efe6d2', 0.5, 0.8); k.line(25.2, 18, 22.5, 11, '#f2f2f2', 0.6);
    k.rect(24.2, 20, 2, 2, '#b8322a', 0, 0);
  },
  jerry_water: (k) => {
    k.rect(6, 9, 19, 20, '#3b6ea8', 2);
    k.line(8, 11.5, 23, 26.5, '#2c5486', 1.4); k.line(23, 11.5, 8, 26.5, '#2c5486', 1.4);
    k.rect(9, 5, 9, 4, null); k.rect(19.5, 5, 4, 4, '#2c5486', 0.5);
    k.path((c) => { c.moveTo(15.5, 14); c.quadraticCurveTo(19, 19, 15.5, 22); c.quadraticCurveTo(12, 19, 15.5, 14); c.closePath(); }, '#e8f4fa', 0.8);
  },
  bandage: (k) => {
    k.poly([16, 22, 28, 22, 28, 27, 16, 27], '#f2efe6');
    k.circle(13, 18, 9, '#f2efe6'); k.circle(13, 18, 3, '#cfc9ba', 1);
    k.circle(13, 18, 6, null, 0.6);
  },
  rag: (k) => {
    k.poly([5, 12, 12, 8, 19, 11, 27, 9, 26, 18, 28, 25, 19, 27, 12, 24, 5, 26, 7, 19], '#b8ab8e');
    k.line(9, 15, 19, 20, 'rgba(0,0,0,0.2)', 0.9); k.line(14, 11, 21, 23, 'rgba(0,0,0,0.18)', 0.9);
    k.ellipse(20, 15, 3, 2, 'rgba(110,70,40,0.4)', 0.4, 0);
  },
  antiseptic: (k) => {
    bottle(k, { shape: 'small', glass: '#ead9a8', liquid: '#c27c1a', level: 0.75, cap: '#f2f2f2', label: '#ffffff' });
    k.rect(14.6, 21, 2.8, 6.6, '#3a9a52', 0, 0); k.rect(12.6, 23, 6.8, 2.6, '#3a9a52', 0, 0);
  },
  painkillers: (k) => {
    k.rect(5, 8, 22, 17, '#c9ced4', 1.5);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { k.circle(9 + c * 4.7, 13 + r * 6.5, 1.9, '#f4f4f4', 0.8); k.line(8 + c * 4.7, 13 + r * 6.5, 10 + c * 4.7, 13 + r * 6.5, '#c9c9c9', 0.5); }
    k.circle(9, 19.5, 1.9, '#9aa0a6', 0.8);
    k.line(5.5, 25, 27, 25, 'rgba(255,255,255,0.5)', 0.8);
  },
  antibiotics: (k) => {
    k.rect(9.5, 12, 13, 17, '#e07a22', 1.5);
    k.rect(9.5, 16, 13, 8, '#ffffff', 0, 0.8);
    for (const y of [18.5, 21]) k.line(11.5, y, 20.5, y, '#9aa0a6', 0.7);
    k.rect(8.5, 7, 15, 5.5, '#f4f4f4', 1);
    for (let x = 10; x < 23; x += 1.6) k.line(x, 7.6, x, 12, 'rgba(0,0,0,0.15)', 0.5);
  },
  suture_kit: (k) => {
    k.rect(4, 11, 24, 15, '#2f3f5e', 3);
    k.line(6, 14, 26, 14, '#c9ced4', 0.9); k.rect(24, 12.6, 2.8, 2.8, '#c9ced4', 0.5, 0.6);
    k.path((c) => { c.arc(16, 21, 4.5, Math.PI, 0); }, null, 0);
    k.ctx.strokeStyle = '#e8ecef'; k.ctx.lineWidth = 1.1; k.ctx.beginPath(); k.ctx.arc(16, 21.5, 4.5, Math.PI * 1.05, Math.PI * 1.95); k.ctx.stroke();
    k.line(20.4, 20.4, 24, 23, '#d64535', 0.7);
  },
  splint: (k) => {
    k.stick(6, 26, 24, 6, 3.2, '#c9a06a', 'butt'); k.stick(9, 28, 27, 8, 3.2, '#b88f5a', 'butt');
    for (const t of [0.3, 0.7]) { const x = 7.5 + 18 * t, y = 27 - 20 * t; k.stick(x - 2.6, y - 2.6, x + 2.6, y + 2.6, 2.4, '#f2efe6', 'butt'); }
  },
  adhesive_strips: (k) => {
    box(k, 5, 14, 20, 13, '#f0e6d2', '#ffffff', 4);
    k.rect(8, 18, 14, 5, '#d9a77a', 2.5, 0.8); k.rect(13, 18.6, 4, 3.8, '#f2e6d6', 0.5, 0.5);
    for (const x of [10, 20]) k.dot(x, 20.5, 0.35, '#a8774a');
    k.rect(5, 14, 20, 2.4, '#3a78c2', 0, 0.8);
  },
};
