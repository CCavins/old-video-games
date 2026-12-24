export const PIXEL_FONT = '"Press Start 2P", monospace';
export const TERM_FONT = '"VT323", monospace';

export interface TextOpts {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  font?: 'pixel' | 'term';
  shadow?: string;
}

/** Draws text. `pixel` (default) is an 8px-grid font; use sizes 8, 16, 24. `term` is a tall terminal font. */
export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, o: TextOpts = {}): void {
  const size = o.size ?? 8;
  g.font = `${size}px ${o.font === 'term' ? TERM_FONT : PIXEL_FONT}`;
  g.textAlign = o.align ?? 'left';
  g.textBaseline = o.baseline ?? 'top';
  if (o.shadow) {
    g.fillStyle = o.shadow;
    g.fillText(s, Math.round(x) + 1, Math.round(y) + 1);
  }
  g.fillStyle = o.color ?? '#fff';
  g.fillText(s, Math.round(x), Math.round(y));
}

export function rect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function clear(g: CanvasRenderingContext2D, color = '#000'): void {
  g.fillStyle = color;
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
}

/** Classic raised (or sunken) bevel panel. */
export function bevel(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  face = '#c0c0c0', light = '#ffffff', dark = '#808080', sunken = false,
): void {
  rect(g, x, y, w, h, face);
  rect(g, x, y, w, 1, sunken ? dark : light);
  rect(g, x, y, 1, h, sunken ? dark : light);
  rect(g, x, y + h - 1, w, 1, sunken ? light : dark);
  rect(g, x + w - 1, y, 1, h, sunken ? light : dark);
}

export function strokeRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  rect(g, x, y, w, 1, color);
  rect(g, x, y + h - 1, w, 1, color);
  rect(g, x, y, 1, h, color);
  rect(g, x + w - 1, y, 1, h, color);
}

export function circle(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

export function inRect(px: number, py: number, x: number, y: number, w: number, h: number): boolean {
  return px >= x && py >= y && px < x + w && py < y + h;
}
