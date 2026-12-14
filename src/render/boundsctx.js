/**
 * A stand-in 2D context that draws nothing but records how far a drawing reaches.
 * The sprite bank runs each sprite's draw function through it once to size the sprite's canvas.
 * Its methods mirror CanvasRenderingContext2D one for one (see the browser's documentation).
 */

const noop = () => {};
const fakeGradient = { addColorStop: noop };

/** @implements {Partial<CanvasRenderingContext2D>} */
export class BoundsContext {
  constructor() {
    this.m = [1, 0, 0, 1, 0, 0];
    this.stack = [];
    this.x0 = Infinity; this.y0 = Infinity; this.x1 = -Infinity; this.y1 = -Infinity;
    this.lineWidth = 1;
    this.maxLine = 1;
    this.fillStyle = '#000'; this.strokeStyle = '#000'; this.globalAlpha = 1;
    this.lineCap = 'butt'; this.lineJoin = 'miter'; this.font = ''; this.textAlign = 'left';
    this.globalCompositeOperation = 'source-over'; this.imageSmoothingEnabled = true;
  }

  _pt(x, y) {
    const [a, b, c, d, e, f] = this.m;
    const X = a * x + c * y + e, Y = b * x + d * y + f;
    if (X < this.x0) this.x0 = X;
    if (Y < this.y0) this.y0 = Y;
    if (X > this.x1) this.x1 = X;
    if (Y > this.y1) this.y1 = Y;
  }

  _lw() { const s = Math.hypot(this.m[0], this.m[1]); this.maxLine = Math.max(this.maxLine, this.lineWidth * s); }

  /** @returns {number[]} [x0, y0, x1, y1] including half the widest line, or zeros if nothing was drawn */
  bounds() {
    if (this.x0 === Infinity) return [0, 0, 0, 0];
    const p = this.maxLine / 2 + 1;
    return [this.x0 - p, this.y0 - p, this.x1 + p, this.y1 + p];
  }

  save() { this.stack.push([...this.m, this.lineWidth]); }
  restore() { const s = this.stack.pop(); if (s) { this.m = s.slice(0, 6); this.lineWidth = s[6]; } }
  setTransform(a, b, c, d, e, f) { this.m = [a, b, c, d, e, f]; }
  resetTransform() { this.m = [1, 0, 0, 1, 0, 0]; }
  transform(a, b, c, d, e, f) {
    const [A, B, C, D, E, F] = this.m;
    this.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.transform(c, s, -s, c, 0, 0); }
  beginPath() {}
  closePath() {}
  moveTo(x, y) { this._pt(x, y); }
  lineTo(x, y) { this._pt(x, y); }
  quadraticCurveTo(cx, cy, x, y) { this._pt(cx, cy); this._pt(x, y); }
  bezierCurveTo(a, b, c, d, x, y) { this._pt(a, b); this._pt(c, d); this._pt(x, y); }
  arcTo(x1, y1, x2, y2) { this._pt(x1, y1); this._pt(x2, y2); }
  arc(x, y, r) { this._pt(x - r, y - r); this._pt(x + r, y + r); }
  ellipse(x, y, rx, ry, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const hx = Math.hypot(rx * c, ry * s), hy = Math.hypot(rx * s, ry * c);
    this._pt(x - hx, y - hy); this._pt(x + hx, y + hy);
  }
  rect(x, y, w, h) { this._pt(x, y); this._pt(x + w, y + h); }
  fillRect(x, y, w, h) { this.rect(x, y, w, h); }
  strokeRect(x, y, w, h) { this._lw(); this.rect(x, y, w, h); }
  fill() {}
  stroke() { this._lw(); }
  clip() {}
  setLineDash() {}
  drawImage(img, x, y, w, h) { this.rect(x, y, w ?? img.width, h ?? img.height); }
  fillText(t, x, y) { this._pt(x, y); }
  createLinearGradient() { return fakeGradient; }
  createRadialGradient() { return fakeGradient; }
  createPattern() { return null; }
  measureText(t) { return { width: String(t).length * 6 }; }
}
