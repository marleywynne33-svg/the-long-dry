/**
 * Need icons (reference 13): the shape says which need (a drop, a bowl, a moon, the sun, a pulse,
 * a clock, a bolt, a face), the colour and the dots say how bad (stage 1 to 4). Drawn in code into
 * a canvas and handed to the page as an image URL; cached per need and stage.
 */

export const STAGE_COLOURS = ['#cfc6a0', '#e2b93b', '#e0892e', '#d1432f'];
const INK = '#1f1c18';

/** The symbol for a need, drawn dark on the coloured disc (32 x 32 units). */
const SHAPES = {
  drop(g) { g.beginPath(); g.moveTo(16, 7); g.bezierCurveTo(19, 13, 22, 16, 22, 19.5); g.arc(16, 19.5, 6, 0, Math.PI); g.bezierCurveTo(10, 16, 13, 13, 16, 7); g.fill(); },
  bowl(g) {
    g.beginPath(); g.moveTo(8, 15); g.lineTo(24, 15); g.quadraticCurveTo(23.5, 23, 16, 23.5); g.quadraticCurveTo(8.5, 23, 8, 15); g.fill();
    g.fillRect(12, 8, 2.2, 6); g.fillRect(17.8, 8, 2.2, 6);
  },
  moon(g) { g.beginPath(); g.arc(16, 16, 8, 0.6, Math.PI * 2 - 0.6, false); g.arc(19.5, 13.5, 6.5, Math.PI * 2 - 1.05, 1.05, true); g.fill(); },
  sun(g) {
    g.beginPath(); g.arc(16, 16, 3.6, 0, Math.PI * 2); g.fill();
    g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.beginPath(); g.moveTo(16 + Math.cos(a) * 6, 16 + Math.sin(a) * 6); g.lineTo(16 + Math.cos(a) * 9.5, 16 + Math.sin(a) * 9.5); g.stroke(); }
  },
  pulse(g) { g.lineWidth = 2.2; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); g.moveTo(6, 16); g.lineTo(11, 16); g.lineTo(13.5, 10); g.lineTo(17, 23); g.lineTo(19.5, 13); g.lineTo(21, 16); g.lineTo(26, 16); g.stroke(); },
  clock(g) {
    g.lineWidth = 2.2; g.lineCap = 'round';
    g.beginPath(); g.arc(16, 16, 8, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(16, 11); g.lineTo(16, 16); g.lineTo(20, 18.5); g.stroke();
  },
  bolt(g) { g.beginPath(); g.moveTo(18, 6.5); g.lineTo(10.5, 17.5); g.lineTo(15.5, 17.5); g.lineTo(13.5, 25.5); g.lineTo(21.5, 13.5); g.lineTo(16.5, 13.5); g.closePath(); g.fill(); },
  face(g) {
    g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.arc(16, 16, 8, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(13, 14, 1.2, 0, Math.PI * 2); g.arc(19, 14, 1.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(12, 20.5); g.quadraticCurveTo(14, 18.8, 16, 20.5); g.quadraticCurveTo(18, 22.2, 20, 20.5); g.stroke();
  },
};

/**
 * Paint a need icon into a context whose units are 1/32 of the icon (disc, symbol and dots).
 * @param {CanvasRenderingContext2D} g
 * @param {string} shape drop | bowl | moon | sun | pulse | clock | bolt | face
 * @param {number} stage 1..4
 * @returns {void}
 */
export function paintNeedIcon(g, shape, stage) {
  const c = STAGE_COLOURS[Math.max(0, Math.min(3, stage - 1))];
  g.fillStyle = c;
  g.strokeStyle = '#2b2620';
  g.lineWidth = 1;
  g.beginPath(); g.arc(16, 15, 13, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = INK; g.strokeStyle = INK;
  g.save(); g.translate(0, -1); (SHAPES[shape] || SHAPES.face)(g); g.restore();
  // Dots under the disc: one per stage.
  g.fillStyle = '#ece4d0';
  for (let i = 0; i < stage; i++) { g.beginPath(); g.arc(16 - (stage - 1) * 2.2 + i * 4.4, 30.2, 1.3, 0, Math.PI * 2); g.fill(); }
}

const URLS = new Map();

/**
 * An image URL for a need icon at a stage (made once, then reused).
 * @param {string} shape
 * @param {number} stage
 * @returns {string}
 */
export function needIconURL(shape, stage) {
  const key = shape + stage;
  let u = URLS.get(key);
  if (!u && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    g.scale(2, 2);
    paintNeedIcon(g, shape, stage);
    u = c.toDataURL('image/png');
    URLS.set(key, u);
  }
  return u || '';
}
