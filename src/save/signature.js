/**
 * A fingerprint of the town's fixed layout (its doors, windows and buildings), so a save is never put on a different town. It is
 * worked out once, when the world is built, and kept (world.layoutSignature): what people build later adds doors and does not
 * change the fingerprint.
 * Milestone 6B: the fingerprint has two parts. The ground-floor part is worked out exactly as before (ground-floor doors and
 * windows, and the buildings), so a 0.6.0 save still matches it; the upper-floor part (upstairs doors, windows and the stairs) is new.
 */
import { checksum } from './encode.js';

/**
 * The ground-floor fingerprint of a world (the one 0.6.0 and earlier saves carry).
 * @param {any} w
 * @returns {string}
 */
export function worldSignature(w) {
  if (w.layoutSignature) return w.layoutSignature;
  const doors = w.doors.filter((d) => !d.z), windows = w.windows.filter((x) => !x.z);
  return checksum(JSON.stringify([doors.map((d) => [d.x, d.y, d.side, d.name, d.kind]), windows.map((x) => [x.x, x.y, x.side]), w.buildings.map((b) => [b.id, b.x, b.y, b.w, b.h])]));
}

/**
 * The upper-floor fingerprint of a world: its upstairs doors and windows, and where every flight of stairs is.
 * @param {any} w
 * @returns {string}
 */
export function upperSignature(w) {
  if (w.layoutUpper) return w.layoutUpper;
  const doors = w.doors.filter((d) => d.z === 1), windows = w.windows.filter((x) => x.z === 1);
  return checksum(JSON.stringify([doors.map((d) => [d.x, d.y, d.side, d.name, d.kind]), windows.map((x) => [x.x, x.y, x.side]), (w.stairs || []).map((s) => [s.tiles[0], s.rise, s.building])]));
}
