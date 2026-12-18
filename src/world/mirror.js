/**
 * Mirroring a building template (Milestone 5). A map entry may say `mirror: "x"`, `"y"` or `"xy"`: the
 * template is flipped east-west, north-south or both before it is stamped, so six house designs can
 * face either side of a street and neighbours differ. Everything that has a place or a handedness is
 * flipped: rooms, doors (and which end the hinge is at), windows, furniture (position and facing), props,
 * fences and roofs (and which way a lean-to slopes). The template itself is never changed.
 */
import { orientSize } from './orient.js';

const FLIP_X = { E: 'W', W: 'E', N: 'N', S: 'S' };
const FLIP_Y = { N: 'S', S: 'N', E: 'E', W: 'W' };

/**
 * A mirrored copy of a template.
 * @param {any} t template (data/buildings/*.json)
 * @param {string} mode 'x', 'y' or 'xy'
 * @param {Object<string, any>} furniture furniture recipes (to know each piece's footprint)
 * @returns {any}
 */
export function mirrorTemplate(t, mode, furniture) {
  const mx = mode.includes('x'), my = mode.includes('y');
  if (!mx && !my) return t;
  const [W, H] = t.size;
  const X = (x, w = 0) => (mx ? W - x - w : x);
  const Y = (y, d = 0) => (my ? H - y - d : y);
  const flipFace = (f) => (Array.isArray(f) ? f.map(flipFace) : mx && my ? FLIP_Y[FLIP_X[f]] : mx ? FLIP_X[f] : my ? FLIP_Y[f] : f);
  const out = { ...t, _mirrored: mode };
  const rooms = (list) => list.map((r) => ({ ...r, rects: r.rects.map(([x, y, w, d]) => [X(x, w), Y(y, d), w, d]) }));
  const openings = (list) => list.map((o) => {
    const [x, y] = o.at;
    let edge = o.edge, at;
    // A north edge is a line along x at height y: flipping y moves the line to H - y; flipping x moves the tile.
    if (edge === 'N') at = [mx ? W - 1 - x : x, my ? H - y : y];
    else at = [mx ? W - x : x, my ? H - 1 - y : y];
    const r = { ...o, at };
    // The hinge is at the lower or higher end of the edge: flipping along the edge swaps them.
    const along = edge === 'N' ? mx : my;
    if (o.hinge && along) r.hinge = o.hinge === 'start' ? 'end' : 'start';
    if (o.slope) r.slope = o.slope;
    return r;
  });
  out.rooms = rooms(t.rooms);
  out.openings = openings(t.openings);
  const piece = (type, x, y, face) => {
    const def = furniture[type];
    const [fw, fd] = def ? orientSize(def.tiles[0], def.tiles[1], Array.isArray(face) ? face[0] : face || 'S') : [1, 1];
    return [X(x, fw), Y(y, fd)];
  };
  function roofs(list) {
    return (list || []).map((r) => {
      const [x, y, w, d] = r.rect;
      const n = { ...r, rect: [X(x, w), Y(y, d), w, d] };
      if (r.slope) n.slope = mx && my ? FLIP_Y[FLIP_X[r.slope]] : mx ? FLIP_X[r.slope] : FLIP_Y[r.slope];
      return n;
    });
  }
  const furn = (list) => (list || []).map((f) => ({ ...f, at: piece(f.type, f.at[0], f.at[1], f.face), ...(f.face ? { face: flipFace(f.face) } : mx || my ? { face: flipFace('S') } : {}) }));
  const optional = (list) => (list || []).map((f) => (f.prop ? { ...f, at: [X(f.at[0]), Y(f.at[1])] } : { ...f, at: piece(f.type, f.at[0], f.at[1], f.face), ...(f.face ? { face: flipFace(f.face) } : mx || my ? { face: flipFace('S') } : {}) }));
  const props = (list) => (list || []).map((p) => ({ ...p, at: [X(p.at[0]), Y(p.at[1])] }));
  out.furniture = furn(t.furniture);
  out.optional = optional(t.optional);
  out.props = props(t.props);
  // Milestone 6B: the upper floor flips with the rest, and so do the stairs (a flight along y flips its rise under a y mirror).
  if (t.upper) out.upper = { ...t.upper, rooms: rooms(t.upper.rooms || []), openings: openings(t.upper.openings || []), furniture: furn(t.upper.furniture), optional: optional(t.upper.optional), props: props(t.upper.props), ...(t.upper.roofs ? { roofs: roofs(t.upper.roofs) } : {}) };
  if (t.stairs) {
    out.stairs = t.stairs.map((s) => {
      const alongY = s.rise === 'N' || s.rise === 'S', w = alongY ? 1 : 3, d = alongY ? 3 : 1;
      const rise = alongY ? (my ? FLIP_Y[s.rise] : s.rise) : (mx ? FLIP_X[s.rise] : s.rise);
      return { ...s, at: [X(s.at[0], w), Y(s.at[1], d)], rise };
    });
  }
  out.fences = (t.fences || []).map((f) => ({ ...f, path: f.path.map(([x, y]) => [X(x), Y(y)]) }));
  out.roofs = roofs(t.roofs);
  return out;
}
