import { rect, strokeRect } from '../../shared/draw';

/** Card encoding: id 0..51 (suit * 13 + rank - 1), plus UP bit when face up. Plain numbers keep saves tiny. */
export type Card = number;
export const CW = 71;
export const CH = 96;
export const UP = 64;

export const idOf = (c: Card): number => c & 63;
export const rankOf = (c: Card): number => (idOf(c) % 13) + 1;
export const suitOf = (c: Card): number => Math.floor(idOf(c) / 13);
export const isUp = (c: Card): boolean => (c & UP) !== 0;
export const isRed = (c: Card): boolean => suitOf(c) === 1 || suitOf(c) === 2;
export const faceUp = (c: Card): Card => c | UP;
export const faceDown = (c: Card): Card => c & 63;
export const newDeck = (): Card[] => Array.from({ length: 52 }, (_, i) => i);

export const FELT = '#008000';
const RED = '#d00000';
const BLACK = '#000000';
const GOLD = '#f0c000';
const BLUE = '#0000a8';
const DRED = '#b00000';
const SKIN = '#f8c890';
const HAIR = '#a05000';
const GREY = '#a8a8a8';
const WHITE = '#ffffff';

type Bitmap = readonly string[];

const BIG: Bitmap[] = [
  [ // spade
    '.....X.....',
    '....XXX....',
    '...XXXXX...',
    '..XXXXXXX..',
    '.XXXXXXXXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XXX.X.XXX.',
    '.....X.....',
    '....XXX....',
    '...XXXXX...',
  ],
  [ // heart
    '.XXX...XXX.',
    'XXXXX.XXXXX',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '...XXXXX...',
    '....XXX....',
    '.....X.....',
    '...........',
  ],
  [ // diamond
    '.....X.....',
    '....XXX....',
    '....XXX....',
    '...XXXXX...',
    '..XXXXXXX..',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '...XXXXX...',
    '....XXX....',
    '....XXX....',
    '.....X.....',
  ],
  [ // club
    '....XXX....',
    '...XXXXX...',
    '...XXXXX...',
    '....XXX....',
    '.XX.XXX.XX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XX..X..XX.',
    '.....X.....',
    '....XXX....',
    '...XXXXX...',
  ],
];

export const SMALL: Bitmap[] = [
  ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', 'XXXXXXX', '.X.X.X.', '..XXX..'],
  ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...', '.......'],
  ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  ['..XXX..', '..XXX..', 'XXXXXXX', 'XXXXXXX', 'XX.X.XX', '...X...', '..XXX..'],
];

export const GLYPHS: Record<string, Bitmap> = {
  A: ['.XXX.', 'X...X', 'X...X', 'XXXXX', 'X...X', 'X...X', 'X...X'],
  '2': ['.XXX.', 'X...X', '....X', '...X.', '..X..', '.X...', 'XXXXX'],
  '3': ['XXXXX', '...X.', '..X..', '...X.', '....X', 'X...X', '.XXX.'],
  '4': ['...X.', '..XX.', '.X.X.', 'X..X.', 'XXXXX', '...X.', '...X.'],
  '5': ['XXXXX', 'X....', 'XXXX.', '....X', '....X', 'X...X', '.XXX.'],
  '6': ['..XX.', '.X...', 'X....', 'XXXX.', 'X...X', 'X...X', '.XXX.'],
  '7': ['XXXXX', '....X', '...X.', '..X..', '.X...', '.X...', '.X...'],
  '8': ['.XXX.', 'X...X', 'X...X', '.XXX.', 'X...X', 'X...X', '.XXX.'],
  '9': ['.XXX.', 'X...X', 'X...X', '.XXXX', '....X', '...X.', '.XX..'],
  '0': ['.XXX.', 'X...X', 'X..XX', 'X.X.X', 'XX..X', 'X...X', '.XXX.'],
  '1': ['..X..', '.XX..', '..X..', '..X..', '..X..', '..X..', '.XXX.'],
  J: ['..XXX', '...X.', '...X.', '...X.', '...X.', 'X..X.', '.XX..'],
  Q: ['.XXX.', 'X...X', 'X...X', 'X...X', 'X.X.X', 'X..X.', '.XX.X'],
  K: ['X...X', 'X..X.', 'X.X..', 'XX...', 'X.X..', 'X..X.', 'X...X'],
};

const RANK_CH = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** Draws a bitmap with horizontal run merging. flipV mirrors it vertically. */
export function blit(g: CanvasRenderingContext2D, bm: Bitmap, x: number, y: number, color: string, scale = 1, flipV = false): void {
  g.fillStyle = color;
  const h = bm.length;
  for (let r = 0; r < h; r++) {
    const row = bm[flipV ? h - 1 - r : r];
    let start = -1;
    for (let c = 0; c <= row.length; c++) {
      const on = row[c] === 'X';
      if (on && start < 0) start = c;
      if (!on && start >= 0) {
        g.fillRect(x + start * scale, y + r * scale, (c - start) * scale, scale);
        start = -1;
      }
    }
  }
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function cardShape(g: CanvasRenderingContext2D, fill: string): void {
  rect(g, 1, 1, CW - 2, CH - 2, fill);
  rect(g, 2, 0, CW - 4, 1, BLACK);
  rect(g, 2, CH - 1, CW - 4, 1, BLACK);
  rect(g, 0, 2, 1, CH - 4, BLACK);
  rect(g, CW - 1, 2, 1, CH - 4, BLACK);
  rect(g, 1, 1, 1, 1, BLACK);
  rect(g, CW - 2, 1, 1, 1, BLACK);
  rect(g, 1, CH - 2, 1, 1, BLACK);
  rect(g, CW - 2, CH - 2, 1, 1, BLACK);
}

function drawIndex(g: CanvasRenderingContext2D, rank: number, suit: number, color: string): void {
  if (rank === 10) {
    blit(g, GLYPHS['1'], 1, 5, color, 2);
    blit(g, GLYPHS['0'], 9, 5, color, 2);
    blit(g, SMALL[suit], 6, 22, color);
  } else {
    blit(g, GLYPHS[RANK_CH[rank]], 3, 5, color, 2);
    blit(g, SMALL[suit], 4, 22, color);
  }
}

const PIPS: Record<number, [number, number][]> = {
  2: [[1, 0], [1, 1]],
  3: [[1, 0], [1, 0.5], [1, 1]],
  4: [[0, 0], [2, 0], [0, 1], [2, 1]],
  5: [[0, 0], [2, 0], [0, 1], [2, 1], [1, 0.5]],
  6: [[0, 0], [2, 0], [0, 0.5], [2, 0.5], [0, 1], [2, 1]],
  7: [[0, 0], [2, 0], [0, 0.5], [2, 0.5], [0, 1], [2, 1], [1, 0.25]],
  8: [[0, 0], [2, 0], [0, 0.5], [2, 0.5], [0, 1], [2, 1], [1, 0.25], [1, 0.75]],
  9: [[0, 0], [0, 1 / 3], [0, 2 / 3], [0, 1], [2, 0], [2, 1 / 3], [2, 2 / 3], [2, 1], [1, 0.5]],
  10: [[0, 0], [0, 1 / 3], [0, 2 / 3], [0, 1], [2, 0], [2, 1 / 3], [2, 2 / 3], [2, 1], [1, 1 / 6], [1, 5 / 6]],
};
const PIP_X = [24, 35, 46];

function courtHalf(g: CanvasRenderingContext2D, rank: number, suit: number): void {
  const red = suit === 1 || suit === 2;
  const main = red ? DRED : BLUE;
  const alt = red ? BLUE : DRED;
  blit(g, SMALL[suit], 2, 2, red ? RED : BLACK);
  // robe
  for (let y = 21; y < 40; y++) {
    const hw = 7 + Math.floor((y - 21) * 0.6);
    rect(g, 20 - hw, y, hw * 2 + 1, 1, main);
  }
  for (let y = 27; y < 40; y += 6) {
    const hw = 7 + Math.floor((y - 21) * 0.6);
    rect(g, 20 - hw, y, hw * 2 + 1, 1, GOLD);
    for (let x = 20 - hw + 2; x < 20 + hw; x += 4) rect(g, x, y + 2, 2, 2, alt);
  }
  rect(g, 19, 22, 3, 18, GOLD);
  rect(g, 20, 24, 1, 1, alt);
  rect(g, 20, 30, 1, 1, alt);
  rect(g, 20, 36, 1, 1, alt);
  rect(g, 14, 20, 13, 2, WHITE);
  rect(g, 14, 22, 13, 1, BLACK);
  // face
  rect(g, 15, 10, 11, 10, SKIN);
  rect(g, 14, 10, 1, 10, BLACK);
  rect(g, 26, 10, 1, 10, BLACK);
  rect(g, 17, 13, 2, 1, BLACK);
  rect(g, 22, 13, 2, 1, BLACK);
  rect(g, 20, 14, 1, 3, '#c07040');
  if (rank === 13) {
    rect(g, 15, 17, 11, 4, '#e8e8e8');
    rect(g, 16, 21, 9, 1, '#e8e8e8');
    rect(g, 19, 18, 3, 1, RED);
    rect(g, 14, 6, 13, 4, GOLD);
    rect(g, 14, 3, 2, 3, GOLD);
    rect(g, 19, 2, 3, 4, GOLD);
    rect(g, 25, 3, 2, 3, GOLD);
    rect(g, 14, 9, 13, 1, '#a07000');
    rect(g, 17, 7, 1, 1, RED);
    rect(g, 20, 7, 1, 1, alt);
    rect(g, 23, 7, 1, 1, RED);
    // sword
    rect(g, 32, 5, 2, 25, GREY);
    rect(g, 33, 5, 1, 25, WHITE);
    rect(g, 29, 28, 8, 2, GOLD);
    rect(g, 32, 30, 2, 5, HAIR);
    rect(g, 31, 35, 4, 2, GOLD);
  } else if (rank === 12) {
    rect(g, 12, 8, 3, 15, HAIR);
    rect(g, 26, 8, 3, 15, HAIR);
    rect(g, 14, 7, 13, 3, HAIR);
    rect(g, 15, 5, 11, 2, GOLD);
    rect(g, 17, 3, 1, 2, GOLD);
    rect(g, 20, 2, 1, 3, GOLD);
    rect(g, 23, 3, 1, 2, GOLD);
    rect(g, 20, 5, 1, 1, RED);
    rect(g, 19, 18, 3, 1, RED);
    // flower
    rect(g, 7, 21, 1, 14, '#008000');
    rect(g, 8, 27, 3, 1, '#008000');
    rect(g, 5, 16, 5, 5, RED);
    rect(g, 6, 15, 3, 7, RED);
    rect(g, 7, 18, 1, 1, GOLD);
  } else {
    rect(g, 14, 10, 2, 5, HAIR);
    rect(g, 25, 10, 2, 5, HAIR);
    rect(g, 13, 6, 15, 4, alt);
    rect(g, 12, 9, 17, 1, BLACK);
    rect(g, 26, 1, 2, 6, GOLD);
    rect(g, 28, 0, 2, 3, GOLD);
    rect(g, 18, 17, 5, 1, HAIR);
    rect(g, 19, 18, 3, 1, RED);
    // halberd
    rect(g, 6, 6, 2, 32, HAIR);
    rect(g, 3, 3, 8, 2, GREY);
    rect(g, 4, 5, 6, 2, GREY);
    rect(g, 6, 1, 2, 2, GREY);
  }
}

const faceCache = new Map<number, HTMLCanvasElement>();
let backCanvas: HTMLCanvasElement | null = null;

function faceImage(id: number): HTMLCanvasElement {
  let cv = faceCache.get(id);
  if (cv) return cv;
  const [c, g] = makeCanvas(CW, CH);
  const rank = (id % 13) + 1;
  const suit = Math.floor(id / 13);
  const color = suit === 1 || suit === 2 ? RED : BLACK;
  cardShape(g, WHITE);
  drawIndex(g, rank, suit, color);
  g.save();
  g.translate(CW, CH);
  g.rotate(Math.PI);
  drawIndex(g, rank, suit, color);
  g.restore();
  if (rank === 1) {
    blit(g, BIG[suit], 19, 32, color, 3);
    if (suit === 0) {
      strokeRect(g, 14, 27, 43, 43, BLACK);
      strokeRect(g, 16, 29, 39, 39, GOLD);
    }
  } else if (rank <= 10) {
    for (const [col, f] of PIPS[rank]) {
      const cx = PIP_X[col];
      const cy = Math.round(19 + f * 58);
      blit(g, BIG[suit], cx - 5, cy - 5, color, 1, f > 0.5);
    }
  } else {
    const fx = 15, fy = 8, fw = 41, fh = 80;
    g.save();
    g.translate(fx, fy);
    courtHalf(g, rank, suit);
    g.restore();
    g.save();
    g.translate(fx + fw, fy + fh);
    g.rotate(Math.PI);
    courtHalf(g, rank, suit);
    g.restore();
    rect(g, fx, fy + 40, fw, 1, BLACK);
    strokeRect(g, fx, fy, fw, fh, color === RED ? RED : BLUE);
  }
  faceCache.set(id, c);
  cv = c;
  return cv;
}

function backImage(): HTMLCanvasElement {
  if (backCanvas) return backCanvas;
  const [c, g] = makeCanvas(CW, CH);
  cardShape(g, WHITE);
  rect(g, 4, 4, CW - 8, CH - 8, '#1030a0');
  for (let y = 4; y < CH - 4; y++) {
    for (let x = 4; x < CW - 4; x++) {
      const u = x - 4, v = y - 4;
      const a = (u + v) % 8, b = (u - v + 800) % 8;
      if (a === 0 || b === 0) rect(g, x, y, 1, 1, '#5078e8');
      else if (a === 4 && b === 4) rect(g, x, y, 1, 1, GOLD);
    }
  }
  strokeRect(g, 4, 4, CW - 8, CH - 8, '#000050');
  strokeRect(g, 26, 38, 19, 20, GOLD);
  rect(g, 27, 39, 17, 18, '#1030a0');
  blit(g, SMALL[0], 32, 41, WHITE);
  blit(g, SMALL[1], 32, 48, '#ff6060');
  backCanvas = c;
  return c;
}

export function drawCard(g: CanvasRenderingContext2D, c: Card, x: number, y: number): void {
  g.drawImage(isUp(c) ? faceImage(idOf(c)) : backImage(), Math.round(x), Math.round(y));
}

export type SlotKind = 'plain' | 'found' | 'recycle' | 'none' | 'free';
const slotCache = new Map<SlotKind, HTMLCanvasElement>();

function slotImage(kind: SlotKind): HTMLCanvasElement {
  const hit = slotCache.get(kind);
  if (hit) return hit;
  const [c, g] = makeCanvas(CW, CH);
  const dark = '#004c00', light = '#30a030';
  rect(g, 2, 0, CW - 4, 1, dark);
  rect(g, 0, 2, 1, CH - 4, dark);
  rect(g, 1, 1, 1, 1, dark);
  rect(g, 2, CH - 1, CW - 4, 1, light);
  rect(g, CW - 1, 2, 1, CH - 4, light);
  rect(g, CW - 2, CH - 2, 1, 1, light);
  rect(g, 1, CH - 2, 1, 1, dark);
  rect(g, CW - 2, 1, 1, 1, light);
  if (kind === 'found') blit(g, GLYPHS.A, 28, 37, '#006a00', 3);
  if (kind === 'free') rect(g, 1, 1, CW - 2, CH - 2, '#007000');
  if (kind === 'recycle' || kind === 'none') {
    const cx = 35.5, cy = 47.5;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (kind === 'recycle' && d >= 11 && d <= 16) rect(g, x, y, 1, 1, '#00c000');
      if (kind === 'none' && Math.abs(Math.abs(x + 0.5 - cx) - Math.abs(y + 0.5 - cy)) < 2.5 && d < 18) rect(g, x, y, 1, 1, '#c00000');
    }
  }
  slotCache.set(kind, c);
  return c;
}

export function drawSlot(g: CanvasRenderingContext2D, x: number, y: number, kind: SlotKind = 'plain'): void {
  g.drawImage(slotImage(kind), Math.round(x), Math.round(y));
}

/** Inverts a card-sized region, like the classic selection highlight. */
export function invertRegion(g: CanvasRenderingContext2D, x: number, y: number, h = CH): void {
  g.save();
  g.globalCompositeOperation = 'difference';
  rect(g, x + 1, y + 1, CW - 2, h - 2, WHITE);
  g.restore();
}

export interface CascadeItem { c: Card; x: number; y: number }

/** Bouncing-cards victory animation that leaves trails on a persistent layer. */
export class Cascade {
  done = false;
  private layer: HTMLCanvasElement;
  private lg: CanvasRenderingContext2D;
  private cur: { c: Card; x: number; y: number; vx: number; vy: number } | null = null;
  private i = 0;

  constructor(private w: number, private h: number, scene: (g: CanvasRenderingContext2D) => void, private items: CascadeItem[], private onLaunch?: () => void) {
    [this.layer, this.lg] = makeCanvas(w, h);
    scene(this.lg);
  }

  update(): boolean {
    if (this.done) return true;
    for (let step = 0; step < 3; step++) {
      if (!this.cur) {
        if (this.i >= this.items.length) {
          this.done = true;
          return true;
        }
        const it = this.items[this.i++];
        const vx = (3 + Math.random() * 4) * (Math.random() < 0.5 ? -1 : 1);
        this.cur = { c: faceUp(it.c), x: it.x, y: it.y, vx, vy: -1 - Math.random() * 5 };
        this.onLaunch?.();
      }
      const k = this.cur;
      k.vy += 0.35;
      k.x += k.vx;
      k.y += k.vy;
      if (k.y + CH > this.h) {
        k.y = this.h - CH;
        k.vy = -k.vy * 0.8;
      }
      drawCard(this.lg, k.c, k.x, k.y);
      if (k.x < -CW || k.x > this.w) this.cur = null;
    }
    return false;
  }

  draw(g: CanvasRenderingContext2D): void {
    g.drawImage(this.layer, 0, 0);
  }
}

/** Windows-style grey status bar along the bottom. */
export function statusBar(g: CanvasRenderingContext2D, y: number, w: number, h: number): void {
  rect(g, 0, y, w, h, '#c0c0c0');
  rect(g, 0, y, w, 1, '#ffffff');
}
