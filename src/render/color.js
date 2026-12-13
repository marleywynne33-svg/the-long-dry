/**
 * Colour helpers for procedural art. Results are cached, so calling them while drawing is cheap
 * and makes no garbage: lookups go colour -> step number, with no key strings built per call.
 * Amounts are rounded to fixed steps so the cache stays small however values vary.
 */

/** @type {Map<string, Map<number, string>>} */
const shades = new Map();
/** @type {Map<string, Map<number, string>>} */
const alphas = new Map();
/** @type {Map<string, Map<string, Map<number, string>>>} */
const mixes = new Map();

/**
 * @param {Map<string, Map<number, string>>} m
 * @param {string} k
 * @returns {Map<number, string>}
 */
function inner(m, k) {
  let v = m.get(k);
  if (!v) { v = new Map(); m.set(k, v); }
  return v;
}

/**
 * Parse "#rrggbb" to [r, g, b].
 * @param {string} hex
 * @returns {number[]}
 */
export function parseHex(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * [r,g,b] back to "#rrggbb".
 * @param {number[]} c
 * @returns {string}
 */
export function toHex(c) {
  return '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/**
 * Lighten (amount > 0) toward white or darken (amount < 0) toward black.
 * @param {string} hex
 * @param {number} amount -1..1
 * @returns {string}
 */
export function shade(hex, amount) {
  const step = Math.round(amount * 200);
  const m = inner(shades, hex);
  let v = m.get(step);
  if (v) return v;
  amount = step / 200;
  const c = parseHex(hex);
  v = toHex(c.map((x) => (amount >= 0 ? x + (255 - x) * amount : x * (1 + amount))));
  m.set(step, v);
  return v;
}

/**
 * Mix two colours.
 * @param {string} a
 * @param {string} b
 * @param {number} t 0 = a, 1 = b
 * @returns {string}
 */
export function mix(a, b, t) {
  const step = Math.round(t * 200);
  let mb = mixes.get(a);
  if (!mb) { mb = new Map(); mixes.set(a, mb); }
  const m = inner(mb, b);
  let v = m.get(step);
  if (v) return v;
  t = step / 200;
  const ca = parseHex(a), cb = parseHex(b);
  v = toHex(ca.map((x, i) => x + (cb[i] - x) * t));
  m.set(step, v);
  return v;
}

/**
 * CSS rgba() string from a hex colour and alpha.
 * @param {string} hex
 * @param {number} alpha
 * @returns {string}
 */
export function rgba(hex, alpha) {
  const step = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
  const m = inner(alphas, hex);
  let v = m.get(step);
  if (v) return v;
  const [r, g, b] = parseHex(hex);
  v = 'rgba(' + r + ',' + g + ',' + b + ',' + step / 255 + ')';
  m.set(step, v);
  return v;
}
