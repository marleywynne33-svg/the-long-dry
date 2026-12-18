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
import { windowOnEdge } from '../world/barriers.js';
import { drawBar } from './bardraw.js';
import { liftDrawable, addUpperFloors } from './floordraw.js';

/**
 * Draw a drawable through the sprite bank.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} d
 * @param {any} rc
 * @returns {void}
 */
export function drawSprite(ctx, d, rc) {
  if (d.ref && d.ref.removed) return;
  rc.sprites.drawRec(ctx, d.rec, d.u, d.v, rc.scale);
}

/** Draw a piece of furniture; shelving and fridges that have been searched empty use their bare picture. */
function drawFurnitureSprite(ctx, d, rc) {
  if (d.ref.removed) return;
  rc.sprites.drawRec(ctx, d.alt && rc.bare && rc.bare(d.ref) ? d.alt : d.rec, d.u, d.v, rc.scale);
}

function spriteDrawable(sprites, kind, id, fn, ax, ay, box, extra) {
  const rec = sprites.register(id, fn);
  const u = isoU(ax, ay), v = isoV(ax, ay, 0);
  const d = makeDrawable(kind, box, drawSprite, { rec, u, v, ...extra });
  const b = sprites.bounds(rec);
  d.rect[0] = u + b[0]; d.rect[1] = v + b[1]; d.rect[2] = u + b[2]; d.rect[3] = v + b[3];
  return d;
}

// Walls, posts, lintels and fences never change shape, so each is painted once into the sprite
// bank and reused. A wall with a window gets a second picture with the glass lit, used at night
// while its room light is on. Fading still works: the renderer sets globalAlpha before drawing.
const DAY_RC = { night: 0, roomLit: () => false };
const LIT_RC = { night: 1, roomLit: () => true };

/**
 * The key a wall, post, lintel or fence piece's picture is shared under. Two pieces share one picture when they
 * look the same: the same shape, materials and colours, and a position that differs by a whole number of
 * 3 m steps (every board and groove pattern repeats within 3 m). A town has thousands of wall pieces but only a
 * few hundred distinct pictures; one canvas per piece made drawing them cost far more than it should.
 * @param {any} d
 * @returns {string}
 */
export function edgeSpriteKey(d) {
  const b = d.box, sx = 3 * Math.floor(d.x / 3), sy = 3 * Math.floor(d.y / 3);
  const rel = [b[0] - sx, b[1] - sy, b[2], b[3] - sx, b[4] - sy, b[5]].map((v) => Math.round(v * 1000) / 1000);
  const look = JSON.stringify([d.type && d.type.id, d.mat, d.colors, d.heights, d.style, d.c, d.t, d.type && d.type.height, d.type && d.type.thickness]);
  return 'edge:' + d.side + ':' + (d.x - sx) + ':' + (d.y - sy) + ':' + (d.part || d.kind) + ':' + (d.postEnd || '') + ':' + (d.gate ? 'g' : '') + (d.endPost ? 'e' : '') + (d.window ? 'w' : '') + ':' + rel.join(',') + ':' + look;
}

function cacheEdge(sprites, d, rc, world) {
  const paint = d.draw, b = d.box;
  const u = isoU(b[0], b[1]), v = isoV(b[0], b[1], 0);
  const id = edgeSpriteKey(d);
  const variant = (name, base, winState) => sprites.register(id + ':' + name, (g) => {
    g.translate(-u, -v);
    paint(g, d, { ...base, outline: rc.outline, lw: rc.lw, winState });
  });
  d.rec = variant('day', DAY_RC, 'whole');
  if (d.window) {
    d.win = windowOnEdge(world, d.side, d.x, d.y, d.level || 0);
    d.recs = {
      lit: variant('lit', LIT_RC, 'whole'), cracked: variant('cracked', DAY_RC, 'cracked'), crackedLit: variant('crackedLit', LIT_RC, 'cracked'),
      broken: variant('broken', DAY_RC, 'broken'), brokenLit: variant('brokenLit', LIT_RC, 'broken'),
    };
  }
  d.u = u; d.v = v;
  d.draw = drawEdgeSprite;
}

/**
 * Draw a cached wall or fence piece. A window wall picks the picture for its glass (whole,
 * cracked or broken; lit when its room light shows at night) and shakes while being bashed.
 * @param {CanvasRenderingContext2D} ctx
 * @param {any} d
 * @param {any} rc
 * @returns {void}
 */
export function drawEdgeSprite(ctx, d, rc) {
  let rec = d.rec, du = 0;
  if (d.recs) {
    const lit = rc.night > 0.3 && (rc.roomLit(d.front) || rc.roomLit(d.back));
    const w = d.win;
    if (w && w.broken) rec = lit ? d.recs.brokenLit : d.recs.broken;
    else if (w && w.hp < w.maxHp) rec = lit ? d.recs.crackedLit : d.recs.cracked;
    else if (lit) rec = d.recs.lit;
    if (w && w.shake > 0) du = Math.sin(rc.time * 70) * 1.5;
  }
  rc.sprites.drawRec(ctx, rec, d.u + du, d.v, rc.scale);
  if (d.win && (d.win.bar || d.win.splinters)) {
    const dv = -(d.lift || 0) * 32;
    if (du || dv) { ctx.save(); ctx.translate(du, dv); }
    drawBar(ctx, d.win, rc, { sill: d.heights.windowSill, head: d.heights.windowHead, wall: d.t });
    if (du || dv) ctx.restore();
  }
}


/**
 * Make the drawable (or flat picture) for one piece of furniture and add it to the lists. Used for the whole world when a scene is
 * built, and again for each piece somebody builds.
 * @param {any} f furniture record
 * @param {any} files
 * @param {import('./sprites.js').SpriteBank} sprites
 * @param {any} rc
 * @param {any} fade data/render.json fade
 * @param {any[]} drawables
 * @param {any[]} flats
 * @returns {any|null} the drawable, if it has one
 */
export function addFurniture(f, files, sprites, rc, fade, drawables, flats) {
  const id = furnitureSpriteId(f);
  const fn = furnitureDrawFn(f.def, f.face, rc);
  const lv = f.z || 0, S = files.floors ? files.floors.storey : 2.7;
  if (f.flat && !lv) {
    const rec = sprites.register(id, fn);
    flats.push({ rec, u: isoU(f.x, f.y), v: isoV(f.x, f.y, 0), x: f.x, y: f.y });
    return null;
  }
  // A flat piece upstairs (a rug) is a thin box on the upper floor, sorted with the rest of it.
  const box = f.flat ? [f.collide[0], f.collide[1], 0, f.collide[2], f.collide[3], 0.01] : furnitureSortBox(f, 0.07);
  const d = spriteDrawable(sprites, 'furniture', id, fn, f.x, f.y, box, {
    occluder: !f.flat && f.height >= fade.occluderMinHeight, building: f.building, room: f.room, ref: f, fadeTo: f.def.fadeTo, level: lv,
    twoStorey: f.building >= 0 && !!rc.twoStorey && rc.twoStorey(f.building),
  });
  if (lv) liftDrawable(d, lv * S);
  const bare = f.def.emptyVariant && files.furniture.types[f.def.emptyVariant];
  if (bare) { d.alt = sprites.register('furniture:' + f.def.emptyVariant + ':' + f.face, furnitureDrawFn(bare, f.face, rc)); d.draw = drawFurnitureSprite; }
  drawables.push(d);
  return d;
}

/**
 * The drawables after something is built or taken down on a patch of edges: those walls, fences and doors are made again.
 * @param {any[]} drawables the current list
 * @param {any} world
 * @param {any} files
 * @param {import('./sprites.js').SpriteBank} sprites
 * @param {any} rc
 * @param {number[]} region tile box [x0, y0, x1, y1]
 * @returns {any[]} the new list
 */
export function rebuildEdges(drawables, world, files, sprites, rc, region, z = 0) {
  const keep = drawables.filter((d) => !((d.kind === 'wall' || d.kind === 'fence' || d.kind === 'door') && (d.level || 0) === z && d.x >= region[0] && d.x <= region[2] && d.y >= region[1] && d.y <= region[3]));
  const fresh = buildEdgeDrawables(world, files.walls, region, z);
  for (const d of fresh) {
    if (d.kind === 'wall' || d.kind === 'fence') cacheEdge(sprites, d, rc, world);
    if (z) liftDrawable(d, z * (world.storey || 2.7));
  }
  return keep.concat(fresh);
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
  rc.twoStorey = (b) => b >= 0 && !!world.buildings[b] && world.buildings[b].storeys === 2;
  const drawables = buildEdgeDrawables(world, files.walls, null, 0);
  for (const d of drawables) if (d.kind === 'wall' || d.kind === 'fence') cacheEdge(sprites, d, rc, world);
  // Milestone 6B: the upper floor's walls, rails and doors, a storey up; its floor and the stairs.
  if (world.levels[1]) {
    const up = buildEdgeDrawables(world, files.walls, null, 1);
    for (const d of up) {
      if (d.kind === 'wall' || d.kind === 'fence') cacheEdge(sprites, d, rc, world);
      liftDrawable(d, world.storey || 2.7);
      drawables.push(d);
    }
    addUpperFloors(world, sprites, rc, drawables);
  }
  const flats = [];
  for (const f of world.furniture) addFurniture(f, files, sprites, rc, fade, drawables, flats);
  for (const p of world.props) {
    if (p.hidden || p.z) continue;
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
