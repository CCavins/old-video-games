import { rng, type Rng } from '../../shared/util';

export const TS = 16;
export type Cv = HTMLCanvasElement;
type G = CanvasRenderingContext2D;

export function mk(w: number, h: number): [Cv, G] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}

function r(g: G, x: number, y: number, w: number, h: number, c: string): void {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}

function disc(g: G, x: number, y: number, rad: number, c: string): void {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, rad, 0, Math.PI * 2);
  g.fill();
}

const GLYPH: Record<string, string[]> = {
  R: ['1110', '1001', '1001', '1110', '1010', '1001', '1001'],
  C: ['0111', '1000', '1000', '1000', '1000', '1000', '0111'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  '?': ['0110', '1001', '0001', '0010', '0100', '0000', '0100'],
};

export function glyph(g: G, ch: string, x: number, y: number, s: number, col: string): void {
  const rows = GLYPH[ch];
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '1') r(g, x + i * s, y + j * s, s, s, col);
  });
}

export const LAND = '#9a6b3c';
const LAND_D = '#86592f';
const LAND_L = '#ad7c4a';

function landBase(g: G, ox: number, oy: number, w: number, h: number, R: Rng): void {
  r(g, ox, oy, w, h, LAND);
  for (let k = 0; k < (w * h) / 9; k++) {
    r(g, ox + Math.floor(R() * w), oy + Math.floor(R() * h), 1, 1, R() < 0.5 ? LAND_D : LAND_L);
  }
}

function treeBlob(g: G, x: number, y: number, s: number): void {
  disc(g, x + 1, y + 1, s, '#123d18');
  disc(g, x, y, s, '#1f6b2a');
  disc(g, x - s * 0.3, y - s * 0.3, s * 0.55, '#2f8a3a');
  disc(g, x - s * 0.45, y - s * 0.45, s * 0.2, '#52b35a');
}

/** Building box in oblique view: footprint (x,y,w,d), raised by h. */
function box(g: G, x: number, y: number, w: number, d: number, h: number, wall: string, roof: string, win?: string, R?: Rng): void {
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.fillRect(x + w, y - h + 3, 3, d + h - 3);
  r(g, x, y + d - h, w, h, wall);
  r(g, x, y - h, w, d, roof);
  r(g, x, y - h, w, 1, 'rgba(255,255,255,0.35)');
  r(g, x, y - h + d, w, 1, 'rgba(0,0,0,0.35)');
  r(g, x + w - 1, y - h, 1, d + h, 'rgba(0,0,0,0.2)');
  if (win) {
    for (let wy = y - h + d + 2; wy < y + d - 1; wy += 3) {
      for (let wx = x + 1; wx < x + w - 2; wx += 3) if (!R || R() < 0.85) r(g, wx, wy, 2, 1, win);
    }
  }
}

function lot(g: G, w: number, h: number, col: string, edge: string): void {
  r(g, 0, 0, w, h, col);
  r(g, 0, 0, w, 1, edge);
  r(g, 0, 0, 1, h, edge);
  r(g, 0, h - 1, w, 1, 'rgba(0,0,0,0.3)');
  r(g, w - 1, 0, 1, h, 'rgba(0,0,0,0.3)');
}

function car(g: G, x: number, y: number, R: Rng): void {
  const cols = ['#d33', '#36c', '#eee', '#dd3', '#3a3', '#222'];
  r(g, x, y, 4, 2, cols[Math.floor(R() * cols.length)]);
}

function house(g: G, x: number, y: number, w: number, d: number, h: number, R: Rng): void {
  const roofs = ['#b0412e', '#6e4b2a', '#3c5a8a', '#7a7a7a', '#8a3a6a'];
  const walls = ['#e8dcc0', '#f0f0e0', '#d8c8a0', '#c8d8e8'];
  box(g, x, y, w, d, h, walls[Math.floor(R() * walls.length)], roofs[Math.floor(R() * roofs.length)]);
  r(g, x, y - h + Math.floor(d / 2), w, 1, 'rgba(0,0,0,0.3)');
  r(g, x + Math.floor(w / 2) - 1, y + d - 4, 2, 4, '#5a3a1a');
  r(g, x + 2, y + d - 4, 2, 2, '#8ec8ff');
  if (w > 10) r(g, x + w - 4, y + d - 4, 2, 2, '#8ec8ff');
}

export const ZONE_COL = ['#3cb043', '#3a7bd5', '#e0b020'];
const ZONE_CH = ['R', 'C', 'I'];

function zoneArt(t: number, lvl: number, v: number): Cv {
  const [c, g] = mk(48, 48);
  const R = rng(1000 + t * 97 + lvl * 13 + v * 5);
  if (lvl === 0) {
    landBase(g, 0, 0, 48, 48, R);
    for (let i = 0; i < 48; i += 4) {
      r(g, i, 0, 2, 1, ZONE_COL[t]);
      r(g, i, 47, 2, 1, ZONE_COL[t]);
      r(g, 0, i, 1, 2, ZONE_COL[t]);
      r(g, 47, i, 1, 2, ZONE_COL[t]);
    }
    r(g, 14, 14, 20, 20, '#000');
    r(g, 15, 15, 18, 18, ZONE_COL[t]);
    const ch = ZONE_CH[t];
    glyph(g, ch, ch === 'I' ? 21 : 20, 17, 2, '#fff');
    return c;
  }
  if (t === 0) {
    lot(g, 48, 48, '#6f9a44', '#86b05a');
    if (lvl === 1) {
      house(g, 5, 10, 14, 8, 6, R);
      house(g, 27, 10, 14, 8, 6, R);
      house(g, 5, 31, 14, 8, 6, R);
      house(g, 27, 31, 14, 8, 6, R);
      treeBlob(g, 43, 22, 3);
      treeBlob(g, 22, 44, 3);
    } else if (lvl === 2) {
      house(g, 3, 10, 19, 10, 8, R);
      house(g, 26, 10, 19, 10, 8, R);
      house(g, 3, 32, 19, 10, 8, R);
      r(g, 28, 30, 14, 9, '#dfe8ef');
      r(g, 29, 31, 12, 7, '#3fa4e0');
      treeBlob(g, 43, 43, 3);
    } else if (lvl === 3) {
      box(g, 3, 17, 19, 25, 14, '#b8734f', '#7d4a33', '#f5e79a', R);
      box(g, 26, 17, 19, 25, 14, '#c49a6c', '#81654a', '#f5e79a', R);
      treeBlob(g, 24, 45, 2);
    } else {
      box(g, 7, 22, 32, 22, 20, '#a0523c', '#6d3626', '#f0e68c', R);
      box(g, 16, 6, 10, 6, 4, '#999', '#777');
      treeBlob(g, 44, 44, 3);
      treeBlob(g, 4, 45, 2);
    }
  } else if (t === 1) {
    lot(g, 48, 48, '#8d8d84', '#a3a39a');
    if (lvl === 1) {
      const aw = ['#d33', '#3a3', '#36c', '#e90'];
      for (let k = 0; k < 3; k++) {
        const x = 2 + k * 15;
        box(g, x, 12, 13, 10, 8, '#e0d0b0', '#777', undefined);
        for (let s = 0; s < 13; s += 2) r(g, x + s, 14, 2, 2, s % 4 ? '#fff' : aw[Math.floor(R() * 4)]);
        r(g, x + 5, 18, 3, 4, '#3a2a1a');
      }
      for (let k = 0; k < 4; k++) car(g, 4 + k * 10, 32 + (k % 2) * 6, R);
      r(g, 0, 28, 48, 1, '#bbb');
    } else if (lvl === 2) {
      box(g, 3, 12, 42, 12, 9, '#d8c8a8', '#6a6a6a');
      for (let s = 3; s < 45; s += 7) r(g, s + 1, 19, 5, 4, '#8ec8ff');
      for (let s = 2; s < 46; s += 6) r(g, s, 32, 1, 12, '#ddd');
      for (let k = 0; k < 5; k++) car(g, 3 + k * 8 + Math.floor(R() * 2), 36 + Math.floor(R() * 5), R);
    } else if (lvl === 3) {
      box(g, 3, 19, 19, 24, 16, '#7d8fa3', '#56677a', '#cfe8ff', R);
      box(g, 26, 19, 19, 24, 12, '#a3937d', '#6e6250', '#fff6c8', R);
    } else {
      box(g, 9, 26, 30, 20, 24, '#2f5f8f', '#1f3f60', '#9fd0ff', R);
      r(g, 23, 0, 1, 4, '#ccc');
      r(g, 23, 0, 1, 1, '#f33');
    }
  } else {
    lot(g, 48, 48, '#8c7a5a', '#9f8c6a');
    if (lvl === 1) {
      for (const [x, y] of [[3, 10], [25, 10]]) {
        box(g, x, y, 20, 14, 6, '#9a8f7f', '#6f665a');
        for (let s = 0; s < 20; s += 5) r(g, x + s, y - 6, 3, 2, '#c8c0b0');
      }
      for (let k = 0; k < 6; k++) r(g, 4 + k * 7, 34 + (k % 2) * 4, 5, 5, '#a07040');
    } else if (lvl === 2) {
      box(g, 3, 10, 42, 14, 8, '#b0a890', '#7a7260');
      box(g, 3, 32, 26, 12, 7, '#a09070', '#6a5a40');
      r(g, 33, 34, 10, 5, '#ddd');
      r(g, 41, 35, 4, 4, '#36c');
    } else if (lvl === 3) {
      box(g, 3, 18, 30, 24, 10, '#8a8078', '#5a524a', '#ffd070', R);
      r(g, 37, 4, 4, 38, '#777');
      r(g, 37, 6, 4, 3, '#c33');
      r(g, 43, 12, 3, 30, '#777');
      r(g, 43, 14, 3, 2, '#c33');
    } else {
      box(g, 2, 16, 28, 28, 12, '#6f6a66', '#4a4643', '#ffb050', R);
      for (const [x, h] of [[32, 40], [38, 36], [44, 32]]) {
        r(g, x, 44 - h, 3, h, '#6a6a6a');
        r(g, x, 46 - h, 3, 2, '#d33');
      }
      disc(g, 38, 41, 5, '#b8b8b0');
      disc(g, 37, 40, 3, '#d8d8d0');
    }
  }
  return c;
}

function specialArt(t: number): Cv {
  const R = rng(7000 + t);
  if (t === 3 || t === 4) {
    const [c, g] = mk(48, 48);
    lot(g, 48, 48, '#8d8d84', '#a3a39a');
    if (t === 3) {
      box(g, 6, 20, 36, 20, 12, '#3d5a99', '#2a3f6e', '#cde', R);
      r(g, 20, 8, 7, 7, '#f0d030');
      r(g, 22, 6, 3, 11, '#f0d030');
      r(g, 18, 10, 11, 3, '#f0d030');
      r(g, 8, 43, 6, 3, '#222');
      r(g, 10, 43, 2, 3, '#fff');
      r(g, 30, 43, 6, 3, '#222');
      r(g, 32, 43, 2, 3, '#fff');
    } else {
      box(g, 6, 20, 36, 20, 12, '#a8322a', '#6e1f1a');
      r(g, 10, 30, 10, 10, '#3a2a20');
      r(g, 26, 30, 10, 10, '#3a2a20');
      r(g, 12, 41, 10, 4, '#e02020');
      r(g, 12, 41, 10, 1, '#fff');
      r(g, 30, 12, 8, 2, '#fff');
    }
    return c;
  }
  if (t === 5) {
    const [c, g] = mk(16, 16);
    r(g, 0, 0, 16, 16, '#4f9a3a');
    r(g, 0, 7, 16, 2, '#c8b890');
    disc(g, 8, 8, 3, '#bcd');
    disc(g, 8, 8, 2, '#4ab0ff');
    treeBlob(g, 4, 4, 3);
    treeBlob(g, 12, 13, 3);
    return c;
  }
  if (t === 10) {
    const [c, g] = mk(96, 96);
    lot(g, 96, 96, '#7f8f6a', '#93a37e');
    r(g, 0, 58, 96, 16, '#3a3a3a');
    for (let x = 4; x < 92; x += 10) r(g, x, 65, 6, 2, '#fff');
    r(g, 2, 59, 1, 14, '#fff');
    r(g, 93, 59, 1, 14, '#fff');
    r(g, 40, 30, 8, 28, '#4a4a4a');
    r(g, 10, 80, 76, 6, '#4a4a4a');
    box(g, 8, 20, 30, 14, 10, '#d8d8d0', '#9a9a92', '#6ab0e0', R);
    box(g, 56, 20, 30, 14, 10, '#d8d8d0', '#9a9a92', '#6ab0e0', R);
    box(g, 80, 44, 6, 6, 22, '#bbb', '#6ab0e0');
    // plane
    r(g, 60, 64, 20, 3, '#eee');
    r(g, 68, 56, 4, 19, '#ddd');
    r(g, 77, 61, 2, 9, '#ddd');
    r(g, 60, 65, 2, 1, '#c33');
    return c;
  }
  const [c, g] = mk(64, 64);
  if (t === 6) {
    lot(g, 64, 64, '#6a6a60', '#7a7a70');
    box(g, 4, 30, 40, 28, 14, '#80807a', '#55554f', '#ffcc66', R);
    for (const [x, w, h] of [[48, 6, 52], [56, 5, 46]]) {
      r(g, x, 58 - h, w, h, '#8a8a8a');
      r(g, x, 58 - h, w, 3, '#c33');
      r(g, x, 64 - h, w, 3, '#eee');
      r(g, x + w - 1, 58 - h, 1, h, '#666');
    }
    for (let k = 0; k < 8; k++) disc(g, 8 + R() * 30, 60 - R() * 3, 3, '#1a1a1a');
  } else if (t === 7) {
    lot(g, 64, 64, '#9a9a90', '#aaaaa0');
    g.fillStyle = '#c8c8c0';
    g.beginPath();
    g.moveTo(36, 60);
    g.lineTo(62, 60);
    g.lineTo(58, 14);
    g.lineTo(40, 14);
    g.closePath();
    g.fill();
    r(g, 40, 12, 18, 4, '#e0e0d8');
    r(g, 58, 14, 2, 46, 'rgba(0,0,0,0.2)');
    for (const [x, y] of [[14, 24], [14, 46]]) {
      disc(g, x + 1, y + 1, 10, '#555');
      disc(g, x, y, 10, '#d8d8d8');
      disc(g, x - 3, y - 3, 4, '#f4f4f4');
    }
    disc(g, 30, 34, 4, '#f0d030');
    r(g, 29, 33, 2, 2, '#222');
  } else if (t === 8) {
    lot(g, 64, 64, '#777', '#888');
    g.fillStyle = '#b0b0b0';
    g.beginPath();
    g.ellipse(32, 32, 30, 28, 0, 0, Math.PI * 2);
    g.fill();
    for (let k = 0; k < 40; k++) {
      const a = R() * Math.PI * 2, d = 22 + R() * 6;
      r(g, 32 + Math.cos(a) * d, 32 + Math.sin(a) * d * 0.93, 1, 1, ['#d33', '#36c', '#ee3', '#fff'][k % 4]);
    }
    g.fillStyle = '#3c9a3c';
    g.beginPath();
    g.ellipse(32, 32, 20, 16, 0, 0, Math.PI * 2);
    g.fill();
    r(g, 32, 17, 1, 30, '#fff');
    g.strokeStyle = '#fff';
    g.beginPath();
    g.arc(32.5, 32, 5, 0, Math.PI * 2);
    g.stroke();
  } else {
    lot(g, 64, 64, '#9a9a8f', '#aaa99f');
    box(g, 4, 12, 28, 16, 10, '#8a7a5a', '#5a4a3a');
    const cc = ['#c33', '#36c', '#3a3', '#e90', '#888'];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) r(g, 6 + x * 7, 36 + y * 7, 6, 5, cc[Math.floor(R() * cc.length)]);
    r(g, 44, 10, 3, 48, '#e0b020');
    r(g, 38, 10, 22, 3, '#e0b020');
    r(g, 57, 13, 1, 16, '#222');
    r(g, 40, 54, 18, 4, '#555');
  }
  return c;
}

export interface Art {
  land: Cv[];
  water: Cv[];
  tree: Cv[];
  rubble: Cv[];
  rad: Cv;
  road: Cv[];
  rail: Cv[];
  wire: Cv[];
  deck: Cv;
  zone: Cv[][][];
  special: Cv[];
  icons: Cv[];
}

export function buildArt(): Art {
  const R = rng(42);
  const land: Cv[] = [];
  for (let v = 0; v < 4; v++) {
    const [c, g] = mk(16, 16);
    landBase(g, 0, 0, 16, 16, R);
    land.push(c);
  }
  const water: Cv[] = [];
  for (let m = 0; m < 16; m++) {
    const [c, g] = mk(16, 16);
    r(g, 0, 0, 16, 16, '#1d48b8');
    for (let k = 0; k < 3; k++) r(g, Math.floor(R() * 12), Math.floor(R() * 15), 3 + Math.floor(R() * 2), 1, '#3f6fe0');
    const SAND = '#c9a86a', FOAM = '#9cc4ff';
    if (m & 1) { r(g, 0, 0, 16, 2, SAND); r(g, 0, 2, 16, 1, FOAM); }
    if (m & 2) { r(g, 14, 0, 2, 16, SAND); r(g, 13, 0, 1, 16, FOAM); }
    if (m & 4) { r(g, 0, 14, 16, 2, SAND); r(g, 0, 13, 16, 1, FOAM); }
    if (m & 8) { r(g, 0, 0, 2, 16, SAND); r(g, 2, 0, 1, 16, FOAM); }
    if (m & 1) r(g, 0, 0, 16, 2, SAND);
    if (m & 8) r(g, 0, 0, 2, 16, SAND);
    water.push(c);
  }
  const tree: Cv[] = [];
  for (let v = 0; v < 4; v++) {
    const [c, g] = mk(16, 16);
    landBase(g, 0, 0, 16, 16, R);
    if (v === 0) treeBlob(g, 8, 8, 4.5);
    else if (v === 1) { treeBlob(g, 5, 5, 3.5); treeBlob(g, 11, 11, 4); }
    else {
      const n = v === 2 ? 4 : 6;
      for (let k = 0; k < n; k++) treeBlob(g, 2 + R() * 12, 2 + R() * 12, 3.2 + R() * 1.5);
      if (v === 3) { treeBlob(g, 4, 4, 4); treeBlob(g, 12, 12, 4); treeBlob(g, 12, 4, 4); treeBlob(g, 4, 12, 4); }
    }
    tree.push(c);
  }
  const rubble: Cv[] = [];
  for (let v = 0; v < 2; v++) {
    const [c, g] = mk(16, 16);
    landBase(g, 0, 0, 16, 16, R);
    for (let k = 0; k < 14; k++) r(g, Math.floor(R() * 14), Math.floor(R() * 14), 2, 2, ['#555', '#777', '#3a3a3a', '#8a6a50'][k % 4]);
    rubble.push(c);
  }
  const [rad, rg] = mk(16, 16);
  landBase(rg, 0, 0, 16, 16, R);
  rg.fillStyle = 'rgba(160,200,40,0.35)';
  rg.fillRect(0, 0, 16, 16);
  disc(rg, 8, 8, 4, '#f0d030');
  r(rg, 7, 7, 2, 2, '#222');
  r(rg, 7, 3, 2, 3, '#222');
  r(rg, 4, 10, 3, 2, '#222');
  r(rg, 9, 10, 3, 2, '#222');

  const ASP = '#4a4a4a', EDGE = '#6c6c6c';
  const road: Cv[] = [];
  for (let m = 0; m < 16; m++) {
    const [c, g] = mk(16, 16);
    r(g, 3, 3, 10, 10, ASP);
    if (m & 1) r(g, 3, 0, 10, 3, ASP);
    if (m & 2) r(g, 13, 3, 3, 10, ASP);
    if (m & 4) r(g, 3, 13, 10, 3, ASP);
    if (m & 8) r(g, 0, 3, 3, 10, ASP);
    if (!(m & 1)) r(g, 3, 3, 10, 1, EDGE);
    if (!(m & 4)) r(g, 3, 12, 10, 1, EDGE);
    if (!(m & 8)) r(g, 3, 3, 1, 10, EDGE);
    if (!(m & 2)) r(g, 12, 3, 1, 10, EDGE);
    if (m & 1) { r(g, 3, 0, 1, 3, EDGE); r(g, 12, 0, 1, 3, EDGE); }
    if (m & 4) { r(g, 3, 13, 1, 3, EDGE); r(g, 12, 13, 1, 3, EDGE); }
    if (m & 8) { r(g, 0, 3, 3, 1, EDGE); r(g, 0, 12, 3, 1, EDGE); }
    if (m & 2) { r(g, 13, 3, 3, 1, EDGE); r(g, 13, 12, 3, 1, EDGE); }
    if (m === 10 || m === 2 || m === 8) for (let x = 1; x < 16; x += 6) r(g, x, 8, 3, 1, '#e8d84a');
    if (m === 5 || m === 1 || m === 4) for (let y = 1; y < 16; y += 6) r(g, 8, y, 1, 3, '#e8d84a');
    road.push(c);
  }
  const rail: Cv[] = [];
  for (let m = 0; m < 16; m++) {
    const [c, g] = mk(16, 16);
    const TIE = '#5a3d22', RAIL = '#c8c8c8';
    const vert = (y0: number, y1: number) => {
      for (let y = y0; y < y1; y += 3) r(g, 4, y, 8, 2, TIE);
      r(g, 5, y0, 1, y1 - y0, RAIL);
      r(g, 10, y0, 1, y1 - y0, RAIL);
    };
    const horz = (x0: number, x1: number) => {
      for (let x = x0; x < x1; x += 3) r(g, x, 4, 2, 8, TIE);
      r(g, x0, 5, x1 - x0, 1, RAIL);
      r(g, x0, 10, x1 - x0, 1, RAIL);
    };
    if (m === 0) { horz(0, 16); }
    if (m & 1) vert(0, 8);
    if (m & 4) vert(8, 16);
    if (m & 8) horz(0, 8);
    if (m & 2) horz(8, 16);
    if (m && !(m & 10)) vert(0, 16);
    if (m && !(m & 5)) horz(0, 16);
    rail.push(c);
  }
  const wire: Cv[] = [];
  for (let m = 0; m < 16; m++) {
    const [c, g] = mk(16, 16);
    const W1 = '#1a1a1a';
    if (m & 1) { r(g, 6, 0, 1, 7, W1); r(g, 9, 0, 1, 7, W1); }
    if (m & 4) { r(g, 6, 7, 1, 9, W1); r(g, 9, 7, 1, 9, W1); }
    if (m & 8) { r(g, 0, 6, 8, 1, W1); r(g, 0, 9, 8, 1, W1); }
    if (m & 2) { r(g, 8, 6, 8, 1, W1); r(g, 8, 9, 8, 1, W1); }
    if (m === 0) { r(g, 0, 6, 16, 1, W1); r(g, 0, 9, 16, 1, W1); }
    r(g, 7, 5, 2, 7, '#6b4423');
    r(g, 5, 6, 6, 1, '#8b5a2b');
    r(g, 5, 9, 6, 1, '#8b5a2b');
    wire.push(c);
  }
  const [deck, dg] = mk(16, 16);
  r(dg, 1, 1, 14, 14, '#7a7a7a');
  r(dg, 1, 1, 14, 1, '#aaa');
  r(dg, 1, 14, 14, 1, '#444');

  const zone: Cv[][][] = [];
  for (let t = 0; t < 3; t++) {
    zone.push([]);
    for (let l = 0; l < 5; l++) zone[t].push([zoneArt(t, l, 0), zoneArt(t, l, 1)]);
  }
  const special: Cv[] = [];
  for (let t = 0; t < 11; t++) special.push(t < 3 ? zone[t][0][0] : specialArt(t));

  // Toolbar icons, indexed like TOOLS in index.ts.
  const icons: Cv[] = [];
  const icon = (f: (g: G) => void) => {
    const [c, g] = mk(28, 28);
    f(g);
    icons.push(c);
  };
  const scaled = (src: Cv) => (g: G) => {
    g.imageSmoothingEnabled = true;
    g.drawImage(src, 2, 2, 24, 24);
  };
  icon((g) => glyph(g, '?', 8, 4, 3, '#222'));
  icon((g) => {
    r(g, 4, 12, 18, 8, '#e0b020');
    r(g, 10, 6, 9, 7, '#e0b020');
    r(g, 12, 8, 5, 4, '#8ec8ff');
    r(g, 3, 20, 20, 4, '#333');
    r(g, 22, 10, 3, 14, '#888');
  });
  icon((g) => { g.drawImage(road[10], 6, 6); g.drawImage(road[10], 0, 6, 6, 16, 0, 6, 6, 16); g.drawImage(road[10], 0, 6, 6, 16, 22, 6, 6, 16); });
  icon((g) => { g.drawImage(rail[10], 6, 6); g.drawImage(rail[10], 0, 6, 6, 16, 0, 6, 6, 16); g.drawImage(rail[10], 0, 6, 6, 16, 22, 6, 6, 16); });
  icon((g) => {
    r(g, 13, 4, 3, 22, '#6b4423');
    r(g, 7, 7, 15, 2, '#8b5a2b');
    r(g, 0, 10, 28, 1, '#1a1a1a');
    r(g, 0, 13, 28, 1, '#1a1a1a');
  });
  icon(scaled(special[5]));
  for (let t = 0; t < 3; t++) {
    icon((g) => {
      r(g, 4, 4, 20, 20, '#000');
      r(g, 5, 5, 18, 18, ZONE_COL[t]);
      glyph(g, ZONE_CH[t], t === 2 ? 11 : 10, 7, 2, '#fff');
    });
  }
  for (const t of [3, 4, 8, 6, 7, 9, 10]) icon(scaled(special[t]));
  return { land, water, tree, rubble, rad, road, rail, wire, deck, zone, special, icons };
}
