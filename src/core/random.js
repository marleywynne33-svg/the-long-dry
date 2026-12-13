/**
 * Seeded randomness.
 * - One generator (xoshiro128**) holds all gameplay randomness; its state can be saved and restored.
 * - Stateless hashes (hash2, hashFloat) give repeatable visual variation without touching that state.
 * Math.random is banned outside src/audio.
 */

/** @typedef {{ a: number, b: number, c: number, d: number }} Rng */

/**
 * Final avalanche step (murmur3-style) for a 32-bit value.
 * @param {number} h
 * @returns {number} unsigned 32-bit
 */
export function mix32(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Hash a string to an unsigned 32-bit integer (FNV-1a plus avalanche).
 * @param {string} str
 * @returns {number}
 */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return mix32(h);
}

/**
 * Turn a seed (number or text) into an unsigned 32-bit number.
 * @param {number|string} seed
 * @returns {number}
 */
export function seedToU32(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return mix32(seed >>> 0 ^ 0x5bd1e995);
  return hashString(String(seed));
}

/**
 * Create a generator from a seed.
 * @param {number|string} seed
 * @returns {Rng}
 */
export function createRng(seed) {
  let s = seedToU32(seed);
  const words = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    words[i] = (z ^ (z >>> 16)) >>> 0;
  }
  if ((words[0] | words[1] | words[2] | words[3]) === 0) words[0] = 1;
  return { a: words[0], b: words[1], c: words[2], d: words[3] };
}

function rotl(x, k) {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

/**
 * Next unsigned 32-bit value (xoshiro128**).
 * @param {Rng} r
 * @returns {number}
 */
export function nextU32(r) {
  const result = Math.imul(rotl(Math.imul(r.b, 5) >>> 0, 7), 9) >>> 0;
  const t = (r.b << 9) >>> 0;
  r.c = (r.c ^ r.a) >>> 0;
  r.d = (r.d ^ r.b) >>> 0;
  r.b = (r.b ^ r.c) >>> 0;
  r.a = (r.a ^ r.d) >>> 0;
  r.c = (r.c ^ t) >>> 0;
  r.d = rotl(r.d, 11);
  return result;
}

/**
 * Uniform float in [0, 1).
 * @param {Rng} r
 * @returns {number}
 */
export function nextFloat(r) {
  return nextU32(r) / 4294967296;
}

/**
 * Uniform float in [min, max).
 * @param {Rng} r
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function range(r, min, max) {
  return min + (max - min) * nextFloat(r);
}

/**
 * Uniform integer in [min, max] inclusive.
 * @param {Rng} r
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function int(r, min, max) {
  return min + Math.floor(nextFloat(r) * (max - min + 1));
}

/**
 * True with probability p.
 * @param {Rng} r
 * @param {number} p
 * @returns {boolean}
 */
export function chance(r, p) {
  return nextFloat(r) < p;
}

/**
 * Pick one element of a non-empty array.
 * @template T
 * @param {Rng} r
 * @param {T[]} arr
 * @returns {T}
 */
export function pick(r, arr) {
  return arr[Math.floor(nextFloat(r) * arr.length)];
}

/**
 * Copy of the generator state, for saving.
 * @param {Rng} r
 * @returns {number[]}
 */
export function getState(r) {
  return [r.a, r.b, r.c, r.d];
}

/**
 * Restore a state produced by getState.
 * @param {Rng} r
 * @param {number[]} s
 * @returns {void}
 */
export function setState(r, s) {
  if (!Array.isArray(s) || s.length !== 4) throw new Error('Random state must be four numbers.');
  r.a = s[0] >>> 0; r.b = s[1] >>> 0; r.c = s[2] >>> 0; r.d = s[3] >>> 0;
  if ((r.a | r.b | r.c | r.d) === 0) r.a = 1;
}

/**
 * Stateless hash of two integers and a seed. Use for visual variation only.
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @returns {number} unsigned 32-bit
 */
export function hash2(x, y, seed) {
  let h = mix32((seed >>> 0) ^ Math.imul(x | 0, 0x9e3779b1));
  h = mix32(h ^ Math.imul(y | 0, 0x85ebca77));
  return h;
}

/**
 * Stateless hash to a float in [0, 1).
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @returns {number}
 */
export function hashFloat(x, y, seed) {
  return hash2(x, y, seed) / 4294967296;
}

/**
 * Smooth 2D value noise in [0, 1), built on hash2. For terrain patchiness.
 * @param {number} x
 * @param {number} y
 * @param {number} seed
 * @returns {number}
 */
export function valueNoise(x, y, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hashFloat(x0, y0, seed), b = hashFloat(x0 + 1, y0, seed);
  const c = hashFloat(x0, y0 + 1, seed), d = hashFloat(x0 + 1, y0 + 1, seed);
  const top = a + (b - a) * sx, bottom = c + (d - c) * sx;
  return top + (bottom - top) * sy;
}
