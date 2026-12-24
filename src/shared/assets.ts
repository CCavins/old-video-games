const cache = new Map<string, HTMLImageElement>();

/** Public art path, relative so GitHub Pages and local preview both resolve it. */
export function artUrl(path: string): string {
  return `${import.meta.env.BASE_URL}art/${path}`;
}

export function artImage(path: string): HTMLImageElement | null {
  let img = cache.get(path);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = artUrl(path);
    cache.set(path, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Draws a loaded sprite. Returns false while the image is still loading. */
export function drawSprite(
  g: CanvasRenderingContext2D,
  path: string,
  x: number,
  y: number,
  w: number,
  h: number,
  flip = false,
): boolean {
  const img = artImage(path);
  if (!img) return false;
  g.save();
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  g.drawImage(img, flip ? -w : 0, 0, w, h);
  g.restore();
  return true;
}
