/**
 * Build the static scene once per world: drawables for walls, fences, doors, furniture, props and
 * roofs, plus the list of flat things (rugs, steps, litter) drawn straight onto the floor.
 * Registers every picture with the sprite bank under its ID.
 */
import { isoU, isoV } from './iso.js';
import { makeDrawable } from './drawable.js';
import { buildEdgeDrawables } from './edges.js';
import { furnitureSpriteId, furnitureDrawFn, furnitureSortBox } from './furndraw.js';
import { PROP_DRAW, drawWindmill, drawSteps, drawRubbish } from './propdraw.js';
import { drawGumTrunk, drawGumCanopy, drawDeadTree, drawSaltbush, drawRock, gumClumps } from './trees.js';
import { roofGeometry, roofDrawFn } from './roofs.js';
import { BoundsContext } from './boundsctx.js';

/**
 * Draw a drawable through the sprite bank.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} d
 * @param {any} rc
 * @returns {void}
 */
export function drawSprite(ctx, d, rc) {
  rc.sprites.drawRec(ctx, d.rec, d.u, d.v, rc.scale);
}

function spriteDrawable(sprites, kind, id, fn, ax, ay, box, extra) {
  const rec = sprites.register(id, fn);
  const u = isoU(ax, ay), v = isoV(ax, ay, 0);
  const d = makeDrawable(kind, box, drawSprite, { rec, u, v, ...extra });
  const b = sprites.bounds(rec);
  d.rect[0] = u + b[0]; d.rect[1] = v + b[1]; d.rect[2] = u + b[2]; d.rect[3] = v + b[3];
  return d;
}

function propBox(p, z1, circleFactor) {
  const c = p.collide;
  if (c && c.circle) { const r = c.circle * circleFactor; return [p.x - r, p.y - r, 0, p.x + r, p.y + r, z1]; }
  if (c && c.rect) { const [a, b, e, f] = c.rect; return [a + 0.02, b + 0.02, 0, e - 0.02, f - 0.02, z1]; }
  return [p.x - 0.1, p.y - 0.1, 0, p.x + 0.1, p.y + 0.1, z1];
}

/**
 * @param {any} world
 * @param {any} files data files (walls, render, props...)
 * @param {import('./sprites.js').SpriteBank} sprites
 * @param {{outline:string, lw:number}} rc base render context (outline colour, line width)
 * @returns {{drawables: any[], flats: any[], roofs: any[]}}
 */
export function buildScene(world, files, sprites, rc) {
  const fade = files.render.fade;
  const cf = files.render.sortBox.circleFactor;
  const drawables = buildEdgeDrawables(world, files.walls);
  const flats = [];
  for (const f of world.furniture) {
    const id = furnitureSpriteId(f);
    const fn = furnitureDrawFn(f.def, f.face, rc);
    if (f.flat) {
      const rec = sprites.register(id, fn);
      flats.push({ rec, u: isoU(f.x, f.y), v: isoV(f.x, f.y, 0), x: f.x, y: f.y });
      continue;
    }
    drawables.push(spriteDrawable(sprites, 'furniture', id, fn, f.x, f.y, furnitureSortBox(f, 0.07), {
      occluder: f.height >= fade.occluderMinHeight, building: f.building, room: f.room, ref: f,
    }));
  }
  for (const p of world.props) {
    const kind = p.def.draw, occl = !!p.def.occluder || p.height >= fade.occluderMinHeight;
    const base = 'prop:' + p.type + ':' + p.variant + ':' + p.rot;
    if (kind === 'steps' || kind === 'rubbish') {
      const draw = kind === 'steps' ? drawSteps : drawRubbish;
      const rec = sprites.register(base, (ctx) => draw(ctx, p, rc));
      flats.push({ rec, u: isoU(p.x, p.y), v: isoV(p.x, p.y, 0), x: p.x, y: p.y });
      continue;
    }
    if (kind === 'gum') {
      const forkZ = 2.0;
      drawables.push(spriteDrawable(sprites, 'prop', base + ':trunk', (ctx) => drawGumTrunk(ctx, p.variant, rc), p.x, p.y, propBox(p, forkZ, cf), { occluder: false, ref: p }));
      let R = 0.5, top = forkZ + 0.5;
      for (const [x, y, z, r] of gumClumps(p.variant)) { R = Math.max(R, Math.hypot(x, y) + r); top = Math.max(top, z + r * 0.6); }
      R *= 0.85;
      drawables.push(spriteDrawable(sprites, 'prop', base + ':canopy', (ctx) => drawGumCanopy(ctx, p.variant, rc), p.x, p.y,
        [p.x - R, p.y - R, forkZ, p.x + R, p.y + R, top], { occluder: true, canopy: true, ref: p }));
      continue;
    }
    if (kind === 'windmill') {
      const b = new BoundsContext();
      drawWindmill(/** @type {any} */ (b), p, rc, 0);
      const [u0, v0, u1, v1] = b.bounds();
      const u = isoU(p.x, p.y), v = isoV(p.x, p.y, 0);
      const d = makeDrawable('prop', propBox(p, p.height, cf), (ctx, dd, r) => {
        ctx.save(); ctx.translate(dd.u, dd.v); drawWindmill(ctx, p, r, r.time); ctx.restore();
      }, { u, v, occluder: true, ref: p });
      d.rect[0] = u + u0 - 30; d.rect[1] = v + v0 - 30; d.rect[2] = u + u1 + 30; d.rect[3] = v + v1 + 30;
      drawables.push(d);
      continue;
    }
    const fn = kind === 'deadtree' ? (ctx) => drawDeadTree(ctx, p.variant, rc)
      : kind === 'saltbush' ? (ctx) => drawSaltbush(ctx, p.variant, rc)
        : kind === 'rock' ? (ctx) => drawRock(ctx, p.variant, rc)
          : PROP_DRAW[kind] ? (ctx) => PROP_DRAW[kind](ctx, p, rc) : null;
    if (!fn) throw new Error('Prop "' + p.type + '" has no drawing called "' + kind + '".');
    drawables.push(spriteDrawable(sprites, 'prop', base, fn, p.x, p.y, propBox(p, p.height, cf), { occluder: occl, ref: p }));
  }
  const roofs = [];
  for (const b of world.buildings) {
    const wallType = world.wallTypes[world.wallIndex.get(b.exteriorWall)] || {};
    const mat = files.walls.materials[wallType.ext] || files.walls.materials.iron;
    b.roofs.forEach((r, i) => {
      const g = roofGeometry(r);
      const d = spriteDrawable(sprites, 'roof', 'roof:' + b.id + ':' + i, roofDrawFn(r, files.render.roof, mat, rc, r.rect[0], r.rect[1]),
        r.rect[0], r.rect[1], g.box, { occluder: true, building: b.index, covers: r.covers });
      roofs.push(d);
      drawables.push(d);
    });
  }
  return { drawables, flats, roofs };
}
