import { circle, rect, text } from '../../shared/draw';
import { artImage } from '../../shared/assets';
import { wrap } from '../../shared/util';
import { C, type Art } from './data';

type G = CanvasRenderingContext2D;

function poly(g: G, color: string, pts: number[]): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fill();
}

function line(g: G, color: string, x1: number, y1: number, x2: number, y2: number, w = 1): void {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x1 + 0.5, y1 + 0.5);
  g.lineTo(x2 + 0.5, y2 + 0.5);
  g.stroke();
}

/** One ox facing left; `f` toggles leg pose. */
function ox(g: G, x: number, y: number, f: number, light: boolean): void {
  const body = light ? C.white : C.brown;
  const spot = light ? C.brown : C.white;
  rect(g, x + 4, y, 20, 9, body);
  rect(g, x + 10, y + 2, 5, 4, spot);
  rect(g, x, y + 1, 6, 5, body);
  rect(g, x - 1, y + 3, 2, 3, C.lgray);
  rect(g, x + 1, y - 2, 1, 3, C.white);
  rect(g, x + 4, y - 2, 1, 3, C.white);
  rect(g, x + 24, y + 1, 1, 6, body);
  const a = f ? 1 : -1;
  rect(g, x + 5 + a, y + 9, 2, 5, body);
  rect(g, x + 9 - a, y + 9, 2, 5, body);
  rect(g, x + 18 + a, y + 9, 2, 5, body);
  rect(g, x + 22 - a, y + 9, 2, 5, body);
}

/** Two oxen hitched to a covered wagon, facing left. `x` = nose of lead ox, `y` = ground line. */
export function drawWagon(g: G, x: number, y: number, roll: number, moving: boolean): void {
  const img = artImage('games/trail-wagon.png');
  if (img) {
    const h = 44;
    const w = h * (img.naturalWidth / img.naturalHeight);
    const bob = moving ? Math.sin(roll / 3) * 0.6 : 0;
    g.save();
    g.imageSmoothingEnabled = true;
    g.translate(x + 38, y + bob);
    g.scale(-1, 1);
    g.drawImage(img, -w / 2, -h, w, h);
    g.restore();
    return;
  }
  const f = moving ? Math.floor(roll / 6) % 2 : 0;
  ox(g, x + 4, y - 17, 1 - f, true);
  ox(g, x, y - 14, f, false);
  const wx = x + 34;
  line(g, C.brown, x + 22, y - 9, wx + 2, y - 10, 1);
  rect(g, wx, y - 18, 40, 8, C.brown);
  rect(g, wx, y - 18, 40, 1, C.yellow);
  g.fillStyle = C.white;
  g.beginPath();
  g.moveTo(wx - 2, y - 18);
  g.quadraticCurveTo(wx - 4, y - 38, wx + 6, y - 38);
  g.lineTo(wx + 34, y - 38);
  g.quadraticCurveTo(wx + 44, y - 38, wx + 42, y - 18);
  g.closePath();
  g.fill();
  for (let i = 1; i < 4; i++) rect(g, wx + i * 10, y - 37, 1, 19, C.lgray);
  for (const cx of [wx + 7, wx + 33]) {
    circle(g, cx, y - 6, 6, C.black);
    circle(g, cx, y - 6, 5, C.brown);
    circle(g, cx, y - 6, 3.5, C.black);
    const a = roll / 5;
    for (let k = 0; k < 3; k++) {
      const ang = a + (k * Math.PI) / 3;
      line(g, C.yellow, cx - Math.cos(ang) * 5, y - 6 - Math.sin(ang) * 5, cx + Math.cos(ang) * 5, y - 6 + Math.sin(ang) * 5);
    }
  }
}

export function drawLandmark(g: G, art: Art, x: number, hy: number, groundH: number): void {
  x = Math.round(x);
  switch (art) {
    case 'town':
      rect(g, x, hy - 14, 14, 14, C.brown);
      poly(g, C.red, [x - 2, hy - 14, x + 7, hy - 21, x + 16, hy - 14]);
      rect(g, x + 18, hy - 10, 18, 10, C.lgray);
      rect(g, x + 22, hy - 7, 3, 3, C.yellow);
      rect(g, x + 38, hy - 18, 10, 18, C.white);
      rect(g, x + 42, hy - 24, 2, 6, C.white);
      break;
    case 'river':
      poly(g, C.blue, [x, hy, x + 28, hy, x + 60, hy + groundH, x + 18, hy + groundH]);
      poly(g, C.lblue, [x + 8, hy + 6, x + 14, hy + 6, x + 34, hy + groundH - 6, x + 28, hy + groundH - 6]);
      break;
    case 'fort':
      for (let i = 0; i < 12; i++) poly(g, C.brown, [x + i * 4, hy, x + i * 4, hy - 14, x + i * 4 + 2, hy - 17, x + i * 4 + 4, hy - 14, x + i * 4 + 4, hy]);
      rect(g, x + 18, hy - 7, 10, 7, C.black);
      rect(g, x + 40, hy - 26, 10, 26, C.brown);
      rect(g, x + 38, hy - 28, 14, 3, C.red);
      rect(g, x + 8, hy - 32, 1, 18, C.white);
      rect(g, x + 9, hy - 32, 8, 5, C.red);
      rect(g, x + 9, hy - 32, 3, 2, C.white);
      break;
    case 'spire':
      poly(g, C.brown, [x - 10, hy, x + 4, hy - 12, x + 22, hy - 12, x + 36, hy]);
      poly(g, C.lred, [x + 8, hy - 12, x + 10, hy - 44, x + 14, hy - 48, x + 17, hy - 44, x + 18, hy - 12]);
      break;
    case 'bluff':
      poly(g, C.brown, [x - 6, hy, x + 4, hy - 26, x + 56, hy - 26, x + 66, hy]);
      rect(g, x + 2, hy - 18, 58, 2, C.lred);
      rect(g, x, hy - 10, 62, 2, C.lred);
      break;
    case 'trees':
      rect(g, x + 8, hy + 2, 30, 4, C.lblue);
      for (const [dx, r] of [[0, 8], [12, 11], [26, 9], [40, 7]]) {
        rect(g, x + dx - 1, hy - 4, 3, 6, C.brown);
        circle(g, x + dx, hy - r, r, C.green);
      }
      break;
    case 'mountain':
      poly(g, C.dgray, [x - 30, hy, x + 10, hy - 40, x + 50, hy]);
      poly(g, C.lgray, [x + 20, hy, x + 50, hy - 30, x + 85, hy]);
      poly(g, C.white, [x + 2, hy - 32, x + 10, hy - 40, x + 18, hy - 32]);
      poly(g, C.white, [x + 44, hy - 24, x + 50, hy - 30, x + 56, hy - 24]);
      break;
    case 'flats':
      for (let i = 0; i < 5; i++) rect(g, x + i * 14, hy + 3 + (i % 2) * 5, 12, 2, C.white);
      rect(g, x + 10, hy - 6, 30, 6, C.lgray);
      break;
    case 'gorge':
      poly(g, C.red, [x - 20, hy, x - 10, hy - 40, x + 20, hy - 40, x + 24, hy]);
      poly(g, C.brown, [x + 44, hy, x + 48, hy - 44, x + 80, hy - 44, x + 90, hy]);
      rect(g, x + 24, hy - 6, 20, 6, C.lblue);
      break;
    case 'valley':
      circle(g, x + 20, hy + 10, 26, C.lgreen);
      rect(g, x + 14, hy - 22, 12, 9, C.white);
      poly(g, C.red, [x + 12, hy - 22, x + 20, hy - 28, x + 28, hy - 22]);
      break;
  }
}

export interface SceneOpts {
  scroll: number;
  roll: number;
  moving: boolean;
  snow: boolean;
  desert: boolean;
  mountains: boolean;
  night?: boolean;
  landmark?: { art: Art; x: number };
  h: number;
}

/** Side-scrolling prairie with the wagon; wagon travels west (left). */
export function drawPrairie(g: G, o: SceneOpts): void {
  const hy = Math.round(o.h * 0.55);
  rect(g, 0, 0, 320, hy, o.snow ? C.lgray : C.lblue);
  if (!o.snow) {
    circle(g, 270, 16, 8, C.yellow);
    const cx = wrap(40 + o.scroll * 0.05, 400) - 40;
    rect(g, cx, 12, 26, 5, C.white);
    rect(g, cx + 6, 8, 14, 4, C.white);
  }
  if (o.mountains) {
    for (let i = -1; i < 6; i++) {
      const mx = wrap(i * 70 + o.scroll * 0.15, 420) - 60;
      poly(g, C.dgray, [mx, hy, mx + 35, hy - 26 - (i & 1) * 8, mx + 70, hy]);
      poly(g, C.white, [mx + 28, hy - 20 - (i & 1) * 7, mx + 35, hy - 26 - (i & 1) * 8, mx + 42, hy - 20 - (i & 1) * 7]);
    }
  } else {
    g.fillStyle = o.desert ? C.brown : C.cyan;
    for (let x = 0; x < 320; x += 2) {
      const wx = x - o.scroll * 0.25;
      const h = 6 + Math.sin(wx * 0.03) * 4 + Math.sin(wx * 0.071) * 3;
      g.fillRect(x, hy - h, 2, h);
    }
  }
  const ground = o.snow ? C.white : o.desert ? C.yellow : C.green;
  rect(g, 0, hy, 320, o.h - hy, ground);
  if (o.landmark) drawLandmark(g, o.landmark.art, o.landmark.x, hy, o.h - hy);
  const ty = o.h - 22;
  rect(g, 0, ty, 320, 12, o.snow ? C.lgray : C.brown);
  const tuft = o.snow ? C.lcyan : o.desert ? C.brown : C.lgreen;
  for (let i = 0; i < 24; i++) {
    const x = wrap(i * 41 + o.scroll, 340) - 10;
    const y = hy + 4 + ((i * 13) % 20);
    if (y > ty - 3) continue;
    rect(g, x, y, 1, 3, tuft);
    rect(g, x + 2, y - 1, 1, 4, tuft);
    rect(g, x + 4, y + 1, 1, 2, tuft);
  }
  for (let i = 0; i < 14; i++) {
    const x = wrap(i * 57 + o.scroll * 1.3, 360) - 20;
    rect(g, x, o.h - 6 + (i % 3), 3, 2, tuft);
  }
  drawWagon(g, 120, ty + 9, o.roll, o.moving);
}

export function drawTomb(g: G, name: string, cause: string): void {
  rect(g, 0, 0, 320, 120, C.lblue);
  rect(g, 0, 120, 320, 80, C.green);
  poly(g, C.dgray, [104, 132, 104, 50, 216, 50, 216, 132]);
  g.fillStyle = C.lgray;
  g.beginPath();
  g.arc(160, 56, 52, Math.PI, 0);
  g.lineTo(212, 128);
  g.lineTo(108, 128);
  g.closePath();
  g.fill();
  rect(g, 96, 128, 128, 6, C.brown);
  text(g, 'HERE LIES', 160, 26, { color: C.black, align: 'center' });
  text(g, name.toUpperCase(), 160, 46, { color: C.black, align: 'center' });
  const lines = cause.length > 12 ? [cause.slice(0, cause.lastIndexOf(' ', 12)), cause.slice(cause.lastIndexOf(' ', 12) + 1)] : [cause];
  text(g, 'taken by', 160, 66, { color: C.dgray, align: 'center' });
  lines.forEach((l, i) => text(g, l, 160, 78 + i * 10, { color: C.black, align: 'center' }));
  for (let i = 0; i < 9; i++) rect(g, 20 + i * 34, 140 + (i % 3) * 8, 2, 4, C.lgreen);
}

export function drawShopkeeper(g: G, x: number, y: number, t: number): void {
  rect(g, x, y, 66, 60, C.brown);
  for (let s = 0; s < 3; s++) {
    rect(g, x + 2, y + 6 + s * 14, 62, 2, C.yellow);
    for (let k = 0; k < 6; k++) rect(g, x + 5 + k * 10, y + s * 14, 6, 6, [C.red, C.lcyan, C.white, C.lgreen][(k + s) % 4]);
  }
  const bob = Math.floor(t / 40) % 2;
  rect(g, x + 22, y + 26 + bob, 22, 24, C.white);
  rect(g, x + 26, y + 30 + bob, 14, 20, C.lgray);
  circle(g, x + 33, y + 20 + bob, 7, '#ffaa77');
  rect(g, x + 26, y + 12 + bob, 14, 3, C.dgray);
  rect(g, x + 30, y + 19 + bob, 1, 1, C.black);
  rect(g, x + 35, y + 19 + bob, 1, 1, C.black);
  rect(g, x + 29, y + 23 + bob, 8, 2, C.dgray);
  rect(g, x, y + 46, 66, 14, C.red);
  rect(g, x, y + 46, 66, 2, C.yellow);
}

export function drawAnimal(g: G, kind: number, x: number, y: number, dir: number, f: number, dead: boolean): void {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (dir < 0) g.scale(-1, 1);
  if (dead) g.scale(1, -1);
  const legs = (lx: number[], len: number, col: string): void => {
    lx.forEach((l, i) => rect(g, l + ((f + i) % 2 ? 1 : -1), 0, 2, len, col));
  };
  switch (kind) {
    case 0:
      rect(g, -4, -4, 7, 4, C.lgray);
      rect(g, 2, -6, 3, 3, C.lgray);
      rect(g, 3, -9, 1, 3, C.lgray);
      rect(g, -5, -4, 2, 2, C.white);
      legs([-3, 1], 1, C.lgray);
      break;
    case 1:
      rect(g, -7, -10, 13, 6, C.brown);
      rect(g, 4, -14, 4, 5, C.brown);
      rect(g, 4, -18, 1, 4, C.yellow);
      rect(g, 7, -18, 1, 4, C.yellow);
      rect(g, -8, -10, 2, 2, C.white);
      legs([-6, -3, 1, 4], 6, C.brown);
      break;
    case 2:
      rect(g, -11, -12, 22, 9, C.brown);
      rect(g, -2, -15, 12, 5, '#552200');
      rect(g, 8, -11, 6, 7, '#552200');
      rect(g, 13, -12, 1, 2, C.white);
      legs([-9, -5, 4, 8], 5, '#552200');
      break;
    default:
      rect(g, -8, -11, 15, 8, '#331100');
      rect(g, 5, -12, 6, 6, '#331100');
      rect(g, 6, -14, 2, 2, '#331100');
      rect(g, 10, -10, 2, 2, C.brown);
      legs([-7, -3, 1, 4], 4, '#331100');
  }
  if (dead) rect(g, -3, -6, 4, 2, C.red);
  g.restore();
}

export function drawHunter(g: G, x: number, y: number, ax: number, ay: number): void {
  line(g, C.dgray, x, y, x + ax * 10, y + ay * 10, 2);
  circle(g, x, y + 1, 5, C.blue);
  circle(g, x, y - 1, 3, '#ffaa77');
  rect(g, x - 4, y - 4, 8, 2, C.brown);
}

export function drawRaft(g: G, x: number, y: number): void {
  for (let i = 0; i < 5; i++) rect(g, x - 12 + i * 5, y - 9, 4, 18, i % 2 ? C.brown : '#884400');
  rect(g, x - 13, y - 6, 26, 2, '#552200');
  rect(g, x - 13, y + 4, 26, 2, '#552200');
  rect(g, x - 8, y - 6, 16, 9, C.white);
  rect(g, x - 8, y - 6, 16, 1, C.lgray);
}
