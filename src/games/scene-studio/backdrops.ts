import { artImage } from '../../shared/assets';
import { rng } from '../../shared/util';
import { SH, SW } from './model';

const BACK_ART = [
  'scene/backdrops/city-night.webp',
  'scene/backdrops/harbor.webp',
  'scene/backdrops/sewer.webp',
  'scene/backdrops/villain-lab.webp',
  'scene/backdrops/canyon.webp',
  'scene/backdrops/space-station.webp',
  'scene/backdrops/forest.webp',
  'scene/backdrops/castle.webp',
];

type G = CanvasRenderingContext2D;

export const BACKDROPS = ['City Night', 'Harbor', 'Sewer', 'Villain Lab', 'Canyon', 'Space Station', 'Forest', 'Castle'];

function grad(g: G, y0: number, y1: number, stops: string[]): CanvasGradient {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
  return gr;
}

function fill(g: G, c: string | CanvasGradient, x: number, y: number, w: number, h: number): void {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}

function poly(g: G, c: string, pts: number[]): void {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fill();
}

function disc(g: G, c: string, x: number, y: number, r: number): void {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function stars(g: G, n: number, h: number, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) fill(g, r() < 0.2 ? '#ffffaa' : '#ffffff', Math.floor(r() * SW), Math.floor(r() * h), r() < 0.1 ? 2 : 1, r() < 0.1 ? 2 : 1);
}

function cityNight(g: G): void {
  fill(g, grad(g, 0, 230, ['#050824', '#1a1f5a', '#3d2a6b']), 0, 0, SW, SH);
  stars(g, 90, 140, 7);
  disc(g, '#fff8d0', 450, 50, 24);
  disc(g, '#2a2f6a', 440, 44, 22);
  const r = rng(3);
  for (let x = -10; x < SW; ) {
    const w = 30 + Math.floor(r() * 40);
    const h = 60 + Math.floor(r() * 110);
    fill(g, '#141433', x, 230 - h, w, h);
    for (let wy = 230 - h + 8; wy < 222; wy += 12) for (let wx = x + 5; wx < x + w - 6; wx += 9) {
      if (r() < 0.35) fill(g, r() < 0.7 ? '#ffd65a' : '#9ad0ff', wx, wy, 4, 6);
    }
    if (r() < 0.3) fill(g, '#141433', x + w / 2 - 1, 230 - h - 16, 2, 16);
    x += w + 2;
  }
  fill(g, '#3b3b4f', 0, 230, SW, SH - 230);
  fill(g, '#55556b', 0, 230, SW, 6);
  fill(g, '#2a2a38', 0, 262, SW, SH - 262);
  for (let x = 0; x < SW; x += 36) fill(g, '#33334a', x, 268, 34, 2);
  fill(g, '#6b4a2f', 380, 150, 70, 50);
  for (let i = 0; i < 4; i++) fill(g, '#4a3220', 384 + i * 18, 200, 4, 30);
  fill(g, '#7d5a3a', 376, 146, 78, 8);
  poly(g, '#5a3d27', [376, 146, 415, 120, 454, 146]);
  fill(g, '#5a5a70', 40, 190, 26, 40);
  fill(g, '#444458', 36, 186, 34, 6);
}

function harbor(g: G): void {
  fill(g, grad(g, 0, 190, ['#ff9a4d', '#ffcf7a', '#ffe7b0']), 0, 0, SW, 190);
  disc(g, '#fff3c0', 140, 170, 30);
  fill(g, grad(g, 180, SH, ['#2a6fa8', '#174a78']), 0, 180, SW, SH - 180);
  for (let i = 0; i < 30; i++) fill(g, '#7fb6e0', (i * 71) % SW, 186 + ((i * 37) % 40), 18, 2);
  poly(g, '#3a3a4a', [300, 180, 310, 150, 470, 150, 490, 180]);
  fill(g, '#5a5a6a', 360, 120, 40, 30);
  fill(g, '#c04030', 372, 100, 12, 20);
  fill(g, '#ffffff', 370, 128, 6, 4);
  fill(g, '#ffffff', 384, 128, 6, 4);
  fill(g, '#7a4a28', 0, 236, SW, 70);
  for (let x = 0; x < SW; x += 24) fill(g, '#5e3818', x, 236, 2, 70);
  fill(g, '#9a6a3e', 0, 236, SW, 4);
  for (const x of [40, 200, 360, 500]) {
    fill(g, '#2e2e2e', x, 226, 14, 12);
    fill(g, '#444', x - 2, 224, 18, 4);
  }
  fill(g, '#b84a20', 60, 40, 8, 196);
  fill(g, '#b84a20', 60, 40, 120, 8);
  fill(g, '#222', 168, 48, 2, 70);
  fill(g, '#555', 160, 118, 18, 10);
  for (let i = 0; i < 12; i++) poly(g, '#8a3a18', [64 + i * 10, 48, 70 + i * 10, 40, 74 + i * 10, 48]);
}

function sewer(g: G): void {
  fill(g, '#1b2418', 0, 0, SW, SH);
  for (let y = 0; y < 240; y += 14) for (let x = (y / 14) % 2 ? -14 : 0; x < SW; x += 28) {
    fill(g, '#3a3a2e', x + 1, y + 1, 26, 12);
    fill(g, '#2f2f25', x + 1, y + 10, 26, 3);
  }
  g.fillStyle = '#0a0f08';
  g.beginPath();
  g.ellipse(SW / 2, 230, 170, 160, 0, Math.PI, 0);
  g.fill();
  g.strokeStyle = '#55553f';
  g.lineWidth = 8;
  g.beginPath();
  g.ellipse(SW / 2, 230, 174, 164, 0, Math.PI, 0);
  g.stroke();
  fill(g, '#3e4a3a', 0, 236, SW, 22);
  fill(g, grad(g, 258, SH, ['#3e7a2a', '#1e4a14']), 0, 258, SW, SH - 258);
  for (let i = 0; i < 16; i++) fill(g, '#7acc5a', (i * 53) % SW, 266 + ((i * 29) % 30), 22, 2);
  fill(g, '#6a5a3a', 30, 40, 18, 196);
  fill(g, '#7a6a48', 26, 70, 26, 8);
  fill(g, '#5a6070', 470, 60, 80, 16);
  fill(g, '#5a6070', 470, 60, 16, 120);
  disc(g, '#2a3a20', 478, 186, 10);
  fill(g, '#6aaa40', 474, 176, 8, 60);
  for (let i = 0; i < 6; i++) fill(g, '#ffe066', 120 + i * 60, 30, 6, 4);
}

function lab(g: G): void {
  fill(g, grad(g, 0, 250, ['#2a0f3a', '#4a1f5e']), 0, 0, SW, 250);
  for (let x = 0; x < SW; x += 48) fill(g, '#3a1650', x, 0, 4, 250);
  for (let y = 250; y < SH; y += 14) for (let x = 0; x < SW; x += 14) fill(g, (x / 14 + (y - 250) / 14) % 2 ? '#1a1a1a' : '#d8d8e0', x, y, 14, 14);
  for (const [x, c] of [[40, '#40ff70'], [100, '#ff40d0']] as const) {
    fill(g, '#666', x - 4, 236, 40, 14);
    fill(g, '#aaccff55', x, 120, 32, 116);
    fill(g, c, x + 2, 160, 28, 76);
    fill(g, '#ffffff88', x + 4, 124, 4, 108);
    fill(g, '#666', x - 4, 112, 40, 10);
    for (let i = 0; i < 4; i++) disc(g, '#ffffffaa', x + 10 + i * 5, 200 - i * 12, 2);
  }
  fill(g, '#555a66', 230, 90, 280, 160);
  fill(g, '#3d4250', 236, 96, 268, 60);
  for (let i = 0; i < 3; i++) {
    fill(g, '#0a2a10', 244 + i * 88, 104, 76, 44);
    g.strokeStyle = '#40ff70';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x < 72; x += 4) g.lineTo(246 + i * 88 + x, 126 + Math.sin(x * 0.3 + i) * 12);
    g.stroke();
  }
  for (let i = 0; i < 10; i++) disc(g, ['#ff4040', '#ffd040', '#40ff70'][i % 3], 250 + i * 25, 176, 5);
  for (let i = 0; i < 6; i++) fill(g, '#22252e', 250 + i * 42, 196, 30, 40);
  fill(g, '#ffdd33', 482, 196, 18, 30);
  fill(g, '#cc2222', 486, 190, 10, 8);
}

function canyon(g: G): void {
  fill(g, grad(g, 0, 200, ['#f2a33a', '#ffd27a', '#fff0c0']), 0, 0, SW, 200);
  disc(g, '#fffbe0', 90, 60, 22);
  poly(g, '#c46a3a', [0, 210, 0, 90, 60, 86, 80, 120, 150, 118, 170, 210]);
  poly(g, '#d98050', [330, 210, 350, 70, 450, 66, 470, 110, 544, 104, 544, 210]);
  poly(g, '#b05a2e', [180, 210, 200, 150, 280, 146, 300, 210]);
  for (const [x0, x1] of [[0, 150], [345, 544]]) for (let y = 110; y < 200; y += 16) fill(g, '#a65026', x0, y, x1 - x0, 3);
  fill(g, grad(g, 200, SH, ['#e8b868', '#d49a4a']), 0, 200, SW, SH - 200);
  for (let i = 0; i < 20; i++) fill(g, '#c08840', (i * 89) % SW, 214 + ((i * 41) % 80), 10, 2);
  const cactus = (x: number, y: number, h: number): void => {
    fill(g, '#2e8a3a', x, y - h, 10, h);
    fill(g, '#2e8a3a', x - 10, y - h * 0.7, 10, 6);
    fill(g, '#2e8a3a', x - 10, y - h * 0.9, 6, h * 0.25);
    fill(g, '#2e8a3a', x + 10, y - h * 0.55, 10, 6);
    fill(g, '#2e8a3a', x + 14, y - h * 0.75, 6, h * 0.25);
    fill(g, '#5ac060', x + 2, y - h, 2, h);
  };
  cactus(250, 250, 60);
  cactus(470, 232, 40);
}

function space(g: G): void {
  fill(g, '#02020c', 0, 0, SW, SH);
  stars(g, 160, 230, 11);
  disc(g, '#3a6ad0', 400, 110, 60);
  disc(g, '#5a8af0', 385, 95, 44);
  fill(g, '#ffffff33', 340, 100, 120, 6);
  g.strokeStyle = '#d0b070';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(400, 110, 96, 18, -0.2, 0, Math.PI * 2);
  g.stroke();
  disc(g, '#cccccc', 120, 60, 14);
  fill(g, '#5a6070', 0, 0, SW, 16);
  fill(g, '#5a6070', 0, 0, 16, 236);
  fill(g, '#5a6070', SW - 16, 0, 16, 236);
  fill(g, '#5a6070', SW / 2 - 6, 0, 12, 236);
  for (let x = 0; x < SW; x += 34) disc(g, '#8a90a0', x + 8, 8, 2);
  fill(g, '#40465a', 0, 230, SW, SH - 230);
  for (let x = 0; x < SW; x += 68) {
    fill(g, '#565c72', x + 2, 236, 64, 64);
    fill(g, '#2e3242', x + 2, 266, 64, 2);
  }
  for (let i = 0; i < 8; i++) fill(g, i % 2 ? '#40ff90' : '#ff5050', 20 + i * 66, 240, 6, 3);
  fill(g, '#ffd040', 0, 228, SW, 4);
}

function forest(g: G): void {
  fill(g, grad(g, 0, 230, ['#8fd0ff', '#d0f0ff']), 0, 0, SW, 230);
  const r = rng(5);
  for (let i = 0; i < 14; i++) {
    const x = r() * SW;
    disc(g, '#5aa860', x, 170 + r() * 20, 40 + r() * 20);
  }
  fill(g, grad(g, 220, SH, ['#4aa040', '#2e7a2a']), 0, 220, SW, SH - 220);
  for (let i = 0; i < 40; i++) {
    const x = (i * 61) % SW;
    const y = 230 + ((i * 37) % 70);
    fill(g, '#6ac050', x, y, 2, 6);
    fill(g, '#6ac050', x + 3, y + 2, 2, 4);
  }
  g.fillStyle = '#fff8c0';
  g.globalAlpha = 0.25;
  for (let i = 0; i < 4; i++) poly(g, '#fff8c0', [180 + i * 70, 0, 210 + i * 70, 0, 160 + i * 90, 240, 120 + i * 90, 240]);
  g.globalAlpha = 1;
  for (const [x, w] of [[30, 30], [140, 22], [330, 26], [470, 34]]) {
    fill(g, '#6a4424', x, 40, w, 210);
    fill(g, '#563418', x + w * 0.6, 40, 4, 210);
    disc(g, '#2e7a30', x + w / 2, 50, 60);
    disc(g, '#3a9038', x + w / 2 - 20, 30, 40);
  }
  for (const x of [250, 420]) {
    disc(g, '#ff5050', x, 260, 6);
    fill(g, '#ffffff', x - 2, 258, 2, 2);
    fill(g, '#f0e0c0', x - 2, 262, 4, 8);
  }
}

function castle(g: G): void {
  fill(g, grad(g, 0, 200, ['#6aa8e8', '#bfe0ff']), 0, 0, SW, 200);
  for (const [x, y] of [[60, 40], [300, 30], [470, 60]]) {
    disc(g, '#ffffff', x, y, 14);
    disc(g, '#ffffff', x + 16, y + 2, 18);
    disc(g, '#ffffff', x + 34, y, 12);
  }
  const stone = '#8a8a96';
  fill(g, stone, 0, 110, SW, 140);
  for (let y = 116; y < 250; y += 14) for (let x = (y / 14) % 2 ? -16 : 0; x < SW; x += 32) fill(g, '#767682', x, y, 31, 1);
  for (let x = 0; x < SW; x += 32) fill(g, '#767682', x, 110, 1, 140);
  for (let x = 0; x < SW; x += 24) fill(g, stone, x, 98, 14, 14);
  for (const x of [20, 444]) {
    fill(g, '#9a9aa6', x, 40, 80, 210);
    for (let k = 0; k < 4; k++) fill(g, '#9a9aa6', x + k * 22, 28, 14, 14);
    fill(g, '#2a2a36', x + 32, 90, 16, 26);
    disc(g, '#2a2a36', x + 40, 90, 8);
    fill(g, '#444', x + 39, 0, 2, 30);
    poly(g, '#d03040', [x + 41, 2, x + 66, 9, x + 41, 16]);
  }
  fill(g, '#3a2a1a', 220, 150, 104, 100);
  g.fillStyle = '#3a2a1a';
  g.beginPath();
  g.arc(272, 150, 52, Math.PI, 0);
  g.fill();
  for (let i = 0; i < 6; i++) fill(g, '#5a5a5a', 228 + i * 16, 110, 4, 140);
  fill(g, '#5a5a5a', 220, 170, 104, 4);
  fill(g, '#5a5a5a', 220, 210, 104, 4);
  for (const x of [140, 380]) {
    fill(g, '#2050c0', x, 130, 30, 60);
    poly(g, '#2050c0', [x, 190, x + 15, 202, x + 30, 190]);
    disc(g, '#ffd040', x + 15, 156, 7);
  }
  fill(g, grad(g, 250, SH, ['#a89a80', '#8a7c62']), 0, 250, SW, SH - 250);
  for (let x = 0; x < SW; x += 40) fill(g, '#7a6c52', x, 250, 1, 56);
}

const DRAW = [cityNight, harbor, sewer, lab, canyon, space, forest, castle];

/** Draws backdrop `i` in stage coordinates (0..SW, 0..SH). */
export function drawBackdrop(g: G, i: number): void {
  g.save();
  const img = artImage(BACK_ART[i] ?? '');
  if (img) {
    g.imageSmoothingEnabled = true;
    g.drawImage(img, 0, 0, SW, SH);
  }
  else (DRAW[i] ?? cityNight)(g);
  g.restore();
}
