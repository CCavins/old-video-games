import { rect } from '../../shared/draw';

type Ctx = CanvasRenderingContext2D;

// Hopper sprites face up when unrotated.
const HOPPER_IDLE = [
  '................',
  '..d..........d..',
  '..dd.ee..ee.dd..',
  '...dgekggkegd...',
  '....gggggggg....',
  '...gggyyyyggg...',
  '..dggyyyyyyggd..',
  '..dggyyyyyyggd..',
  '...gggyyyyggg...',
  '....gggggggg....',
  '...dgggddgggd...',
  '..dd.dggggd.dd..',
  '..d...dggd...d..',
  '................',
  '................',
  '................',
];
const HOPPER_JUMP = [
  '..d..........d..',
  '..d..........d..',
  '..dd.ee..ee.dd..',
  '...dgekggkegd...',
  '....gggggggg....',
  '....ggyyyygg....',
  '...ggyyyyyygg...',
  '...ggyyyyyygg...',
  '....ggyyyygg....',
  '....gggggggg....',
  '.....ggddgg.....',
  '....dgg..ggd....',
  '....dg....gd....',
  '...dd......dd...',
  '...d........d...',
  '................',
];
const HOPPER_PAL: Record<string, string> = {
  g: '#46d046', d: '#1d7a24', y: '#e2f56a', e: '#ffffff', k: '#111111',
};

const FLY = [
  '..........',
  '.ww....ww.',
  'wwww..wwww',
  '.wwwkkwww.',
  '...kkkk...',
  '...kbbk...',
  '....kk....',
];
const FLY_PAL: Record<string, string> = { w: '#cfe8ff', k: '#222222', b: '#5a3cff' };

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('2d context unavailable');
  return [c, g];
}

function paintMap(g: Ctx, map: string[], pal: Record<string, string>, ox = 0, oy = 0): void {
  for (let y = 0; y < map.length; y++) {
    const row = map[y];
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (col) rect(g, ox + x, oy + y, 1, 1, col);
    }
  }
}

function mapCanvas(map: string[], pal: Record<string, string>): HTMLCanvasElement {
  const w = Math.max(...map.map((r) => r.length));
  const [c, g] = makeCanvas(w, map.length);
  paintMap(g, map, pal);
  return c;
}

function mirrored(src: HTMLCanvasElement): HTMLCanvasElement {
  const [c, g] = makeCanvas(src.width, src.height);
  g.translate(src.width, 0);
  g.scale(-1, 1);
  g.drawImage(src, 0, 0);
  return c;
}

export type VehicleKind = 'sedan' | 'dozer' | 'coupe' | 'racer' | 'truck';

function wheels(g: Ctx, xs: number[], top: number, bottom: number, w = 4): void {
  for (const x of xs) {
    rect(g, x, top, w, 2, '#151515');
    rect(g, x, bottom, w, 2, '#151515');
  }
}

/** Vehicles are drawn facing right. */
function paintVehicle(kind: VehicleKind): HTMLCanvasElement {
  const w = kind === 'truck' ? 32 : 16;
  const [c, g] = makeCanvas(w, 16);
  switch (kind) {
    case 'sedan':
      wheels(g, [2, 10], 2, 12);
      rect(g, 1, 4, 14, 8, '#f2c81d');
      rect(g, 1, 4, 14, 1, '#fff07a');
      rect(g, 5, 5, 6, 6, '#c9900f');
      rect(g, 10, 5, 2, 6, '#8fd8ff');
      rect(g, 4, 5, 1, 6, '#5fa8d8');
      rect(g, 14, 5, 1, 2, '#ffffff');
      rect(g, 14, 9, 1, 2, '#ffffff');
      rect(g, 1, 5, 1, 1, '#ff3030');
      rect(g, 1, 10, 1, 1, '#ff3030');
      break;
    case 'dozer':
      rect(g, 1, 2, 9, 3, '#3a3a3a');
      rect(g, 1, 11, 9, 3, '#3a3a3a');
      for (let x = 1; x < 10; x += 2) { rect(g, x, 2, 1, 3, '#666'); rect(g, x, 11, 1, 3, '#666'); }
      rect(g, 2, 5, 9, 6, '#3fa24a');
      rect(g, 3, 6, 4, 4, '#2a7a33');
      rect(g, 4, 7, 2, 2, '#a8f0ff');
      rect(g, 11, 6, 2, 4, '#888');
      rect(g, 13, 2, 2, 12, '#e0e0e0');
      rect(g, 14, 2, 1, 12, '#a0a0a0');
      break;
    case 'coupe':
      wheels(g, [2, 10], 2, 12);
      rect(g, 1, 4, 14, 8, '#f25ab4');
      rect(g, 2, 3, 11, 1, '#f25ab4');
      rect(g, 2, 12, 11, 1, '#f25ab4');
      rect(g, 6, 5, 4, 6, '#ffffff');
      rect(g, 10, 5, 2, 6, '#8fd8ff');
      rect(g, 4, 5, 2, 6, '#5fa8d8');
      rect(g, 14, 5, 1, 1, '#ffff9a');
      rect(g, 14, 10, 1, 1, '#ffff9a');
      break;
    case 'racer':
      rect(g, 2, 1, 4, 3, '#151515');
      rect(g, 2, 12, 4, 3, '#151515');
      rect(g, 10, 2, 3, 2, '#151515');
      rect(g, 10, 12, 3, 2, '#151515');
      rect(g, 1, 5, 15, 6, '#f4f4f4');
      rect(g, 3, 4, 9, 8, '#f4f4f4');
      rect(g, 0, 3, 2, 10, '#d02020');
      rect(g, 1, 7, 15, 2, '#d02020');
      rect(g, 6, 6, 3, 4, '#2050c0');
      rect(g, 15, 5, 1, 6, '#d02020');
      break;
    case 'truck':
      wheels(g, [3, 10, 18, 25], 1, 13, 4);
      rect(g, 1, 3, 22, 10, '#e8e8e8');
      rect(g, 1, 3, 22, 1, '#ffffff');
      rect(g, 1, 12, 22, 1, '#a8a8a8');
      for (let x = 4; x < 22; x += 4) rect(g, x, 4, 1, 8, '#c4c4c4');
      rect(g, 23, 7, 1, 2, '#555');
      rect(g, 24, 3, 7, 10, '#d43a2a');
      rect(g, 24, 3, 7, 1, '#ff6a50');
      rect(g, 27, 4, 2, 8, '#8fd8ff');
      rect(g, 30, 4, 1, 2, '#ffff9a');
      rect(g, 30, 10, 1, 2, '#ffff9a');
      break;
  }
  return c;
}

export interface Sprites {
  hopper: [HTMLCanvasElement, HTMLCanvasElement];
  fly: HTMLCanvasElement;
  vehicle: Record<VehicleKind, [HTMLCanvasElement, HTMLCanvasElement]>;
}

export function buildSprites(): Sprites {
  const kinds: VehicleKind[] = ['sedan', 'dozer', 'coupe', 'racer', 'truck'];
  const vehicle = {} as Record<VehicleKind, [HTMLCanvasElement, HTMLCanvasElement]>;
  for (const k of kinds) {
    const right = paintVehicle(k);
    vehicle[k] = [right, mirrored(right)];
  }
  return {
    hopper: [mapCanvas(HOPPER_IDLE, HOPPER_PAL), mapCanvas(HOPPER_JUMP, HOPPER_PAL)],
    fly: mapCanvas(FLY, FLY_PAL),
    vehicle,
  };
}

/** Draws the hopper at (x, y) top-left, rotated: dir 0 up, 1 right, 2 down, 3 left. */
export function drawHopper(g: Ctx, sp: Sprites, x: number, y: number, dir: number, jumping: boolean): void {
  g.save();
  g.translate(Math.round(x) + 8, Math.round(y) + 8);
  g.rotate((dir * Math.PI) / 2);
  g.drawImage(sp.hopper[jumping ? 1 : 0], -8, -8);
  g.restore();
}

export function drawLog(g: Ctx, x: number, y: number, len: number): void {
  const X = Math.round(x);
  rect(g, X + 2, y + 2, len - 4, 12, '#8a4b1f');
  rect(g, X + 1, y + 3, len - 2, 10, '#8a4b1f');
  rect(g, X + 2, y + 2, len - 4, 2, '#b56d33');
  rect(g, X + 2, y + 12, len - 4, 2, '#5c2f10');
  for (let i = 0; i < len - 10; i += 7) {
    const gy = y + 5 + ((i * 7) % 6);
    rect(g, X + 5 + i, gy, 5, 1, '#6b3714');
    if (i % 14 === 0) rect(g, X + 8 + i, y + 10, 4, 1, '#6b3714');
  }
  // cut end
  rect(g, X + len - 5, y + 3, 4, 10, '#d9a066');
  rect(g, X + len - 4, y + 5, 2, 6, '#b47a3f');
  rect(g, X + len - 3, y + 7, 1, 2, '#8a4b1f');
  rect(g, X, y + 4, 1, 8, '#5c2f10');
}

/** submerge: 0 surfaced, 1 half under, 2 fully under. */
export function drawTurtle(g: Ctx, x: number, y: number, frame: number, submerge: number, facingLeft: boolean): void {
  const X = Math.round(x);
  if (submerge >= 2) {
    rect(g, X + 4, y + 7, 8, 1, '#6aa8ff');
    rect(g, X + 6, y + 9, 4, 1, '#6aa8ff');
    return;
  }
  const head = facingLeft ? X + 1 : X + 12;
  if (submerge === 0) {
    const f = frame ? 1 : 0;
    rect(g, X + 3 + f, y + 2 - f, 3, 3, '#6fd06f');
    rect(g, X + 10 - f, y + 2 - f, 3, 3, '#6fd06f');
    rect(g, X + 3 + f, y + 11 + f, 3, 3, '#6fd06f');
    rect(g, X + 10 - f, y + 11 + f, 3, 3, '#6fd06f');
    rect(g, head, y + 6, 3, 4, '#6fd06f');
    rect(g, X + 3, y + 4, 10, 8, '#c0302a');
    rect(g, X + 4, y + 3, 8, 10, '#c0302a');
    rect(g, X + 5, y + 5, 6, 6, '#e85a3a');
    rect(g, X + 7, y + 4, 2, 8, '#8a1a18');
    rect(g, X + 4, y + 7, 8, 2, '#8a1a18');
  } else {
    rect(g, X + 4, y + 5, 8, 6, '#6a2a2a');
    rect(g, X + 5, y + 4, 6, 8, '#6a2a2a');
    rect(g, X + 3, y + 12, 10, 1, '#6aa8ff');
  }
}
