/**
 * Item icons by sprite ID ("icon:tinned_beans"). Each is drawn in code (iconfood, icongear,
 * iconwear) into a small canvas the first time it is needed, at the size asked for; a PNG listed in
 * data/render.json "spriteOverrides" under the same ID replaces the drawing (as for every sprite).
 * Variants show state: an opened tin, a part-empty bottle.
 */
import { createKit } from './iconkit.js';
import { FOOD_ICONS } from './iconfood.js';
import { GEAR_ICONS } from './icongear.js';
import { WEAR_ICONS, unknownIcon } from './iconwear.js';
import { makeCanvas } from './sprites.js';

/** @type {Object<string, (k:any, v:any) => void>} */
export const ICONS = { ...FOOD_ICONS, ...GEAR_ICONS, ...WEAR_ICONS };

/**
 * True when an item id has its own drawing.
 * @param {string} id
 * @returns {boolean}
 */
export function hasIcon(id) {
  return Object.prototype.hasOwnProperty.call(ICONS, id);
}

/**
 * Paint an icon into a context whose units are already 1/32 of the icon.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} id item id
 * @param {{open?:boolean, level?:number}} [variant]
 * @returns {void}
 */
export function paintIcon(ctx, id, variant) {
  const k = createKit(ctx);
  const v = { open: false, level: 1, ...(variant || {}) };
  (ICONS[id] || unknownIcon)(k, v);
}

/**
 * The variant an instance shows: opened tins, and bottles by how full they are (in thirds).
 * @param {any} def item definition
 * @param {any} it instance
 * @returns {{open:boolean, level:number, key:string}}
 */
export function iconVariant(def, it) {
  const open = !!(it && it.open);
  let level = 1;
  if (it && def.category === 'drink' && def.uses > 1) level = Math.ceil((3 * Math.max(0, it.uses)) / def.uses) / 3;
  return { open, level, key: (open ? 'o' : '') + (level < 1 ? 'l' + Math.round(level * 3) : '') };
}

export class IconBank {
  /**
   * @param {Object<string, {src:string}>} [overrides] data/render.json spriteOverrides
   */
  constructor(overrides) {
    /** @type {Map<string, any>} */
    this.canvases = new Map();
    /** @type {Map<string, string>} */
    this.urls = new Map();
    this.overrides = overrides || {};
  }

  /**
   * A canvas of the icon at px x px (cached).
   * @param {string} id item id
   * @param {number} px
   * @param {any} [variant] from iconVariant
   * @returns {any}
   */
  canvas(id, px, variant) {
    const key = id + ':' + px + ':' + (variant ? variant.key : '');
    let c = this.canvases.get(key);
    if (!c) {
      c = makeCanvas(px, px);
      const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
      g.setTransform(px / 32, 0, 0, px / 32, 0, 0);
      paintIcon(g, id, variant);
      this.canvases.set(key, c);
    }
    return c;
  }

  /**
   * An image URL for the DOM (a PNG override if there is one, otherwise the drawing).
   * @param {string} id item id
   * @param {any} [variant]
   * @returns {string}
   */
  url(id, variant) {
    const o = this.overrides['icon:' + id];
    if (o && o.src) return o.src;
    const key = id + ':' + (variant ? variant.key : '');
    let u = this.urls.get(key);
    if (!u) {
      // Image URLs need a page canvas (an offscreen one cannot give a data URL).
      if (typeof document === 'undefined') return '';
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
      g.setTransform(2, 0, 0, 2, 0, 0);
      paintIcon(g, id, variant);
      u = c.toDataURL('image/png');
      this.urls.set(key, u);
    }
    return u;
  }

  /**
   * Draw an icon into a context at (x, y) top-left, size in that context's units.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} id
   * @param {number} x
   * @param {number} y
   * @param {number} size
   * @param {number} devicePx how many device pixels the size covers (picks the cached resolution)
   * @param {any} [variant]
   * @returns {void}
   */
  draw(ctx, id, x, y, size, devicePx, variant) {
    const px = Math.min(128, Math.max(16, Math.ceil(devicePx / 16) * 16));
    ctx.drawImage(this.canvas(id, px, variant), x, y, size, size);
  }
}
