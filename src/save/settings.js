/**
 * Player settings, kept in localStorage. Unknown or broken values fall back to defaults,
 * so a damaged or old settings entry can never stop the game from starting.
 * (Game saves arrive in Milestone 5 and will use IndexedDB.)
 */

const KEY = 'thelongdry.settings.v1';

/**
 * Default settings.
 * @returns {any}
 */
export function defaultSettings() {
  return {
    volume: { master: 0.8, effects: 0.9, ambience: 0.55, interface: 0.6, menu: 0.5 },
    muted: false,
    uiScale: 1,
    maxPixelRatio: 2,
    showFps: false,
    screenShake: true,
    heatShimmer: true,
    windows: {},
  };
}

function clamp(v, lo, hi, d) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
}

/**
 * Merge stored values over the defaults, checking every field.
 * @param {any} raw
 * @returns {any}
 */
export function sanitiseSettings(raw) {
  const d = defaultSettings();
  if (!raw || typeof raw !== 'object') return d;
  const out = d;
  for (const k of Object.keys(d.volume)) out.volume[k] = clamp(raw.volume && raw.volume[k], 0, 1, d.volume[k]);
  out.muted = typeof raw.muted === 'boolean' ? raw.muted : d.muted;
  out.uiScale = clamp(raw.uiScale, 0.8, 1.5, d.uiScale);
  out.maxPixelRatio = clamp(raw.maxPixelRatio, 1, 3, d.maxPixelRatio);
  out.showFps = typeof raw.showFps === 'boolean' ? raw.showFps : d.showFps;
  out.screenShake = typeof raw.screenShake === 'boolean' ? raw.screenShake : d.screenShake;
  out.heatShimmer = typeof raw.heatShimmer === 'boolean' ? raw.heatShimmer : d.heatShimmer;
  if (raw.windows && typeof raw.windows === 'object') {
    for (const [id, pos] of Object.entries(raw.windows)) {
      if (pos && typeof pos === 'object') out.windows[id] = { x: clamp(pos.x, 0, 10000, 40), y: clamp(pos.y, 0, 10000, 40) };
    }
  }
  return out;
}

/**
 * Read settings (never throws).
 * @param {Storage|null} [store]
 * @returns {any}
 */
export function loadSettings(store = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const text = store ? store.getItem(KEY) : null;
    return sanitiseSettings(text ? JSON.parse(text) : null);
  } catch {
    return defaultSettings();
  }
}

/**
 * Write settings. Returns false if the browser refused (private mode, storage full).
 * @param {any} s
 * @param {Storage|null} [store]
 * @returns {boolean}
 */
export function saveSettings(s, store = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    if (!store) return false;
    store.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
