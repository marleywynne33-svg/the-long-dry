/**
 * URL parameters that make any situation reproducible:
 * ?seed=<text>      fixes all randomness
 * ?debug=1          opens the debug panel and overlays
 * ?scenario=<id>    skips the menu and loads a situation from data/scenarios.json
 * ?mute=1           starts with sound muted (automated screenshots)
 */

/**
 * @typedef {Object} Params
 * @property {string|null} seed
 * @property {boolean} debug
 * @property {string|null} scenario
 * @property {boolean} mute
 */

/**
 * Parse a query string such as "?seed=abc&debug=1".
 * @param {string} search
 * @returns {Params}
 */
export function parseParams(search) {
  const p = new URLSearchParams(search || '');
  const clean = (v) => (v === null ? null : v.trim().slice(0, 64) || null);
  return {
    seed: clean(p.get('seed')),
    debug: p.get('debug') === '1' || p.get('debug') === 'true',
    scenario: clean(p.get('scenario')),
    mute: p.get('mute') === '1',
  };
}
