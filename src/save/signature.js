/**
 * A fingerprint of the town's fixed layout (its doors, windows and buildings), so a save is never put on a different town. It is
 * worked out once, when the world is built, and kept (world.layoutSignature): what people build later adds doors and does not
 * change the fingerprint.
 */
import { checksum } from './encode.js';

/**
 * The layout fingerprint of a world.
 * @param {any} w
 * @returns {string}
 */
export function worldSignature(w) {
  if (w.layoutSignature) return w.layoutSignature;
  return checksum(JSON.stringify([w.doors.map((d) => [d.x, d.y, d.side, d.name, d.kind]), w.windows.map((x) => [x.x, x.y, x.side]), w.buildings.map((b) => [b.id, b.x, b.y, b.w, b.h])]));
}
