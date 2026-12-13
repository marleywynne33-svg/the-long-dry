/**
 * Render stress test (?placeholders=N): N figures drawn like characters, walking in loops round
 * the yard. They exist only in the renderer (no simulation, no collision), so they measure the
 * cost of drawing, sorting and fading a crowd. Positions come from a hash of the index, so every
 * run looks the same.
 */
import { makeDrawable, setBox } from '../render/drawable.js';
import { drawCharacter } from '../render/character.js';
import { hashFloat } from '../core/random.js';

const HW = 32, HH = 16, ZP = 32;

/**
 * Add n walking placeholders to a renderer whose scene is already built.
 * @param {any} renderer
 * @param {number} n
 * @param {number} cx centre of the loops (world x)
 * @param {number} cy centre of the loops (world y)
 * @returns {any[]} the drawables added
 */
export function addPlaceholders(renderer, n, cx, cy) {
  const look = { ...renderer.files.player.appearance, shirt: '#7d6a58', pants: '#3e3a36', hat: '#5a5048' };
  const out = [];
  for (let i = 0; i < n; i++) {
    const ring = 3 + hashFloat(i, 1, 77) * 14, a0 = hashFloat(i, 2, 77) * Math.PI * 2;
    const speed = (0.6 + hashFloat(i, 3, 77) * 0.8) / ring * (i % 2 ? 1 : -1);
    const c = { x: 0, y: 0, facing: 0, mode: 'walk', moving: true, phase: 0, idleTime: 0, backwards: false };
    const d = makeDrawable('placeholder', [0, 0, 0, 1, 1, 1.8], (ctx) => drawCharacter(ctx, c, look, renderer.rc), { pad: 0 });
    d.update = () => {
      const a = a0 + renderer.time * speed;
      c.x = cx + Math.cos(a) * ring;
      c.y = cy + Math.sin(a) * ring * 0.8;
      c.facing = a + (speed > 0 ? Math.PI / 2 : -Math.PI / 2);
      c.phase = renderer.time * 2.2 / 0.72;
      setBox(d, c.x - 0.17, c.y - 0.17, 0, c.x + 0.17, c.y + 0.17, 1.8);
      const u = (c.x - c.y) * HW, v = (c.x + c.y) * HH, R = d.rect;
      R[0] = u - 26; R[2] = u + 26; R[1] = v - 2 * ZP - 4; R[3] = v + 10;
    };
    renderer.drawables.push(d);
    out.push(d);
  }
  return out;
}
