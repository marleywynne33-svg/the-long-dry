/**
 * Colour helpers for procedural art. Results are cached, so calling them while drawing is cheap.
 * Amounts are rounded to fixed steps so the cache stays small however values vary.
 */

const cache = new Map();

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
  amount = Math.round(amount * 200) / 200;
  const key = hex + '|' + amount;
  let v = cache.get(key);
  if (v) return v;
  const c = parseHex(hex);
  v = toHex(c.map((x) => (amount >= 0 ? x + (255 - x) * amount : x * (1 + amount))));
  cache.set(key, v);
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
  t = Math.round(t * 200) / 200;
  const key = a + '|' + b + '|' + t;
  let v = cache.get(key);
  if (v) return v;
  const ca = parseHex(a), cb = parseHex(b);
  v = toHex(ca.map((x, i) => x + (cb[i] - x) * t));
  cache.set(key, v);
  return v;
}

/**
 * CSS rgba() string from a hex colour and alpha.
 * @param {string} hex
 * @param {number} alpha
 * @returns {string}
 */
export function rgba(hex, alpha) {
  alpha = Math.round(Math.max(0, Math.min(1, alpha)) * 255) / 255;
  const key = hex + '@' + alpha;
  let v = cache.get(key);
  if (v) return v;
  const [r, g, b] = parseHex(hex);
  v = 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  cache.set(key, v);
  return v;
}
