import { LH, type LevelDef } from './levels';

export interface Pal {
  bg: string;
  sky: string;
  dirt: number[][];
  top: number[];
  rock: number[];
  steel: number[];
  brick: number[][];
}

export const PALS: Pal[] = [
  { bg: '#000010', sky: '#001030', dirt: [[150, 92, 44], [128, 76, 36], [170, 110, 56], [108, 62, 30]], top: [60, 170, 60], rock: [130, 130, 140], steel: [130, 136, 150], brick: [[230, 200, 140], [200, 168, 110]] },
  { bg: '#080010', sky: '#200030', dirt: [[200, 80, 150], [170, 60, 130], [220, 110, 180], [140, 50, 110]], top: [250, 170, 230], rock: [120, 220, 240], steel: [140, 140, 160], brick: [[250, 240, 160], [220, 200, 120]] },
  { bg: '#000000', sky: '#101820', dirt: [[120, 120, 130], [100, 100, 112], [140, 140, 150], [86, 86, 98]], top: [170, 190, 120], rock: [200, 170, 90], steel: [150, 160, 180], brick: [[240, 150, 80], [210, 120, 60]] },
  { bg: '#100800', sky: '#302008', dirt: [[210, 170, 90], [190, 150, 76], [230, 190, 110], [170, 130, 64]], top: [240, 220, 140], rock: [150, 90, 60], steel: [120, 130, 150], brick: [[250, 250, 250], [210, 210, 220]] },
  { bg: '#000808', sky: '#002020', dirt: [[60, 140, 80], [44, 120, 64], [80, 160, 96], [36, 100, 56]], top: [170, 240, 120], rock: [110, 90, 70], steel: [150, 150, 170], brick: [[240, 210, 130], [210, 180, 100]] },
  { bg: '#080000', sky: '#200404', dirt: [[170, 60, 40], [140, 44, 30], [190, 84, 50], [120, 36, 24]], top: [250, 160, 60], rock: [70, 60, 60], steel: [160, 160, 176], brick: [[250, 230, 120], [230, 200, 90]] },
  { bg: '#000010', sky: '#081838', dirt: [[110, 150, 210], [90, 126, 190], [140, 180, 230], [76, 106, 170]], top: [230, 245, 255], rock: [60, 70, 120], steel: [150, 155, 175], brick: [[250, 200, 120], [220, 170, 90]] },
  { bg: '#050005', sky: '#180820', dirt: [[140, 100, 160], [116, 80, 136], [164, 124, 184], [96, 64, 116]], top: [120, 230, 160], rock: [220, 200, 120], steel: [140, 146, 166], brick: [[250, 220, 150], [220, 190, 120]] },
];

export function hash(x: number, y: number, s: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const rgba = (r: number, g: number, b: number): number =>
  ((255 << 24) | (clampB(b) << 16) | (clampB(g) << 8) | clampB(r)) >>> 0;
const clampB = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

export class Terrain {
  readonly w: number;
  readonly mask: Uint8Array;
  readonly cv: HTMLCanvasElement;
  readonly pal: Pal;
  dirty = true;
  private base: Uint32Array;
  private ctx: CanvasRenderingContext2D;
  private img: ImageData;
  private pix: Uint32Array;

  constructor(def: LevelDef, seed: number) {
    const w = (this.w = def.w);
    this.pal = PALS[def.pal % PALS.length];
    const m = (this.mask = new Uint8Array(w * LH));
    for (const [k, a, b, c, d, t] of def.shapes) {
      if (k === 'r') {
        for (let y = Math.max(0, b); y < Math.min(LH, b + d); y++)
          for (let x = Math.max(0, a); x < Math.min(w, a + c); x++) m[y * w + x] = t;
      } else {
        for (let y = Math.max(0, Math.floor(b - d)); y <= Math.min(LH - 1, Math.ceil(b + d)); y++)
          for (let x = Math.max(0, Math.floor(a - c)); x <= Math.min(w - 1, Math.ceil(a + c)); x++) {
            const dx = (x - a) / c, dy = (y - b) / d;
            if (dx * dx + dy * dy <= 1) m[y * w + x] = t;
          }
      }
    }
    this.base = new Uint32Array(w * LH);
    const p = this.pal;
    for (let y = 0; y < LH; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const t = m[i];
        if (t === 1) {
          const band = ((y + Math.floor(5 * Math.sin(x * 0.045 + seed) + 3 * Math.sin(x * 0.13))) >> 3) & 3;
          let [r, g, b] = p.dirt[band];
          const n = hash(x, y, seed);
          if (n < 0.12) { r -= 22; g -= 22; b -= 22; } else if (n > 0.9) { r += 18; g += 18; b += 18; }
          const rk = hash(x >> 2, y >> 2, seed + 7);
          if (rk < 0.05) {
            const sh = ((x & 3) === 0 || (y & 3) === 0) ? 30 : 0;
            [r, g, b] = [p.rock[0] + sh, p.rock[1] + sh, p.rock[2] + sh];
          }
          const above1 = y > 0 ? m[i - w] : 0;
          const above2 = y > 1 ? m[i - 2 * w] : 0;
          const above3 = y > 2 ? m[i - 3 * w] : 0;
          if (above1 === 0) [r, g, b] = [p.top[0] + 20, p.top[1] + 20, p.top[2] + 20];
          else if (above2 === 0) [r, g, b] = p.top;
          else if (above3 === 0 && n < 0.6) [r, g, b] = [p.top[0] - 40, p.top[1] - 40, p.top[2] - 40];
          this.base[i] = rgba(r, g, b);
        } else if (t === 2) {
          const lx = x % 16, ly = y % 8;
          let [r, g, b] = p.steel;
          const n = hash(x, y, seed + 3);
          if (n < 0.2) { r -= 8; g -= 8; b -= 8; }
          if (ly === 0 || lx === 0) { r += 50; g += 50; b += 50; }
          else if (ly === 7 || lx === 15) { r -= 50; g -= 50; b -= 50; }
          else if ((lx === 3 || lx === 12) && ly === 3) { r += 70; g += 70; b += 70; }
          else if ((lx === 3 || lx === 12) && ly === 4) { r -= 40; g -= 40; b -= 40; }
          this.base[i] = rgba(r, g, b);
        }
      }
    }
    this.cv = document.createElement('canvas');
    this.cv.width = w;
    this.cv.height = LH;
    this.ctx = this.cv.getContext('2d')!;
    this.img = this.ctx.createImageData(w, LH);
    this.pix = new Uint32Array(this.img.data.buffer);
    for (let i = 0; i < m.length; i++) if (m[i]) this.pix[i] = this.base[i];
  }

  private brickColor(x: number, y: number): number {
    const c = this.pal.brick[((x >> 2) + y) & 1];
    return rgba(c[0], c[1], c[2]);
  }

  solid(x: number, y: number): boolean {
    if (x < 0 || x >= this.w) return true;
    if (y < 0 || y >= LH) return false;
    return this.mask[y * this.w + x] !== 0;
  }

  steel(x: number, y: number): boolean {
    if (x < 0 || x >= this.w) return true;
    if (y < 0 || y >= LH) return false;
    return this.mask[y * this.w + x] === 2;
  }

  dirt(x: number, y: number): boolean {
    if (x < 0 || x >= this.w || y < 0 || y >= LH) return false;
    const v = this.mask[y * this.w + x];
    return v === 1 || v === 3;
  }

  clear(x: number, y: number): boolean {
    if (!this.dirt(x, y)) return false;
    const i = y * this.w + x;
    this.mask[i] = 0;
    this.pix[i] = 0;
    this.dirty = true;
    return true;
  }

  brick(x: number, y: number): void {
    if (x < 0 || x >= this.w || y < 0 || y >= LH) return;
    const i = y * this.w + x;
    if (this.mask[i] !== 0) return;
    this.mask[i] = 3;
    this.pix[i] = this.brickColor(x, y);
    this.dirty = true;
  }

  flush(): void {
    if (!this.dirty) return;
    this.ctx.putImageData(this.img, 0, 0);
    this.dirty = false;
  }

  encode(): string {
    const out: string[] = [];
    const m = this.mask;
    let v = m[0], n = 0;
    for (let i = 0; i < m.length; i++) {
      if (m[i] === v) n++;
      else { out.push(`${v}${n.toString(36)}`); v = m[i]; n = 1; }
    }
    out.push(`${v}${n.toString(36)}`);
    return out.join(',');
  }

  decode(s: string): void {
    const m = this.mask;
    let i = 0;
    for (const run of s.split(',')) {
      const v = Number(run[0]);
      const n = parseInt(run.slice(1), 36);
      for (let k = 0; k < n && i < m.length; k++) m[i++] = v;
    }
    for (let j = 0; j < m.length; j++) {
      const v = m[j];
      if (v === 0) this.pix[j] = 0;
      else if (v === 3) this.pix[j] = this.brickColor(j % this.w, (j / this.w) | 0);
      else this.pix[j] = this.base[j] || this.brickColor(j % this.w, (j / this.w) | 0);
    }
    this.dirty = true;
  }
}
