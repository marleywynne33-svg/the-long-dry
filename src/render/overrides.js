/**
 * Optional PNG art. data/render.json "spriteOverrides" maps a sprite ID to an image:
 *   "prop:water_tank:0:0": { "src": "art/tank.png", "anchor": [64, 120], "pxPerWorldPx": 2 }
 * anchor is the image pixel that sits on the sprite's anchor point (usually the base centre).
 * Images that fail to load are skipped with a console warning, and the code drawing is kept.
 */

/**
 * Load every override image.
 * @param {Object<string, {src:string, anchor:number[], pxPerWorldPx?:number}>} map
 * @param {(src: string) => Promise<CanvasImageSource>} loadImage
 * @returns {Promise<{id:string, img:CanvasImageSource, ax:number, ay:number, k:number}[]>}
 */
export async function loadSpriteOverrides(map, loadImage) {
  const entries = Object.entries(map || {}).filter(([id]) => !id.startsWith('_'));
  const out = await Promise.all(entries.map(async ([id, o]) => {
    try {
      const img = await loadImage(o.src);
      return { id, img, ax: o.anchor[0], ay: o.anchor[1], k: o.pxPerWorldPx || 1 };
    } catch (err) {
      console.warn('Sprite override for "' + id + '" could not be loaded from ' + o.src + '; using the drawn version.', err);
      return null;
    }
  }));
  return out.filter(Boolean);
}

/**
 * Browser image loader.
 * @param {string} src
 * @returns {Promise<HTMLImageElement>}
 */
export function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image failed: ' + src));
    img.src = src;
  });
}
