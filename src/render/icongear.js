/**
 * Item icons, part 2: weapons, tools and materials. Long things lie on the diagonal, handle at the
 * lower left, so a list of them reads at a glance; heads and blades carry the difference.
 */
import { box, OUTLINE } from './iconkit.js';

const STEEL = '#b4bcc4', DARK_STEEL = '#6b757f', WOOD = '#a8774a', LIGHT_WOOD = '#c9a06a';

/** @type {Object<string, (k:any) => void>} */
export const GEAR_ICONS = {
  cricket_bat: (k) => {
    k.stick(4.5, 27.5, 11, 21, 2.6, '#7a2a2a');
    for (let i = 0; i < 3; i++) k.line(5.6 + i * 1.8, 25.4 - i * 1.8, 7.4 + i * 1.8, 27.2 - i * 1.8, '#5a1e1e', 0.6);
    k.poly([10, 22, 22.5, 4.5, 28, 9.5, 13, 25], '#e8cf98');
    k.line(13, 22.2, 24.4, 7.4, 'rgba(160,120,60,0.45)', 0.8);
    k.poly([10, 22, 13, 25, 12, 23], '#d9bc80', 0.8);
  },
  fence_picket: (k) => {
    k.poly([5, 25, 22, 8, 25.5, 4.5, 27, 10, 9, 28], '#9c7a52');
    k.line(9, 22.5, 22.5, 9, 'rgba(60,40,20,0.35)', 0.7); k.line(11, 25, 24.5, 11, 'rgba(60,40,20,0.3)', 0.6);
    k.dot(10, 23.6, 0.7, '#3a3632'); k.dot(19.4, 14.2, 0.7, '#3a3632');
  },
  hammer: (k) => {
    k.stick(5, 28, 19, 12, 2.6, WOOD);
    k.poly([14.5, 9, 20, 3.5, 23, 6.5, 17.5, 12], DARK_STEEL);
    k.poly([20, 3.5, 25.5, 6, 28.5, 10, 23, 6.5], STEEL);
    k.path((c) => { c.moveTo(14.5, 9); c.quadraticCurveTo(10.5, 7, 9, 3.5); c.quadraticCurveTo(13, 5.5, 16, 7.5); c.closePath(); }, DARK_STEEL, 1);
  },
  crowbar: (k) => {
    k.stick(7, 26, 23, 7, 2.6, '#3e5c8a');
    k.ctx.lineCap = 'round'; k.ctx.strokeStyle = OUTLINE; k.ctx.lineWidth = 5.2; k.ctx.beginPath(); k.ctx.moveTo(23, 7); k.ctx.quadraticCurveTo(26, 3, 29.2, 6.5); k.ctx.stroke();
    k.ctx.strokeStyle = '#3e5c8a'; k.ctx.lineWidth = 2.6; k.ctx.stroke();
    k.poly([4, 29.5, 5, 25.5, 8, 26.8], '#3e5c8a', 1);
    k.line(9, 22.6, 20, 9.4, 'rgba(255,255,255,0.35)', 0.6);
  },
  axe: (k) => {
    k.stick(5, 28.5, 22, 5, 2.4, LIGHT_WOOD);
    k.path((c) => { c.moveTo(17, 7.5); c.lineTo(22, 12.5); c.quadraticCurveTo(28.5, 13, 30, 7.5); c.quadraticCurveTo(26, 5, 23.5, 1.5); c.quadraticCurveTo(20, 4, 17, 7.5); c.closePath(); }, '#b03a2e');
    k.path((c) => { c.moveTo(24.6, 2.6); c.quadraticCurveTo(28, 5.3, 30, 7.5); c.quadraticCurveTo(29, 10.5, 27, 11.6); c.quadraticCurveTo(26.4, 7, 24.6, 2.6); c.closePath(); }, STEEL, 0.9);
  },
  shovel: (k) => {
    k.stick(9, 23, 22, 7, 2.2, WOOD);
    k.path((c) => { c.moveTo(4, 30); c.lineTo(3, 25); c.quadraticCurveTo(4, 22, 8, 21); c.lineTo(11, 24); c.quadraticCurveTo(10, 28, 7, 29); c.closePath(); }, DARK_STEEL);
    k.path((c) => { c.moveTo(21, 9); c.lineTo(25, 1.5); c.lineTo(30.5, 7); c.lineTo(23, 11); c.closePath(); }, null, 0);
    k.ctx.lineWidth = 3.4; k.ctx.strokeStyle = OUTLINE; k.ctx.beginPath(); k.ctx.moveTo(21.5, 8.5); k.ctx.lineTo(26.5, 2.5); k.ctx.lineTo(29.5, 5.5); k.ctx.lineTo(23.5, 10.5); k.ctx.stroke();
    k.ctx.lineWidth = 1.4; k.ctx.strokeStyle = '#2b2b2b'; k.ctx.stroke();
  },
  steel_pipe: (k) => {
    k.stick(7, 25.5, 24, 8.5, 4, '#8a9096', 'butt');
    k.line(8.2, 23, 22.4, 8.8, 'rgba(255,255,255,0.4)', 0.8);
    k.stick(22, 10.5, 26, 6.5, 5.6, '#6f767c', 'butt');
    for (const t of [0.25, 0.5, 0.75]) { const x = 22 + 4 * t, y = 10.5 - 4 * t; k.line(x - 2.2, y - 2.2, x + 2.2, y + 2.2, OUTLINE, 0.5); }
    k.ellipse(7, 25.5, 1.4, 2.8, '#3a3e42', 0.785, 0.9);
  },
  wooden_spear: (k) => {
    k.stick(4, 28.5, 25, 7, 2.4, '#a5814f');
    k.line(6, 26, 23, 9, 'rgba(255,240,200,0.4)', 0.7);
    k.poly([23, 9.5, 28.5, 3.5, 27.5, 10.5, 24.5, 11.5], '#c7a671', 1);
    k.line(8, 24, 9.5, 25.4, 'rgba(60,40,20,0.4)', 0.6);
  },
  sharpened_picket: (k) => {
    k.poly([5, 26, 21, 10, 27.5, 3.5, 27.5, 9.5, 9, 28], '#9c7a52');
    k.poly([21, 10, 27.5, 3.5, 27.5, 9.5, 23.5, 12.5], '#cdb384', 0.9);
    k.line(9, 22.5, 21.5, 10.5, 'rgba(60,40,20,0.35)', 0.7);
    k.dot(10, 24, 0.7, '#3a3632');
  },
  nailed_bat: (k) => {
    k.stick(4.5, 27.5, 11, 21, 2.6, '#7a2a2a');
    k.poly([10, 22, 22.5, 4.5, 28, 9.5, 13, 25], '#e8cf98');
    k.line(13, 22.2, 24.4, 7.4, 'rgba(160,120,60,0.45)', 0.8);
    for (const [x, y] of [[15, 19.5], [18, 15.8], [21, 12], [23.6, 8.8]]) { k.line(x, y, x + 2.2, y - 2.6, '#c9ced4', 0.9); k.dot(x, y, 0.8, '#3a3e42'); }
  },
  spear_knife: (k) => {
    k.stick(3, 29, 23, 9, 2.4, '#a5814f');
    k.line(5, 26.5, 21, 10.5, 'rgba(255,240,200,0.4)', 0.7);
    k.path((c) => { c.moveTo(20.5, 11); c.lineTo(28.5, 3); c.quadraticCurveTo(30, 7, 23.5, 14); c.closePath(); }, '#d4dae0');
    k.line(22, 11.2, 27.5, 5.2, 'rgba(255,255,255,0.6)', 0.6);
    k.poly([19, 14, 23.5, 9.5, 25, 11, 20.5, 15.5], '#8c9399', 0.8);
  },
  can_tripwire: (k) => {
    k.rect(3.5, 17, 7, 10, '#c9ced4', 1.5);
    k.line(4, 20, 10, 20, 'rgba(40,40,44,0.5)', 0.6); k.line(4, 24, 10, 24, 'rgba(40,40,44,0.5)', 0.6);
    k.rect(21.5, 17, 7, 10, '#b9553b', 1.5);
    k.line(22, 20, 28, 20, 'rgba(40,40,44,0.5)', 0.6); k.line(22, 24, 28, 24, 'rgba(40,40,44,0.5)', 0.6);
    k.ctx.save(); k.ctx.strokeStyle = '#8c9399'; k.ctx.lineWidth = 1.1; k.ctx.beginPath(); k.ctx.moveTo(10.5, 20.5); k.ctx.quadraticCurveTo(16, 25, 21.5, 20.5); k.ctx.stroke(); k.ctx.restore();
  },
  kitchen_knife: (k) => {
    k.stick(4, 28, 11, 21, 3.2, '#2a2a2a');
    for (const t of [0.3, 0.7]) k.dot(4 + 7 * t, 28 - 7 * t, 0.6, '#c9ced4');
    k.path((c) => { c.moveTo(10, 20); c.lineTo(26.5, 4); c.quadraticCurveTo(28, 9, 14.5, 23.5); c.closePath(); }, '#d4dae0');
    k.line(12.6, 20.4, 25, 7.6, 'rgba(255,255,255,0.6)', 0.6);
  },
  machete: (k) => {
    k.stick(3.5, 28.5, 10, 22, 3.2, '#3a2a1e');
    k.rect(8, 19, 4, 4, '#6b757f', 0.5, 0.8);
    k.path((c) => { c.moveTo(11, 19.5); c.lineTo(25, 4.5); c.quadraticCurveTo(30, 2, 29.5, 7); c.lineTo(15, 23.5); c.closePath(); }, '#c3cad1');
    k.line(13.5, 19.6, 26.4, 6, 'rgba(255,255,255,0.5)', 0.8);
  },
  can_opener: (k) => {
    k.stick(5, 27, 15, 17, 3, '#c43b2e'); k.stick(9, 29, 17, 19.5, 3, '#c43b2e');
    k.poly([14, 15, 18, 13, 21, 18, 17, 20.5], STEEL);
    k.circle(23, 10.5, 3.4, STEEL); for (let a = 0; a < 6.28; a += 0.785) k.dot(23 + Math.cos(a) * 3.6, 10.5 + Math.sin(a) * 3.6, 0.55, OUTLINE);
    k.stick(23, 10.5, 28, 4.5, 1.8, DARK_STEEL); k.rect(26, 2, 4.5, 4, '#c43b2e', 1);
  },
  torch: (k) => {
    k.stick(5, 27, 18, 14, 5.4, '#e2b93b', 'butt');
    k.line(7, 23.5, 15.5, 15, 'rgba(255,255,255,0.45)', 1);
    k.rect(9, 21, 3, 2.5, '#2a2a2a', 0.5, 0.7);
    k.poly([16, 12, 20.5, 16.5, 26.5, 12.5, 20, 6], '#2a2a2a');
    k.ellipse(23.2, 9.3, 2, 4.6, '#fff2b0', 0.785, 1);
    k.ellipse(5, 27, 1.4, 2.8, '#2a2a2a', 0.785, 0.9);
  },
  batteries: (k) => {
    for (const [x, c] of [[7.5, '#3a3a3a'], [17, '#3a3a3a']]) {
      k.rect(x, 9, 7.5, 19, c, 1.5); k.rect(x, 9, 7.5, 6, '#c9a24a', 0, 0); k.rect(x, 9, 7.5, 19, null, 1.5);
      k.rect(x + 2.3, 7, 3, 2, STEEL, 0.4, 0.8); k.line(x + 2, 22, x + 5.5, 22, '#9aa0a6', 0.8); k.line(x + 3.75, 20.3, x + 3.75, 23.7, '#9aa0a6', 0.8);
    }
  },
  radio: (k) => {
    k.line(20, 11, 27, 2.5, OUTLINE, 1.6); k.line(20, 11, 27, 2.5, '#c9ced4', 0.8);
    k.rect(4, 11, 24, 16, '#5e6b5a', 2.5);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) k.dot(8 + c * 2.4, 15 + r * 2.6, 0.75, '#2f362c');
    k.rect(18, 14, 7.5, 4, '#e9dcc0', 0.6, 0.8); k.line(21.5, 14.3, 21.5, 17.7, '#c43b2e', 0.7);
    k.circle(19.5, 22.5, 1.8, '#2f362c', 0.8); k.circle(24, 22.5, 1.8, '#2f362c', 0.8);
  },
  lighter: (k) => {
    k.rect(10, 14, 11, 15, '#2f6fb3', 2);
    k.rect(10, 10, 11, 5, STEEL, 0.8); k.circle(14, 10.2, 2, DARK_STEEL, 0.8);
    k.path((c) => { c.moveTo(18, 9.5); c.quadraticCurveTo(22, 5, 18.5, 1.5); c.quadraticCurveTo(17.5, 5, 15.8, 6.5); c.quadraticCurveTo(15, 8.5, 18, 9.5); c.closePath(); }, '#f3a43a', 0.9);
    k.shine(11.6, 15.5, 1.6, 11, 0.35);
  },
  matches: (k) => {
    box(k, 5, 15, 19, 12, '#d6542b', '#e9dcc0', 4);
    k.rect(5, 18, 19, 5, '#3a2a1e', 0, 0); k.rect(5, 15, 19, 12, null);
    for (const [x, a] of [[14, 0.3], [18, 0.05], [21.5, -0.25]]) {
      const ex = x + Math.sin(a) * 9, ey = 13 - Math.cos(a) * 9;
      k.stick(x, 13, ex, ey, 1.1, '#e9d4a8'); k.circle(ex, ey, 1.4, '#b8322a', 0.8);
    }
  },
  saw: (k) => {
    k.poly([3, 25, 23, 5, 27, 9, 12, 26], '#c3cad1');
    for (let i = 0; i < 9; i++) { const x = 3.6 + i * 2.2, y = 24.4 - i * 2.2; k.flat([x, y, x + 2.2, y - 2.2, x - 0.6, y - 1.6], OUTLINE); }
    k.path((c) => { c.moveTo(20, 18); c.lineTo(26, 12); c.quadraticCurveTo(31, 13, 29, 19); c.lineTo(24, 24); c.quadraticCurveTo(20, 23, 20, 18); c.closePath(); }, WOOD);
    k.ellipse(25, 18, 2.2, 1.5, '#2b2620', -0.785, 0);
  },
  screwdriver: (k) => {
    k.stick(4.5, 27.5, 12, 20, 4.4, '#e2b93b');
    k.line(5.6, 25.4, 10.4, 20.6, '#2a2a2a', 1.2);
    k.stick(12.5, 19.5, 26, 6, 1.5, STEEL);
    k.stick(25.4, 6.6, 27.8, 4.2, 2.4, DARK_STEEL, 'butt');
  },
  pliers: (k) => {
    k.path((c) => { c.moveTo(4, 26); c.quadraticCurveTo(10, 22, 14.5, 17); c.lineTo(16, 18.5); c.quadraticCurveTo(12, 24, 7, 29); c.closePath(); }, '#c43b2e');
    k.path((c) => { c.moveTo(10, 30); c.quadraticCurveTo(14, 24, 17.5, 19.5); c.lineTo(19, 21); c.quadraticCurveTo(16, 26, 13, 30.5); c.closePath(); }, '#c43b2e');
    k.poly([14, 16.5, 19.5, 21.5, 28.5, 5, 25.5, 3.5], DARK_STEEL);
    k.line(17, 19, 26.6, 4.6, OUTLINE, 0.7); k.circle(16.8, 18.6, 1.5, STEEL, 0.8);
  },
  wrench: (k) => {
    k.stick(5, 27, 19, 13, 3.4, STEEL);
    k.path((c) => { c.arc(22, 10, 6, 0, Math.PI * 2); }, STEEL);
    k.poly([22, 10, 27, 3, 30, 6.5], '#2b2620', 0); k.flat([22.5, 9.5, 26, 2, 31, 6, 23.5, 11], '#2b2620');
    k.line(7.6, 24.4, 16.6, 15.4, 'rgba(255,255,255,0.4)', 0.8);
    k.rect(15, 15, 3, 3, DARK_STEEL, 0.5, 0.6);
  },
  scissors: (k) => {
    k.poly([14.5, 17.5, 27, 4, 28, 5, 16.5, 19], '#d4dae0'); k.poly([14.5, 14.5, 25.5, 3, 27.5, 3.5, 16.5, 16.5], STEEL);
    k.circle(9.5, 15, 4.2, '#c43b2e'); k.circle(9.5, 15, 2.1, '#2b2620', 0);
    k.circle(14, 24.5, 4.2, '#c43b2e'); k.circle(14, 24.5, 2.1, '#2b2620', 0);
    k.circle(16, 17.5, 1.2, DARK_STEEL, 0.8);
  },
  sewing_kit: (k) => {
    k.rect(9, 7, 14, 4, LIGHT_WOOD, 1); k.rect(9, 25, 14, 4, LIGHT_WOOD, 1);
    k.rect(10.5, 11, 11, 14, '#b8322a');
    for (let y = 12.5; y < 25; y += 1.6) k.line(10.8, y, 21.2, y + 0.6, '#8a2018', 0.6);
    k.line(6, 28, 27, 5, OUTLINE, 1.6); k.line(6, 28, 27, 5, '#e8ecef', 0.8);
    k.ellipse(25.4, 6.8, 1.2, 0.5, '#2b2620', -0.83, 0);
  },
  plank: (k) => {
    k.poly([2.5, 24, 24, 2.5, 30, 8.5, 8.5, 30], LIGHT_WOOD);
    k.poly([2.5, 24, 8.5, 30, 7.5, 31, 1.5, 25], '#8a6238', 0.9);
    k.line(5.5, 24.5, 25, 5, 'rgba(110,70,30,0.45)', 0.7); k.line(8.5, 25.5, 26.5, 7.5, 'rgba(110,70,30,0.35)', 0.7);
    k.ellipse(17, 15, 1.4, 0.8, '#8a6238', -0.785, 0.5);
  },
  nails: (k) => {
    for (const [x, y, a] of [[8, 25, -0.9], [14, 24, -1.3], [19, 26, -0.55], [23, 18, -1.1]]) {
      const ex = x + Math.cos(a) * 14, ey = y + Math.sin(a) * 14;
      k.stick(x, y, ex, ey, 1.4, '#9aa3ab');
      k.stick(ex - Math.sin(a) * 1.8, ey + Math.cos(a) * 1.8, ex + Math.sin(a) * 1.8, ey - Math.cos(a) * 1.8, 1.2, '#7a838b', 'butt');
    }
  },
  sheet_metal: (k) => {
    k.poly([3, 15, 18, 6, 29, 14, 14, 25], '#a7b0b6');
    for (let i = 1; i < 6; i++) { const t = i / 6; k.line(3 + 11 * t, 15 + 10 * t, 18 + 11 * t, 6 + 8 * t, i % 2 ? '#7f898f' : '#d4dbe0', 1.1); }
    k.poly([14, 25, 29, 14, 29, 16.5, 14, 27.5], '#7f898f', 1);
  },
  tarp: (k) => {
    k.poly([4, 14, 18, 7, 28, 13, 28, 21, 14, 28, 4, 22], '#2f6fb3');
    k.poly([4, 14, 18, 7, 28, 13, 14, 20], '#4a8ad0');
    k.line(14, 20, 14, 28, OUTLINE, 0.9);
    for (const [x, y] of [[7, 14.5], [18, 9], [25.5, 13.2], [14, 18]]) k.circle(x, y, 1.1, '#d4dae0', 0.6);
  },
  rope: (k) => {
    for (const r of [11.5, 8.5, 5.5]) k.ellipse(16, 18, r, r * 0.75, '#c9a46a', 0, 1.1);
    k.ellipse(16, 18, 2.5, 1.9, '#5a4a32', 0, 1);
    for (let a = 0; a < 6.28; a += 0.5) k.line(16 + Math.cos(a) * 10, 18 + Math.sin(a) * 7.5, 16 + Math.cos(a + 0.2) * 11.5, 18 + Math.sin(a + 0.2) * 8.6, 'rgba(110,80,40,0.6)', 0.6);
    k.stick(25, 22, 29, 28, 2.2, '#c9a46a');
  },
  duct_tape: (k) => {
    k.poly([16, 24, 28, 25, 28, 29, 16, 28.5], '#a9b0b6');
    k.circle(14, 16, 10.5, '#a9b0b6'); k.circle(14, 16, 5.2, '#e9dcc0');
    k.circle(14, 16, 4, '#2b2620', 0); k.circle(14, 16, 8, null, 0.5);
    k.shine(6, 12, 2, 6, 0.35);
  },
  wire: (k) => {
    k.ctx.lineWidth = 0.9;
    for (let i = 0; i < 5; i++) { k.ellipse(16 + i * 0.5, 17 + i * 0.3, 10.5 - i * 0.4, 8.5 - i * 0.4, null, 0.2 + i * 0.12, 1.7); k.ellipse(16 + i * 0.5, 17 + i * 0.3, 10.5 - i * 0.4, 8.5 - i * 0.4, null, 0.2 + i * 0.12, 0); }
    k.ctx.strokeStyle = '#b4bcc4'; k.ctx.lineWidth = 0.8;
    for (let i = 0; i < 5; i++) { k.ctx.beginPath(); k.ctx.ellipse(16 + i * 0.5, 17 + i * 0.3, 10.5 - i * 0.4, 8.5 - i * 0.4, 0.2 + i * 0.12, 0, Math.PI * 2); k.ctx.stroke(); }
    k.line(25, 12, 30, 7, OUTLINE, 1.8); k.line(25, 12, 30, 7, '#b4bcc4', 0.8);
  },
  glue: (k) => {
    k.path((c) => { c.moveTo(6, 25); c.lineTo(18, 13); c.lineTo(23.5, 18.5); c.lineTo(11.5, 30.5); c.closePath(); }, '#f2f2ee');
    k.poly([4.5, 23.5, 6.5, 21.5, 15.5, 30.5, 13.5, 32.5], '#c9ced4', 0.9);
    k.poly([18, 13, 23.5, 18.5, 24.5, 16, 20.5, 12], '#d64535');
    k.stick(22.6, 14.2, 27.5, 9.3, 1.6, '#d64535');
    k.line(10, 25, 16, 19, '#d64535', 1.4);
  },
  fuel_can: (k) => {
    k.rect(5, 10, 19, 19, '#b8322a', 2);
    k.line(7, 12.5, 22, 26.5, '#8a2018', 1.4); k.line(22, 12.5, 7, 26.5, '#8a2018', 1.4);
    k.rect(8, 6, 9, 4, null);
    k.stick(20, 9, 26.5, 3, 2, '#e2b93b'); k.rect(18.5, 8, 4, 3, '#e2b93b', 0.5, 0.8);
    k.path((c) => { c.moveTo(14.5, 13); c.quadraticCurveTo(18.5, 18, 14.5, 23.5); c.quadraticCurveTo(10.5, 18, 14.5, 13); c.closePath(); }, '#e2b93b', 0.8);
  },
  generator: (k) => {
    k.rect(3, 13, 26, 14, '#b8322a', 2.2);
    k.rect(6, 7, 13, 7, '#3a3d40', 1.4);
    k.rect(21, 15.5, 6, 6, '#e9dcc0', 0.8, 0.8); k.circle(24, 18.5, 1.6, '#2f362c', 0.8);
    k.line(5, 23, 18, 23, '#8a2018', 1);
    k.rect(5, 27, 4, 2.5, '#2a2a2a', 0.5); k.rect(23, 27, 4, 2.5, '#2a2a2a', 0.5);
    k.stick(7, 7, 13, 3, 1.6, '#c9ced4');
  },
};
