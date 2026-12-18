/**
 * Turn the world's wall and fence edges into drawables.
 * Corner rule (keeps wall boxes from intersecting, so depth sorting stays exact):
 * where a run of N edges ends at a W wall, the end N edge grows by that wall's half thickness;
 * a W edge shrinks by the half thickness of any N wall at its ends. Collinear pieces just meet.
 * Door edges become two posts, a lintel and a leaf; gateways become two posts and a leaf.
 * tests/depthsweep.test.js checks the result against ray casting.
 */
import { FEATURE, edgeIndexN, edgeIndexW } from '../world/world.js';
import { makeDrawable } from './drawable.js';
import { drawWall, drawLintel, drawPost, drawFence } from './walldraw.js';
import { drawLeaf, updateLeaf } from './leafdraw.js';

function typeAtN(w, L, x, y) {
  if (x < 0 || x >= w.width || y < 0 || y > w.height) return 0;
  return L.edgeN[edgeIndexN(w, x, y)];
}

function typeAtW(w, L, x, y) {
  if (x < 0 || x > w.width || y < 0 || y >= w.height) return 0;
  return L.edgeW[edgeIndexW(w, x, y)];
}

function halfT(w, t) {
  return t ? w.wallTypes[t].thickness / 2 : 0;
}

function roomAtTile(w, L, x, y) {
  if (x < 0 || y < 0 || x >= w.width || y >= w.height) return -1;
  return L.room[y * w.width + x];
}

function isInside(w, r) {
  return r >= 0 && !w.rooms[r].outdoor;
}

/**
 * Build drawables for every wall, fence, door and gate on one floor. They are made as if on the ground; the scene lifts an upper
 * floor's a storey up afterwards (so a wall upstairs shares its picture with one like it downstairs). The walls of a two-storey
 * building are a storey tall on both floors (Milestone 6B): a shop's taller ground walls would poke through the floor above.
 * @param {any} w world
 * @param {any} wallsCfg data/walls.json
 * @param {number[]|null} [region] only the edges and doors in this tile box [x0, y0, x1, y1] (after something is built there)
 * @param {number} [z] level
 * @returns {any[]}
 */
export function buildEdgeDrawables(w, wallsCfg, region = null, z = 0) {
  const L = w.levels[z];
  if (!L) return [];
  const storey = w.storey || 2.7;
  const out = [];
  const fw = wallsCfg.frameWidth;
  const doorH = wallsCfg.openingHeights.door;
  for (let side = 0; side < 2; side++) {
    const isN = side === 0;
    const nx = isN ? w.width : w.width + 1, ny = isN ? w.height + 1 : w.height;
    const ya = region ? Math.max(0, region[1]) : 0, yb = region ? Math.min(ny, region[3] + 1) : ny, xa = region ? Math.max(0, region[0]) : 0, xb = region ? Math.min(nx, region[2] + 1) : nx;
    for (let y = ya; y < yb; y++) {
      for (let x = xa; x < xb; x++) {
        const i = isN ? edgeIndexN(w, x, y) : edgeIndexW(w, x, y);
        const ti = isN ? L.edgeN[i] : L.edgeW[i];
        if (!ti) continue;
        const type = w.wallTypes[ti];
        const feat = isN ? L.featN[i] : L.featW[i];
        const t = type.thickness / 2;
        // Extent along the edge after the corner rule.
        let a0, a1;
        if (isN) {
          // Grow only where this run of wall ends; where it carries straight on, the two pieces meet.
          a0 = x - (typeAtN(w, L, x - 1, y) ? 0 : Math.max(halfT(w, typeAtW(w, L, x, y - 1)), halfT(w, typeAtW(w, L, x, y))));
          a1 = x + 1 + (typeAtN(w, L, x + 1, y) ? 0 : Math.max(halfT(w, typeAtW(w, L, x + 1, y - 1)), halfT(w, typeAtW(w, L, x + 1, y))));
        } else {
          a0 = y + Math.max(halfT(w, typeAtN(w, L, x - 1, y)), halfT(w, typeAtN(w, L, x, y)));
          a1 = y + 1 - Math.max(halfT(w, typeAtN(w, L, x - 1, y + 1)), halfT(w, typeAtN(w, L, x, y + 1)));
        }
        const front = isN ? roomAtTile(w, L, x, y) : roomAtTile(w, L, x, y);
        const back = isN ? roomAtTile(w, L, x, y - 1) : roomAtTile(w, L, x - 1, y);
        const building = front >= 0 ? w.rooms[front].building : back >= 0 ? w.rooms[back].building : -1;
        const exterior = isInside(w, front) !== isInside(w, back);
        const matId = isInside(w, front) ? type.int : type.ext;
        const two = z > 0 || (building >= 0 && w.buildings[building].storeys === 2);
        const hh = two && type.kind !== 'fence' ? Math.min(type.height, storey) : type.height;
        const base = {
          side: isN ? 'N' : 'W', x, y, type, typeIdx: ti, feature: feat, t, a0, a1, c: isN ? y : x,
          front, back, building, exterior, mat: wallsCfg.materials[matId] || null, matId,
          colors: wallsCfg.colors, heights: wallsCfg.openingHeights, level: z, hh, twoStorey: two,
        };
        const box = (s0, s1, z0, z1) => (isN ? [s0, y - t, z0, s1, y + t, z1] : [x - t, s0, z0, x + t, s1, z1]);
        if (type.kind === 'fence') {
          const style = wallsCfg.fenceStyles[type.style];
          const cont = isN ? typeAtN(w, L, x + 1, y) === ti : typeAtW(w, L, x, y + 1) === ti;
          // Fence boxes stay inside the tile edge; posts at the corners poke out a little.
          const fa0 = isN ? x : a0, fa1 = isN ? x + 1 : a1;
          if (feat === FEATURE.gate) {
            // A gateway is only its posts: one small box each, so the leaf between them sorts cleanly.
            const lo = isN ? x : y, pb = 0.08, h = type.height + 0.05;
            out.push(makeDrawable('fence', box(lo, lo + pb, 0, h), drawFence, { ...base, style, gate: true, postEnd: 'lo', pad: 6 }));
            if (!cont) out.push(makeDrawable('fence', box(lo + 1 - pb, lo + 1, 0, h), drawFence, { ...base, style, gate: true, postEnd: 'hi', pad: 6 }));
          } else {
            out.push(makeDrawable('fence', box(fa0, fa1, 0, type.height + 0.05), drawFence, { ...base, style, endPost: !cont, gate: false, pad: 6, occluder: !!type.blocksSight || z > 0 }));
          }
        } else if (feat === FEATURE.door || feat === FEATURE.opening) {
          const lo = isN ? x : y, hi = lo + 1;
          if (feat === FEATURE.door) {
            out.push(makeDrawable('wall', box(a0, lo + fw, 0, doorH), drawPost, { ...base, occluder: true, part: 'post' }));
            out.push(makeDrawable('wall', box(hi - fw, a1, 0, doorH), drawPost, { ...base, occluder: true, part: 'post' }));
          } else if (a0 < lo - 1e-6 || a1 > hi + 1e-6) {
            if (a0 < lo - 1e-6) out.push(makeDrawable('wall', box(a0, lo, 0, doorH), drawPost, { ...base, occluder: true, part: 'stub' }));
            if (a1 > hi + 1e-6) out.push(makeDrawable('wall', box(hi, a1, 0, doorH), drawPost, { ...base, occluder: true, part: 'stub' }));
          }
          out.push(makeDrawable('wall', box(a0, a1, doorH, hh), drawLintel, { ...base, occluder: true, part: 'lintel' }));
        } else {
          out.push(makeDrawable('wall', box(a0, a1, 0, hh), drawWall, { ...base, occluder: true, window: feat === FEATURE.window }));
        }
      }
    }
  }
  for (const door of w.doors) {
    if (door.removed || (door.z || 0) !== z || (region && (door.x < region[0] || door.x > region[2] || door.y < region[1] || door.y > region[3]))) continue;
    const type = w.wallTypes[door.wallType];
    const front = door.side === 'N' ? roomAtTile(w, L, door.x, door.y) : roomAtTile(w, L, door.x, door.y);
    const back = door.side === 'N' ? roomAtTile(w, L, door.x, door.y - 1) : roomAtTile(w, L, door.x - 1, door.y);
    const building = door.building >= 0 ? door.building : front >= 0 ? w.rooms[front].building : back >= 0 ? w.rooms[back].building : -1;
    const height = door.kind === 'gate' ? wallsCfg.openingHeights.gate : doorH - 0.04;
    const d = makeDrawable('door', [0, 0, 0, 1, 1, 1], drawLeaf, {
      door, side: door.side, x: door.x, y: door.y, c: door.side === 'N' ? door.y : door.x, building, front, back,
      exterior: isInside(w, front) !== isInside(w, back), type, height, frame: fw,
      thick: wallsCfg.door.panelThickness, colors: wallsCfg.colors, style: door.kind === 'gate' ? wallsCfg.fenceStyles[type.style] : null,
      occluder: door.kind !== 'gate', pad: 4, poly: new Float64Array(8), animDrawn: -1, level: z,
      twoStorey: z > 0 || (building >= 0 && w.buildings[building].storeys === 2),
    });
    d.update = updateLeaf;
    out.push(d);
  }
  return out;
}
