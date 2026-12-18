/**
 * URL parameters that make any situation reproducible:
 * ?seed=<text>      fixes all randomness
 * ?debug=1          opens the debug panel and overlays
 * ?scenario=<id>    skips the menu and loads a situation from data/scenarios.json
 * ?mute=1           starts with sound muted (automated screenshots)
 * ?zombies=<n>      overrides how many zombies a new game starts with (0-400)
 * ?placeholders=<n> render stress test: n walking figures that are only drawn (0-400)
 * ?loot=<level>     plentiful, normal or scarce loot until the settings screen exists (only present when given)
 * ?load=<1-3>       load that save slot instead of showing the menu (for tests; Continue and Load game do the same)
 * ?map=<id>        which map to play on (data/maps): `homestead` is the old one-house test map (only present when given)
 * ?infection=<on|low|off> how likely the two infections are: low is a quarter, off none (only present when given)
 * ?power=<day> ?water=<day> the day the mains power or water fails, at its seeded hour (08:00 to 20:00): 1 is the first day, 0 is already off at the start; a new game only (only present when given)
 */

/**
 * @typedef {Object} Params
 * @property {string|null} seed
 * @property {boolean} debug
 * @property {string|null} scenario
 * @property {boolean} mute
 * @property {number|null} zombies
 * @property {number} placeholders
 * @property {string} [loot]
 * @property {string} [infection]
 * @property {string} [map]
 * @property {number} [load]
 * @property {number} [power]
 * @property {number} [water]
 */

/**
 * A whole number from 0 to 400, or null if missing or not a number.
 * @param {string|null} v
 * @returns {number|null}
 */
function count(v) {
  if (v === null || v.trim() === '') return null;
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(400, n)) : null;
}

/**
 * Parse a query string such as "?seed=abc&debug=1".
 * @param {string} search
 * @returns {Params}
 */
export function parseParams(search) {
  const p = new URLSearchParams(search || '');
  const clean = (v) => (v === null ? null : v.trim().slice(0, 64) || null);
  const loot = clean(p.get('loot'));
  const inf = clean(p.get('infection'));
  const map = clean(p.get('map'));
  const load = Number(p.get('load'));
  const day = (k) => { const v = p.get(k); const n = v === null || v.trim() === '' ? NaN : Number(v); return Number.isInteger(n) && n >= 0 && n <= 999 ? n : null; };
  const power = day('power'), water = day('water');
  return {
    ...(loot && ['plentiful', 'normal', 'scarce'].includes(loot.toLowerCase()) ? { loot: loot.toLowerCase() } : {}),
    ...(inf && ['on', 'low', 'off'].includes(inf.toLowerCase()) ? { infection: inf.toLowerCase() } : {}),
    ...(map && /^[A-Za-z0-9_-]+$/.test(map) ? { map } : {}),
    ...(Number.isInteger(load) && load >= 1 && load <= 3 ? { load } : {}),
    ...(power !== null ? { power } : {}),
    ...(water !== null ? { water } : {}),
    seed: clean(p.get('seed')),
    debug: p.get('debug') === '1' || p.get('debug') === 'true',
    scenario: clean(p.get('scenario')),
    mute: p.get('mute') === '1',
    zombies: count(p.get('zombies')),
    placeholders: count(p.get('placeholders')) || 0,
  };
}
