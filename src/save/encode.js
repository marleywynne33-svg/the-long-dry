/**
 * Plain data in and out of JSON without losing anything (Milestone 5, saving). JSON.stringify turns
 * NaN and Infinity into null and drops undefined without a word, which would quietly corrupt a save.
 * These functions keep them (as tagged values), carry Maps and typed arrays, and refuse anything
 * they cannot keep (functions, class instances) with an error naming where it was.
 */

const TYPED = { Uint8Array, Int8Array, Uint16Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array };

/** Bytes to base64 text. */
function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Base64 text to bytes. */
function fromB64(text) {
  const s = atob(text), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/**
 * Turn a value into something JSON.stringify keeps exactly.
 * @param {any} v
 * @param {string} [path] where we are, for the error message
 * @returns {any}
 */
export function encode(v, path = 'state') {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : { $: Number.isNaN(v) ? 'NaN' : v > 0 ? 'Infinity' : '-Infinity' };
  if (v === undefined) return { $: 'undefined' };
  if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') throw new Error('Cannot save a ' + typeof v + ' at ' + path);
  if (Array.isArray(v)) return v.map((x, i) => encode(x, path + '[' + i + ']'));
  if (v instanceof Map) return { $map: [...v].map(([k, x]) => [k, encode(x, path + '[' + String(k) + ']')]) };
  if (ArrayBuffer.isView(v)) {
    const name = v.constructor.name;
    if (!TYPED[name]) throw new Error('Cannot save a ' + name + ' at ' + path);
    return { $ta: name, b64: toB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
  }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) throw new Error('Cannot save a ' + (v.constructor ? v.constructor.name : 'object') + ' at ' + path);
  const out = {};
  for (const k of Object.keys(v)) {
    if (k[0] === '$') throw new Error('A key starting with $ cannot be saved: ' + path + '.' + k);
    if (v[k] === undefined) continue;
    out[k] = encode(v[k], path + '.' + k);
  }
  return out;
}

/**
 * The reverse of encode.
 * @param {any} v
 * @returns {any}
 */
export function decode(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(decode);
  if (typeof v.$ === 'string') return v.$ === 'NaN' ? NaN : v.$ === 'Infinity' ? Infinity : v.$ === '-Infinity' ? -Infinity : undefined;
  if (v.$map) return new Map(v.$map.map(([k, x]) => [k, decode(x)]));
  if (v.$ta) {
    const T = TYPED[v.$ta];
    if (!T) throw new Error('Unknown array type ' + v.$ta);
    const bytes = fromB64(v.b64);
    return new T(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  }
  const out = {};
  for (const k of Object.keys(v)) out[k] = decode(v[k]);
  return out;
}

/**
 * A fast 53-bit checksum of text (not for security: it tells a damaged save from a whole one).
 * @param {string} text
 * @returns {string} 14 hex digits
 */
export function checksum(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}
