import { rng, type Rng } from '../../shared/util';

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

export const HOUSE_COL = ['#3a78e0', '#d0402a'];
const HOUSE_DARK = ['#1f4a96', '#7e2418'];
const HOUSE_LIGHT = ['#8fb6ff', '#ff9a80'];

function speck(g: G, w: number, h: number, cols: string[], n: number, R: Rng): void {
  for (let k = 0; k < n; k++) r(g, Math.floor(R() * w), Math.floor(R() * h), 1, 1, cols[k % cols.length]);
}

function box(g: G, x: number, y: number, w: number, d: number, h: number, wall: string, roof: string): void {
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(x + w, y - h + 3, 3, d + h - 3);
  r(g, x, y + d - h, w, h, wall);
  r(g, x, y - h, w, d, roof);
  r(g, x, y - h, w, 1, 'rgba(255,255,255,0.35)');
  r(g, x, y - h + d, w, 1, 'rgba(0,0,0,0.4)');
}

function slab(g: G, w: number, h: number): void {
  r(g, 0, 0, w, h, '#8f8a80');
  for (let x = 0; x < w; x += 8) r(g, x, 0, 1, h, '#817c72');
  for (let y = 0; y < h; y += 8) r(g, 0, y, w, 1, '#817c72');
  r(g, 0, 0, w, 1, '#aaa59a');
  r(g, 0, 0, 1, h, '#aaa59a');
  r(g, 0, h - 1, w, 1, '#55514a');
  r(g, w - 1, 0, 1, h, '#55514a');
}

export const BSZ: [number, number][] = [[2, 2], [2, 2], [3, 2], [2, 2], [2, 2], [3, 2], [1, 1], [2, 2]];

function buildingArt(k: number, o: number): Cv {
  const [w, h] = BSZ[k];
  const [c, g] = mk(w * 16, h * 16);
  const hc = HOUSE_COL[o], hd = HOUSE_DARK[o], hl = HOUSE_LIGHT[o];
  const WALL = '#b4a78f';
  if (k !== 6) slab(g, w * 16, h * 16);
  switch (k) {
    case 0:
      box(g, 3, 14, 20, 14, 8, WALL, hd);
      r(g, 5, 7, 16, 2, hc);
      r(g, 7, 20, 6, 6, '#3a3128');
      r(g, 25, 3, 2, 24, '#e0b020');
      r(g, 14, 3, 14, 2, '#e0b020');
      r(g, 15, 5, 1, 6, '#222');
      r(g, 27, 26, 4, 4, hc);
      break;
    case 1:
      disc(g, 12, 14, 10, '#555');
      disc(g, 11, 13, 10, '#d8d4c8');
      disc(g, 11, 13, 6, hc);
      disc(g, 9, 11, 2, hl);
      for (let k2 = 0; k2 < 3; k2++) {
        r(g, 24, 4 + k2 * 9, 6, 6, '#2a3a5a');
        r(g, 24, 4 + k2 * 9, 6, 1, '#6a8ac0');
      }
      break;
    case 2:
      box(g, 2, 12, 24, 16, 8, WALL, hd);
      r(g, 4, 6, 20, 2, hc);
      for (const x of [33, 42]) {
        disc(g, x + 1, 10, 6, '#555');
        disc(g, x, 9, 6, '#cfc8b8');
        disc(g, x, 9, 3, hc);
      }
      for (let x = 28; x < 47; x += 4) r(g, x, 24, 2, 6, '#e0b020');
      r(g, 28, 22, 19, 1, '#222');
      break;
    case 3:
      box(g, 2, 14, 26, 14, 7, WALL, '#6a6a50');
      for (let x = 4; x < 26; x += 5) r(g, x, 22, 2, 2, '#222');
      r(g, 26, 2, 1, 12, '#ddd');
      r(g, 27, 2, 4, 3, hc);
      r(g, 4, 8, 22, 2, hc);
      break;
    case 4:
      box(g, 2, 12, 27, 16, 9, WALL, hd);
      r(g, 8, 19, 14, 9, '#2a241e');
      for (let y = 20; y < 28; y += 2) r(g, 8, y, 14, 1, '#3a342e');
      r(g, 4, 5, 23, 2, hc);
      break;
    case 5:
      box(g, 2, 12, 43, 16, 10, WALL, hd);
      r(g, 6, 19, 14, 9, '#2a241e');
      r(g, 26, 19, 14, 9, '#2a241e');
      for (let x = 4; x < 44; x += 6) r(g, x, 3, 3, 14, hc);
      r(g, 2, 8, 43, 1, '#e0b020');
      break;
    case 6:
      disc(g, 8, 9, 7, '#333');
      disc(g, 8, 8, 7, '#8a857a');
      disc(g, 8, 8, 4.5, hc);
      disc(g, 8, 8, 2.5, '#555');
      break;
    case 7:
      for (const [x, y] of [[9, 10], [23, 10], [9, 24], [23, 24]]) {
        disc(g, x + 1, y + 1, 6, '#444');
        disc(g, x, y, 6, '#d0c8b4');
        r(g, x - 6, y - 1, 12, 2, hc);
        disc(g, x - 2, y - 2, 2, '#fff');
      }
      break;
  }
  return c;
}

function unitArt(k: number, o: number): Cv {
  const hc = HOUSE_COL[o], hd = HOUSE_DARK[o];
  const [c, g] = mk(16, 16);
  if (k === 0) {
    for (const [x, y] of [[4, 3], [9, 7], [4, 11]]) {
      r(g, x, y, 3, 3, hc);
      r(g, x + 1, y + 1, 1, 1, '#f0c090');
      r(g, x + 3, y + 1, 2, 1, '#222');
    }
  } else if (k === 1) {
    r(g, 3, 3, 3, 3, '#222');
    r(g, 3, 10, 3, 3, '#222');
    r(g, 11, 6, 3, 4, '#222');
    r(g, 4, 5, 9, 6, hc);
    r(g, 6, 6, 4, 4, hd);
    r(g, 12, 7, 3, 1, '#333');
    r(g, 12, 9, 3, 1, '#333');
  } else if (k === 2) {
    r(g, 1, 2, 14, 3, '#2a2a2a');
    r(g, 1, 11, 14, 3, '#2a2a2a');
    for (let x = 1; x < 15; x += 3) { r(g, x, 2, 1, 3, '#555'); r(g, x, 11, 1, 3, '#555'); }
    r(g, 2, 5, 12, 6, hc);
    r(g, 2, 5, 12, 1, 'rgba(255,255,255,0.3)');
    r(g, 2, 10, 12, 1, hd);
  } else {
    r(g, 0, 1, 15, 3, '#2a2a2a');
    r(g, 0, 12, 15, 3, '#2a2a2a');
    r(g, 1, 4, 10, 8, '#c8a040');
    r(g, 2, 5, 7, 6, '#8a6a20');
    r(g, 11, 4, 4, 8, hc);
    r(g, 12, 5, 2, 3, '#8ec8ff');
    r(g, 15, 3, 1, 10, '#777');
  }
  return c;
}

function turretArt(o: number): Cv {
  const [c, g] = mk(14, 8);
  r(g, 6, 3, 8, 2, '#333');
  disc(g, 5, 4, 4, HOUSE_DARK[o]);
  disc(g, 4, 3, 2, HOUSE_COL[o]);
  return c;
}

export interface Art {
  sand: Cv[];
  dune: Cv[];
  rock: Cv[];
  mount: Cv[];
  crystal: Cv[];
  shroud: Cv[];
  bld: Cv[][];
  unit: Cv[][];
  turret: Cv[];
  bicon: Cv[];
  uicon: Cv[];
}

export function buildArt(): Art {
  const R = rng(99);
  const sand: Cv[] = [], dune: Cv[] = [], rock: Cv[] = [], mount: Cv[] = [], crystal: Cv[] = [], shroud: Cv[] = [];
  const SAND = '#d4a45c';
  for (let v = 0; v < 4; v++) {
    const [c, g] = mk(16, 16);
    r(g, 0, 0, 16, 16, SAND);
    speck(g, 16, 16, ['#c8964e', '#e0b670', '#bf8c46'], 22, R);
    sand.push(c);
    const [d, dg] = mk(16, 16);
    r(dg, 0, 0, 16, 16, SAND);
    speck(dg, 16, 16, ['#c8964e', '#e0b670'], 12, R);
    for (let k = 0; k < 3; k++) {
      const y0 = 2 + k * 5 + Math.floor(R() * 2);
      for (let x = 0; x < 16; x++) {
        const y = y0 + Math.round(Math.sin((x + v * 3) / 2.5) * 1.5);
        r(dg, x, y, 1, 1, '#ad7a38');
        r(dg, x, y - 1, 1, 1, '#ecc27c');
      }
    }
    dune.push(d);
  }
  for (let m = 0; m < 16; m++) {
    const [c, g] = mk(16, 16);
    r(g, 0, 0, 16, 16, '#8c7b68');
    speck(g, 16, 16, ['#7a6a58', '#9c8b78', '#6e5f4e'], 30, R);
    for (let k = 0; k < 2; k++) {
      let x = Math.floor(R() * 16), y = Math.floor(R() * 16);
      for (let s = 0; s < 5; s++) { r(g, x, y, 1, 1, '#5e5040'); x += R() < 0.5 ? 1 : 0; y += 1; }
    }
    const E = '#5a4a38', S2 = '#c8964e';
    if (m & 1) { r(g, 0, 0, 16, 2, E); for (let x = 0; x < 16; x += 2) r(g, x + Math.floor(R() * 2), 0, 1, 1, S2); }
    if (m & 2) { r(g, 14, 0, 2, 16, E); for (let y = 0; y < 16; y += 2) r(g, 15, y + Math.floor(R() * 2), 1, 1, S2); }
    if (m & 4) { r(g, 0, 14, 16, 2, '#4a3c2c'); for (let x = 0; x < 16; x += 2) r(g, x + Math.floor(R() * 2), 15, 1, 1, S2); }
    if (m & 8) { r(g, 0, 0, 2, 16, E); for (let y = 0; y < 16; y += 2) r(g, 0, y + Math.floor(R() * 2), 1, 1, S2); }
    rock.push(c);
  }
  for (let v = 0; v < 4; v++) {
    const [c, g] = mk(16, 16);
    r(g, 0, 0, 16, 16, '#6e5f4e');
    for (let k = 0; k < 3; k++) {
      const px = 2 + R() * 12, py = 4 + R() * 10, s = 4 + R() * 4;
      g.fillStyle = '#4a3d30';
      g.beginPath();
      g.moveTo(px - s, py + s * 0.6);
      g.lineTo(px, py - s);
      g.lineTo(px + s, py + s * 0.6);
      g.fill();
      g.fillStyle = '#a08c74';
      g.beginPath();
      g.moveTo(px - s, py + s * 0.6);
      g.lineTo(px, py - s);
      g.lineTo(px - s * 0.2, py + s * 0.6);
      g.fill();
    }
    mount.push(c);
  }
  for (let lv = 0; lv < 3; lv++) {
    const [c, g] = mk(16, 16);
    g.fillStyle = 'rgba(150,50,150,0.22)';
    for (let k = 0; k < 4 + lv * 2; k++) g.fillRect(Math.floor(R() * 12), Math.floor(R() * 12), 4, 4);
    const n = [2, 4, 7][lv];
    for (let k = 0; k < n; k++) {
      const x = 2 + Math.floor(R() * 11), y = 2 + Math.floor(R() * 11);
      r(g, x, y - 1, 1, 1, '#ffd0ff');
      r(g, x - 1, y, 3, 1, k % 2 ? '#e070ff' : '#70e0ff');
      r(g, x, y + 1, 1, 1, '#9a3adf');
      r(g, x, y, 1, 1, '#fff');
    }
    crystal.push(c);
  }
  for (let m = 0; m < 16; m++) {
    const [c, g] = mk(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let d = 99;
      if (m & 1) d = Math.min(d, y);
      if (m & 2) d = Math.min(d, 15 - x);
      if (m & 4) d = Math.min(d, 15 - y);
      if (m & 8) d = Math.min(d, x);
      if (d < 6 && ((x + y) % 2 === 0 || d < 3)) r(g, x, y, 1, 1, d < 3 ? '#000' : 'rgba(0,0,0,0.6)');
    }
    shroud.push(c);
  }
  const bld: Cv[][] = [[], []], unit: Cv[][] = [[], []], turret: Cv[] = [];
  for (let o = 0; o < 2; o++) {
    for (let k = 0; k < 8; k++) bld[o].push(buildingArt(k, o));
    for (let k = 0; k < 4; k++) unit[o].push(unitArt(k, o));
    turret.push(turretArt(o));
  }
  const bicon: Cv[] = [], uicon: Cv[] = [];
  for (let k = 0; k < 8; k++) {
    const [c, g] = mk(20, 20);
    g.imageSmoothingEnabled = true;
    const src = bld[0][k];
    const s = Math.min(20 / src.width, 20 / src.height);
    g.drawImage(src, (20 - src.width * s) / 2, (20 - src.height * s) / 2, src.width * s, src.height * s);
    if (k === 6) g.drawImage(turret[0], 8, 6);
    bicon.push(c);
  }
  for (let k = 0; k < 4; k++) {
    const [c, g] = mk(20, 20);
    g.drawImage(unit[0][k], 2, 2);
    if (k === 2) g.drawImage(turret[0], 5, 6);
    uicon.push(c);
  }
  return { sand, dune, rock, mount, crystal, shroud, bld, unit, turret, bicon, uicon };
}
